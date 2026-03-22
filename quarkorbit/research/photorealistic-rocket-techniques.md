# Photorealistic Procedural Rocket Models in React Three Fiber

Research compiled 2026-03-20. All techniques are fully procedural (no external .glb/.gltf).

---

## 1. Geometry: Nose Cone Profiles

### Von Karman Ogive (LD-Haack, C=0) — Minimum Drag

The Haack series uses a parametric formulation. `theta` ranges from 0 (tip) to PI (base).

```typescript
// Von Karman nose cone profile generator
function vonKarmanProfile(L: number, R: number, segments: number, C = 0): Float32Array {
  const points = new Float32Array((segments + 1) * 2); // [x, y] pairs
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI;
    const x = (L / 2) * (1 - Math.cos(theta));
    const y = (R / Math.sqrt(Math.PI)) *
      Math.sqrt(theta - Math.sin(2 * theta) / 2 + C * Math.pow(Math.sin(theta), 3));
    points[i * 2] = x;
    points[i * 2 + 1] = y;
  }
  return points;
}
// C=0    -> Von Karman (min drag for given L, D)
// C=1/3  -> LV-Haack  (min drag for given L, volume)
// C=2/3  -> Tangent Haack
```

### Tangent Ogive — Classic Rocket Shape

```typescript
function tangentOgiveProfile(L: number, R: number, segments: number): Float32Array {
  const rho = (R * R + L * L) / (2 * R); // ogive radius
  const points = new Float32Array((segments + 1) * 2);
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * L;
    const y = Math.sqrt(rho * rho + x * (2 * L - x) - L * L) + R - rho;
    points[i * 2] = x;
    points[i * 2 + 1] = y;
  }
  return points;
}
```

### Building a LatheGeometry from profiles

```tsx
import { useMemo } from 'react';
import * as THREE from 'three';

function NoseCone({ length, radius, type, segments = 64 }) {
  const geometry = useMemo(() => {
    const profile = type === 'vonkarman'
      ? vonKarmanProfile(length, radius, segments)
      : tangentOgiveProfile(length, radius, segments);

    const points: THREE.Vector2[] = [];
    for (let i = 0; i <= segments; i++) {
      points.push(new THREE.Vector2(profile[i * 2 + 1], profile[i * 2]));
    }
    // LatheGeometry rotates around Y axis: Vector2(radius, height)
    return new THREE.LatheGeometry(points, 48);
  }, [length, radius, type, segments]);

  return <mesh geometry={geometry}><meshStandardMaterial /></mesh>;
}
```

---

## 2. Geometry: De Laval Engine Nozzle (Bell Nozzle)

A simplified but realistic bell nozzle uses three sections:
1. **Convergent section** — circular arc from chamber to throat
2. **Throat** — minimum radius, circular arc
3. **Divergent bell** — parabolic expansion from throat to exit

### Key Parameters
- `Rt` = throat radius
- `Re` = exit radius (from expansion ratio: `Re = Rt * sqrt(epsilon)`)
- `theta_n` = initial divergence angle (~30-45 deg, read from Rao charts)
- `theta_e` = exit angle (~7-14 deg)
- `Ln` = nozzle length as fraction of 15-deg cone length (typically 80%)
- Throat upstream radius of curvature: `1.5 * Rt`
- Throat downstream radius of curvature: `0.382 * Rt`

```typescript
function bellNozzleProfile(
  Rt: number, expansionRatio: number, segments = 64
): THREE.Vector2[] {
  const Re = Rt * Math.sqrt(expansionRatio);
  const theta_n = 33 * (Math.PI / 180); // initial angle
  const theta_e = 9 * (Math.PI / 180);  // exit angle
  const Ln_frac = 0.8; // 80% bell

  // Cone length for 15-deg half angle
  const L15 = (Re - Rt) / Math.tan(15 * Math.PI / 180);
  const Ln = Ln_frac * L15;

  const points: THREE.Vector2[] = [];

  // --- Convergent section (upstream of throat) ---
  const Rc = 1.5 * Rt; // convergent radius of curvature
  const convSegments = Math.floor(segments * 0.3);
  for (let i = 0; i <= convSegments; i++) {
    const angle = Math.PI + (i / convSegments) * (Math.PI / 2 - 0.1);
    const x = -Rc * Math.cos(angle);
    const y = Rt + Rc + Rc * Math.sin(angle);
    points.push(new THREE.Vector2(y, x));
  }

  // --- Throat circular arc (downstream) ---
  const Rd = 0.382 * Rt; // downstream radius
  const throatSegs = Math.floor(segments * 0.1);
  for (let i = 0; i <= throatSegs; i++) {
    const angle = -Math.PI / 2 + (i / throatSegs) * theta_n;
    const x = Rd * Math.sin(angle);
    const y = Rt + Rd - Rd * Math.cos(angle);
    points.push(new THREE.Vector2(y, x));
  }

  // --- Parabolic bell section ---
  // Parametric parabola defined by endpoints and tangent angles
  const x_start = Rd * Math.sin(theta_n);
  const y_start = Rt + Rd - Rd * Math.cos(theta_n);
  const bellSegs = Math.floor(segments * 0.6);

  for (let i = 1; i <= bellSegs; i++) {
    const t = i / bellSegs;
    // Quadratic Bezier between start point and exit point
    // Control point from intersection of tangent lines
    const x_end = Ln;
    const y_end = Re;

    // Tangent intersection (control point for quadratic Bezier)
    const m1 = Math.tan(Math.PI / 2 - theta_n);
    const m2 = Math.tan(Math.PI / 2 - theta_e);
    const x_ctrl = (y_end - y_start - m2 * x_end + m1 * x_start) / (m1 - m2);
    const y_ctrl = y_start + m1 * (x_ctrl - x_start);

    const x = (1 - t) * (1 - t) * x_start + 2 * (1 - t) * t * x_ctrl + t * t * x_end;
    const y = (1 - t) * (1 - t) * y_start + 2 * (1 - t) * t * y_ctrl + t * t * y_end;
    points.push(new THREE.Vector2(y, x));
  }

  return points;
}
```

---

## 3. Geometry: Grid Fins, Landing Legs, Interstages

### Grid Fins (Falcon 9 style)

```tsx
function GridFin({ width = 0.8, height = 1.0, depth = 0.15, gridCount = 6 }) {
  const cellSize = width / gridCount;
  return (
    <group>
      {/* Outer frame */}
      <mesh><boxGeometry args={[width, height, depth * 0.3]} />
        <meshStandardMaterial metalness={0.9} roughness={0.3} color="#888" />
      </mesh>
      {/* Grid slats - horizontal */}
      {Array.from({ length: gridCount - 1 }).map((_, i) => (
        <mesh key={`h${i}`} position={[0, -height/2 + (i+1) * height/gridCount, 0]}>
          <boxGeometry args={[width, 0.02, depth]} />
          <meshStandardMaterial metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      {/* Grid slats - vertical */}
      {Array.from({ length: gridCount - 1 }).map((_, i) => (
        <mesh key={`v${i}`} position={[-width/2 + (i+1) * cellSize, 0, 0]}>
          <boxGeometry args={[0.02, height, depth]} />
          <meshStandardMaterial metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}
```

### Landing Legs (simplified telescoping)

```tsx
function LandingLeg({ length = 4, deployAngle = 30 }) {
  const rad = deployAngle * Math.PI / 180;
  return (
    <group rotation={[0, 0, rad]}>
      {/* Primary strut */}
      <mesh position={[0, -length / 2, 0]}>
        <cylinderGeometry args={[0.06, 0.04, length, 8]} />
        <meshStandardMaterial color="#ddd" metalness={0.85} roughness={0.25} />
      </mesh>
      {/* Foot pad */}
      <mesh position={[0, -length, 0]} rotation={[0, 0, -rad]}>
        <cylinderGeometry args={[0.15, 0.2, 0.05, 12]} />
        <meshStandardMaterial color="#555" metalness={0.7} roughness={0.5} />
      </mesh>
      {/* Secondary A-frame strut */}
      <mesh position={[0.1, -length * 0.4, 0]} rotation={[0, 0, 0.15]}>
        <cylinderGeometry args={[0.03, 0.03, length * 0.6, 6]} />
        <meshStandardMaterial color="#ccc" metalness={0.85} roughness={0.25} />
      </mesh>
    </group>
  );
}
```

### Interstage Adapter (tapered frustum)

```tsx
function Interstage({ topRadius, bottomRadius, height, segments = 48 }) {
  return (
    <mesh>
      <cylinderGeometry args={[topRadius, bottomRadius, height, segments]} />
      <meshStandardMaterial
        color="#2a2a2a"
        metalness={0.6}
        roughness={0.7}
        // Add subtle vertical panel lines via normal map (see Section 5)
      />
    </mesh>
  );
}
```

---

## 4. Procedural Textures via Canvas → DataTexture

### Panel Lines / Seam Lines

```typescript
function createPanelLineTexture(
  width = 512, height = 512,
  panelsX = 8, panelsY = 16,
  lineWidth = 2
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Base color
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, width, height);

  // Panel lines
  ctx.strokeStyle = '#999';
  ctx.lineWidth = lineWidth;
  const cellW = width / panelsX;
  const cellH = height / panelsY;

  for (let i = 0; i <= panelsX; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cellW, 0);
    ctx.lineTo(i * cellW, height);
    ctx.stroke();
  }
  for (let j = 0; j <= panelsY; j++) {
    ctx.beginPath();
    ctx.moveTo(0, j * cellH);
    ctx.lineTo(width, j * cellH);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
```

### Procedural Normal Map from Canvas Heightmap

```typescript
function heightmapToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength = 2.0
): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const heightData = ctx.getImageData(0, 0, w, h).data;

  const normalData = new Uint8Array(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;

      // Sample neighbors (clamped)
      const left  = heightData[((y) * w + Math.max(x - 1, 0)) * 4] / 255;
      const right = heightData[((y) * w + Math.min(x + 1, w - 1)) * 4] / 255;
      const up    = heightData[(Math.max(y - 1, 0) * w + x) * 4] / 255;
      const down  = heightData[(Math.min(y + 1, h - 1) * w + x) * 4] / 255;

      // Sobel-style normal calculation
      const dx = (left - right) * strength;
      const dy = (up - down) * strength;
      const dz = 1.0;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

      normalData[idx]     = ((dx / len) * 0.5 + 0.5) * 255; // R
      normalData[idx + 1] = ((dy / len) * 0.5 + 0.5) * 255; // G
      normalData[idx + 2] = ((dz / len) * 0.5 + 0.5) * 255; // B
      normalData[idx + 3] = 255; // A
    }
  }

  const tex = new THREE.DataTexture(normalData, w, h, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}
```

### Rivet Patterns

```typescript
function createRivetNormalMap(
  width = 512, height = 512,
  rows = 16, cols = 8,
  rivetRadius = 3
): THREE.DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080'; // neutral height
  ctx.fillRect(0, 0, width, height);

  const cellW = width / cols;
  const cellH = height / rows;

  // Draw rivets as bright bumps
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = c * cellW + cellW / 2;
      const cy = r * cellH;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, rivetRadius);
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(1, '#808080');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(cx, cy, rivetRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return heightmapToNormalMap(canvas, 3.0);
}
```

### Weathering / Scratches / Wear

```typescript
function createWeatheringMap(width = 512, height = 512, density = 200): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Base: clean surface (high value = smooth)
  ctx.fillStyle = '#333'; // low roughness base
  ctx.fillRect(0, 0, width, height);

  // Random scratches (lighter = rougher)
  ctx.strokeStyle = 'rgba(200, 200, 200, 0.3)';
  for (let i = 0; i < density; i++) {
    ctx.lineWidth = Math.random() * 2 + 0.5;
    const x1 = Math.random() * width;
    const y1 = Math.random() * height;
    const angle = Math.random() * Math.PI * 2;
    const len = Math.random() * 30 + 5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(angle) * len, y1 + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Edge wear (bottom, around hatches)
  ctx.fillStyle = 'rgba(180, 180, 180, 0.2)';
  ctx.fillRect(0, height * 0.9, width, height * 0.1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture; // Use as roughnessMap
}
```

---

## 5. Procedural Normal Maps in GLSL (Shader-Based)

Use `THREE-CustomShaderMaterial` (npm: `three-custom-shader-material`) to extend
MeshStandardMaterial with custom GLSL while keeping PBR lighting.

### Panel Lines via Fragment Shader

```tsx
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';

const panelLineMaterial = new CustomShaderMaterial({
  baseMaterial: THREE.MeshStandardMaterial,
  vertexShader: `
    varying vec2 vUv2;
    void main() {
      vUv2 = uv;
    }
  `,
  fragmentShader: `
    varying vec2 vUv2;

    void main() {
      // Panel grid
      float panelsX = 8.0;
      float panelsY = 24.0;
      vec2 grid = fract(vUv2 * vec2(panelsX, panelsY));

      // Distance to nearest panel edge
      float lineX = min(grid.x, 1.0 - grid.x);
      float lineY = min(grid.y, 1.0 - grid.y);
      float line = min(lineX, lineY);

      // Panel line groove (modifies normal)
      float groove = smoothstep(0.0, 0.02, line);

      // Darken at panel lines
      csm_DiffuseColor.rgb *= mix(0.7, 1.0, groove);

      // Modify roughness at panel lines (rougher in grooves)
      csm_Roughness = mix(0.8, csm_Roughness, groove);
    }
  `,
  metalness: 0.8,
  roughness: 0.35,
  color: new THREE.Color('#c0c0c0'),
});
```

### Procedural Normal Perturbation in GLSL

```glsl
// Generate normal from procedural heightmap using screen-space derivatives
// Works in fragment shader — no texture needed
float proceduralHeight(vec2 uv) {
  // Panel lines
  float panelsX = 8.0;
  float panelsY = 24.0;
  vec2 grid = fract(uv * vec2(panelsX, panelsY));
  float lineX = min(grid.x, 1.0 - grid.x);
  float lineY = min(grid.y, 1.0 - grid.y);
  float panelGroove = smoothstep(0.0, 0.02, min(lineX, lineY));

  // Add rivets (circular bumps at panel corners)
  vec2 nearest = floor(uv * vec2(panelsX, panelsY)) + 0.5;
  float rivetDist = length(fract(uv * vec2(panelsX, panelsY)) - vec2(0.5));
  float rivet = 1.0 - smoothstep(0.03, 0.06, rivetDist);

  return panelGroove * 0.95 + rivet * 0.05;
}

// Convert height to normal using dFdx/dFdy
vec3 proceduralNormal(vec2 uv) {
  float h = proceduralHeight(uv);
  float dhdx = dFdx(h);
  float dhdy = dFdy(h);
  vec3 normal = normalize(vec3(-dhdx * 5.0, -dhdy * 5.0, 1.0));
  return normal;
}
```

### GLSL Noise Functions (for weathering, scratches, surface variation)

```glsl
// 2D Simplex Noise — by Ian McEwan, Stefan Gustavson
vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                      -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m; m = m*m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// Fractional Brownian Motion
#define FBM_OCTAVES 5
float fbm(vec2 x) {
  float v = 0.0, a = 0.5;
  vec2 shift = vec2(100.0);
  mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
  for (int i = 0; i < FBM_OCTAVES; ++i) {
    v += a * snoise(x);
    x = rot * x * 2.0 + shift;
    a *= 0.5;
  }
  return v;
}
```

---

## 6. Material Recipes (PBR)

### Brushed Stainless Steel (Starship)

```tsx
<meshPhysicalMaterial
  color="#b8b8b8"
  metalness={0.95}
  roughness={0.28}
  clearcoat={0.1}
  clearcoatRoughness={0.4}
  envMapIntensity={1.5}
  // Add anisotropic roughness via roughnessMap with horizontal streaks
  roughnessMap={createBrushedMetalRoughnessMap()} // horizontal noise lines
  normalMap={panelLineNormalMap}
  normalScale={new THREE.Vector2(0.3, 0.3)}
/>
```

**Brushed metal roughness map generator:**

```typescript
function createBrushedMetalRoughnessMap(w = 512, h = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base roughness
  ctx.fillStyle = '#666'; // roughness ~0.4
  ctx.fillRect(0, 0, w, h);

  // Horizontal brush strokes
  for (let y = 0; y < h; y++) {
    const brightness = 80 + Math.random() * 60;
    ctx.strokeStyle = `rgb(${brightness},${brightness},${brightness})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
```

### White Painted Surface (with Orange Peel)

```tsx
<meshStandardMaterial
  color="#f0f0ee"
  metalness={0.0}
  roughness={0.55}
  normalMap={orangePeelNormalMap}  // low-frequency noise normal map
  normalScale={new THREE.Vector2(0.08, 0.08)}
  roughnessMap={weatheringMap}    // subtle roughness variation
/>
```

### Gold/Copper Mylar Insulation (Saturn V interstages)

```tsx
<meshPhysicalMaterial
  color="#d4a017"
  metalness={0.85}
  roughness={0.15}
  clearcoat={0.3}
  clearcoatRoughness={0.1}
  envMapIntensity={2.0}
  // Wrinkled Mylar: high-frequency noise normal map
  normalMap={wrinkledMylarNormal}
  normalScale={new THREE.Vector2(1.5, 1.5)}
/>
```

**Wrinkled Mylar normal map:**

```typescript
function createWrinkledMylarNormal(w = 512, h = 512): THREE.DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  // Random wrinkle lines
  for (let i = 0; i < 300; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.strokeStyle = `rgba(${128 + (Math.random() - 0.5) * 100},
                            ${128 + (Math.random() - 0.5) * 100},
                            ${128 + (Math.random() - 0.5) * 100}, 0.4)`;
    ctx.lineWidth = Math.random() * 3 + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    // Curved wrinkle path
    ctx.quadraticCurveTo(
      x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60,
      x + (Math.random() - 0.5) * 100, y + (Math.random() - 0.5) * 100
    );
    ctx.stroke();
  }

  return heightmapToNormalMap(canvas, 4.0);
}
```

### Carbon Fiber Composite

```tsx
<meshStandardMaterial
  color="#1a1a1a"
  metalness={0.15}
  roughness={0.45}
  normalMap={carbonFiberNormal}   // weave pattern
  normalScale={new THREE.Vector2(0.5, 0.5)}
/>
```

**Carbon fiber weave pattern:**

```typescript
function createCarbonFiberNormal(w = 256, h = 256): THREE.DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  const weaveSize = 8;
  for (let y = 0; y < h; y += weaveSize) {
    for (let x = 0; x < w; x += weaveSize) {
      const isOver = ((x / weaveSize + y / weaveSize) % 2) === 0;
      ctx.fillStyle = isOver ? '#a0a0a0' : '#606060';
      if ((y / weaveSize) % 2 === 0) {
        ctx.fillRect(x, y, weaveSize, weaveSize / 2);
        ctx.fillStyle = isOver ? '#606060' : '#a0a0a0';
        ctx.fillRect(x, y + weaveSize / 2, weaveSize, weaveSize / 2);
      } else {
        ctx.fillRect(x, y, weaveSize / 2, weaveSize);
        ctx.fillStyle = isOver ? '#606060' : '#a0a0a0';
        ctx.fillRect(x + weaveSize / 2, y, weaveSize / 2, weaveSize);
      }
    }
  }

  return heightmapToNormalMap(canvas, 2.0);
}
```

### Ablative Heat Shield

```tsx
<meshStandardMaterial
  color="#5c3a1e"
  metalness={0.0}
  roughness={0.9}
  normalMap={ablativeNormal}  // charred, rough surface
  normalScale={new THREE.Vector2(2.0, 2.0)}
  bumpMap={ablativeBump}
  bumpScale={0.02}
/>
```

### Two-Tone Paint Scheme (Agency Logos/Stripes)

```glsl
// In CustomShaderMaterial fragment shader:
varying vec2 vUv2;
uniform vec3 colorPrimary;   // white
uniform vec3 colorSecondary; // black stripe
uniform float stripeStart;   // 0.3
uniform float stripeEnd;     // 0.5

void main() {
  float inStripe = smoothstep(stripeStart, stripeStart + 0.005, vUv2.y)
                 * (1.0 - smoothstep(stripeEnd - 0.005, stripeEnd, vUv2.y));
  csm_DiffuseColor.rgb = mix(colorPrimary, colorSecondary, inStripe);
}
```

---

## 7. Lighting & Environment

### HDR Environment (critical for realism)

```tsx
import { Environment, ContactShadows } from '@react-three/drei';

function Scene() {
  return (
    <>
      {/* Preset environments: sunset, dawn, night, warehouse, forest, apartment, studio, city, park, lobby */}
      <Environment
        preset="sunset"       // or files="/path/to/space.hdr"
        background={false}    // true to show as skybox
        environmentIntensity={1.0}
      />

      {/* Contact shadows for grounded look */}
      <ContactShadows
        position={[0, -0.01, 0]}
        opacity={0.6}
        scale={20}
        blur={2}
        far={4}
      />

      {/* Rim light for dramatic edge lighting */}
      <directionalLight
        position={[5, 3, -5]}
        intensity={2.0}
        color="#ffd4a0"
      />

      {/* Fill light */}
      <directionalLight
        position={[-3, 2, 4]}
        intensity={0.5}
        color="#a0c4ff"
      />

      {/* Stars background */}
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
    </>
  );
}
```

**For production: use your own HDR from Poly Haven (CC0 license).**
Download from https://polyhaven.com/hdris — recommended: `kloofendal_48d_partly_cloudy` or `dikhololo_night`.

### Space Background with Stars

```tsx
import { Stars } from '@react-three/drei';
// Or custom:
function SpaceBackground() {
  return (
    <>
      <color attach="background" args={['#000008']} />
      <Stars radius={300} depth={60} count={8000} factor={5} fade />
    </>
  );
}
```

---

## 8. Post-Processing Effects

```tsx
import { EffectComposer, Bloom, SSAO, DepthOfField, Vignette } from '@react-three/postprocessing';
import { N8AO } from '@react-three/postprocessing'; // Better AO

function PostFX() {
  return (
    <EffectComposer>
      {/* Bloom for engine glow — selective: materials with emissive > 1 */}
      <Bloom
        intensity={0.5}
        luminanceThreshold={0.9}
        luminanceSmoothing={0.025}
        mipmapBlur
      />

      {/* Ambient Occlusion — darkens crevices */}
      <N8AO
        aoRadius={0.5}
        intensity={2}
        distanceFalloff={1}
      />

      {/* Depth of Field (optional, for hero shots) */}
      <DepthOfField
        focusDistance={0.02}
        focalLength={0.05}
        bokehScale={3}
      />

      {/* Subtle vignette */}
      <Vignette eskil={false} offset={0.1} darkness={0.5} />
    </EffectComposer>
  );
}
```

### Engine Glow (emissive material + bloom)

```tsx
// Set engine bell interior to emissive
<meshStandardMaterial
  color="#ff6600"
  emissive="#ff4400"
  emissiveIntensity={3.0}  // > 1 triggers selective bloom
  toneMapped={false}        // critical for bloom to work
/>
```

---

## 9. Engine Exhaust / Flame Particles

### Using drei's Sparkles or custom particle system

```tsx
import { useFrame } from '@react-three/fiber';
import { useRef, useMemo } from 'react';

function EngineExhaust({ position, intensity = 1.0 }) {
  const meshRef = useRef<THREE.Points>(null);
  const count = 500;

  const [positions, velocities, lifetimes] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const life = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      resetParticle(pos, vel, life, i);
    }
    return [pos, vel, life];
  }, []);

  function resetParticle(pos: Float32Array, vel: Float32Array, life: Float32Array, i: number) {
    const angle = Math.random() * Math.PI * 2;
    const spread = Math.random() * 0.15;
    pos[i * 3] = Math.cos(angle) * spread;
    pos[i * 3 + 1] = 0;
    pos[i * 3 + 2] = Math.sin(angle) * spread;
    vel[i * 3] = Math.cos(angle) * spread * 0.5;
    vel[i * 3 + 1] = -(2 + Math.random() * 3) * intensity;
    vel[i * 3 + 2] = Math.sin(angle) * spread * 0.5;
    life[i] = Math.random();
  }

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    const geo = meshRef.current.geometry;
    const posAttr = geo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < count; i++) {
      lifetimes[i] -= delta * 2;
      if (lifetimes[i] <= 0) {
        resetParticle(positions, velocities, lifetimes, i);
      }
      positions[i * 3] += velocities[i * 3] * delta;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * delta;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * delta;
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={meshRef} position={position}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.1}
        color="#ff8800"
        transparent
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}
```

### Volumetric Exhaust Cone (shader-based)

```tsx
function ExhaustCone({ length = 3, radius = 0.5 }) {
  return (
    <mesh>
      <coneGeometry args={[radius, length, 32, 1, true]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          varying vec2 vUv;
          uniform float time;
          void main() {
            float fade = 1.0 - vUv.y; // fade along length
            float radial = 1.0 - abs(vUv.x - 0.5) * 2.0; // fade at edges

            // Core: bright white-blue → orange → transparent
            vec3 core = mix(vec3(0.3, 0.5, 1.0), vec3(1.0, 0.6, 0.1), vUv.y);
            vec3 outer = vec3(1.0, 0.3, 0.0);
            vec3 color = mix(outer, core, radial);

            float alpha = fade * radial * 0.6;
            gl_FragColor = vec4(color, alpha);
          }
        `}
        uniforms={{ time: { value: 0 } }}
      />
    </mesh>
  );
}
```

---

## 10. Performance Guidelines

### Triangle Budgets

| Scenario | Budget per rocket | Notes |
|---|---|---|
| Single hero rocket | 50,000-100,000 | Full detail |
| Gallery of ~10 rockets | 10,000-20,000 each | Medium detail |
| 50+ rockets overview | 2,000-5,000 each | Low detail, heavy instancing |

### Instancing for Repeated Geometry

```tsx
import { Instances, Instance } from '@react-three/drei';

function EngineCluster({ count = 9, radius = 0.8, engineGeometry }) {
  return (
    <Instances limit={count} geometry={engineGeometry}>
      <meshStandardMaterial metalness={0.9} roughness={0.3} />
      {Array.from({ length: count }).map((_, i) => {
        const angle = (i / count) * Math.PI * 2;
        const r = i === 0 ? 0 : radius; // center engine
        return (
          <Instance
            key={i}
            position={[Math.cos(angle) * r, 0, Math.sin(angle) * r]}
          />
        );
      })}
    </Instances>
  );
}
```

### LOD Strategy

```tsx
import { Detailed } from '@react-three/drei';

function RocketWithLOD({ position }) {
  return (
    <Detailed distances={[0, 25, 60]} position={position}>
      {/* Close-up: full detail */}
      <RocketHighDetail />
      {/* Medium: simplified (no grid fins, rivets, less segments) */}
      <RocketMedDetail />
      {/* Far: basic shape, flat materials */}
      <RocketLowDetail />
    </Detailed>
  );
}
```

**Key LOD reductions:**
- Far: LatheGeometry with 12 segments, no normal maps, basic material
- Medium: 24 segments, panel line normal only, no rivets/weathering
- Close: 48+ segments, full normal/roughness maps, all detail

### Additional Performance Tips

- Use `<meshStandardMaterial>` not `<meshPhysicalMaterial>` unless you need clearcoat/transmission
- Canvas textures: generate once in `useMemo`, not every frame
- Share materials across same-type geometry with `useResource` or React refs
- Use `frustumCulled` (default true) — rockets off-screen skip rendering
- Texture resolution: 256x256 for LOD far, 512x512 for medium, 1024x1024 for hero
- `dispose()` geometries and textures on unmount via `useEffect` cleanup

---

## 11. Reference Libraries & Resources

| Resource | URL | What it provides |
|---|---|---|
| THREE-CustomShaderMaterial | https://github.com/FarazzShaikh/THREE-CustomShaderMaterial | Extend PBR materials with custom GLSL |
| three.quarks | https://github.com/Alchemist0823/three.quarks | Full particle/VFX engine for Three.js |
| @react-three/postprocessing | https://github.com/pmndrs/react-postprocessing | Bloom, SSAO, DOF, etc. |
| @react-three/drei | https://github.com/pmndrs/drei | Environment, Stars, Instances, LOD, etc. |
| GLSL Noise Algorithms | https://gist.github.com/patriciogonzalezvivo/670c22f3966e662d2f83 | Perlin, Simplex, FBM, Voronoi |
| Poly Haven HDRIs | https://polyhaven.com/hdris | Free CC0 HDR environment maps |
| The Book of Shaders | https://thebookofshaders.com/11/ | Noise, patterns, procedural techniques |
| Nose Cone Design (Wikipedia) | https://en.wikipedia.org/wiki/Nose_cone_design | All nose cone formulas |
| Bell Nozzle Math (RRS) | https://rrs.org/2023/01/28/making-correct-parabolic-nozzles/ | Parabolic nozzle contour equations |
| ShaderParticleEngine | https://github.com/squarefeet/ShaderParticleEngine | GPU particle system |
| THREE.js PathTracing | https://github.com/erichlof/THREE.js-PathTracing-Renderer | Global illumination reference |
| Lygia Shader Library | https://lygia.xyz | Reusable GLSL functions (noise, lighting, color) |

---

## 12. Quick Upgrade Checklist

To go from "school project" to "aerospace visualization":

1. **Replace CylinderGeometry** with LatheGeometry using real nose cone math (Von Karman or tangent ogive)
2. **Add bell nozzle** geometry with proper convergent-divergent profile
3. **Add panel line normal maps** (canvas-generated or GLSL procedural)
4. **Switch to MeshStandardMaterial** with proper metalness/roughness values per surface type
5. **Add HDR environment** via `<Environment>` from drei — single biggest visual upgrade
6. **Add roughness variation** (weathering map, brushed metal texture)
7. **Add post-processing**: Bloom (for engine glow) + N8AO (ambient occlusion)
8. **Add rim lighting** (directional light behind/above the rocket)
9. **Add exhaust effect** (particles or volumetric cone with additive blending)
10. **Implement LOD** for galleries with 10+ rockets
