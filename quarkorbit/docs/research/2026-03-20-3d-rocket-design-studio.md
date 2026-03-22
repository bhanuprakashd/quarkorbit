# 3D Rocket Design Studio — Technical Research

**Date**: 2026-03-20
**Goal**: Interactive 3D spacecraft/rocket design studio with programmatic geometry (no .glb files)

---

## 1. Recommended Tech Stack

### Core: React Three Fiber + Drei + Three.js

| Package | Purpose | Version |
|---------|---------|---------|
| `@react-three/fiber` | Declarative Three.js for React/Next.js | ^9.x |
| `@react-three/drei` | Helpers: LOD, Html, Text, Billboard, OrbitControls | ^10.x |
| `three` | Core 3D engine | ^0.171+ (WebGPU support) |
| `@react-spring/three` | Smooth animations (stage separation, etc.) | ^9.x |
| `leva` | Debug UI for tweaking rocket parameters | ^0.10 |

**Why React Three Fiber over Babylon.js?**
- Industry standard for declarative 3D in React — nothing else comes close
- Native JSX syntax for 3D scenes — fits perfectly in Next.js component model
- Huge ecosystem via Drei (100+ ready-made helpers)
- Babylon.js is better for games/VR; R3F is better for data-driven visualizations
- R3F has zero-config WebGPU support since Three.js r171 (Sept 2025)

---

## 2. Programmatic Rocket Geometry — Building Blocks

All rockets can be constructed from **6 primitive geometry types** in Three.js:

### Core Primitives

```tsx
// 1. NOSE CONE — ConeGeometry or LatheGeometry for ogive/parabolic profiles
<mesh>
  <coneGeometry args={[radius, height, 32]} />
  <meshStandardMaterial color="#white" />
</mesh>

// 2. BODY TUBE (stages) — CylinderGeometry
<mesh>
  <cylinderGeometry args={[radiusTop, radiusBottom, height, 32]} />
</mesh>

// 3. INTERSTAGE / STAGE SEPARATOR — CylinderGeometry (thin, slightly wider)
<mesh>
  <cylinderGeometry args={[radius * 1.02, radius * 1.02, separatorHeight, 32]} />
</mesh>

// 4. ENGINE NOZZLE — ConeGeometry (inverted) or LatheGeometry for bell curve
<mesh rotation={[Math.PI, 0, 0]}>
  <coneGeometry args={[nozzleRadius, nozzleLength, 32, 1, true]} />
</mesh>

// 5. FINS / GRID FINS — ExtrudeGeometry from 2D Shape
const finShape = new THREE.Shape();
finShape.moveTo(0, 0);
finShape.lineTo(finWidth, 0);
finShape.lineTo(finWidth * 0.6, finHeight);
finShape.lineTo(0, finHeight);

// 6. BOOSTERS — Smaller CylinderGeometry + ConeGeometry, positioned radially
{boosters.map((_, i) => {
  const angle = (i / boosterCount) * Math.PI * 2;
  return (
    <group position={[Math.cos(angle) * offset, 0, Math.sin(angle) * offset]}>
      <BoosterGeometry specs={boosterSpecs} />
    </group>
  );
})}
```

### Advanced Nose Cone Profiles (LatheGeometry)

For accurate nose cones (ogive, Von Karman, Haack series), use `LatheGeometry` with a profile curve:

```tsx
function generateNoseConeProfile(type: 'conical' | 'ogive' | 'elliptical' | 'vonKarman',
                                  radius: number, length: number, segments = 50) {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0 = tip, 1 = base
    let r: number;
    switch (type) {
      case 'conical':
        r = radius * t;
        break;
      case 'ogive':
        const rho = (radius * radius + length * length) / (2 * radius);
        const x = length * (1 - t);
        r = Math.sqrt(rho * rho - x * x) - (rho - radius);
        break;
      case 'elliptical':
        r = radius * Math.sqrt(1 - (1 - t) * (1 - t));
        break;
      case 'vonKarman': // Haack series C=0
        const theta = Math.acos(1 - 2 * t);
        r = radius * Math.sqrt((theta - Math.sin(2 * theta) / 2) / Math.PI);
        break;
    }
    points.push(new THREE.Vector2(r, t * length));
  }
  return points;
}

// Usage:
<mesh>
  <latheGeometry args={[generateNoseConeProfile('ogive', 1.83, 5, 64), 32]} />
</mesh>
```

### Engine Bell (LatheGeometry with Parabolic Profile)

```tsx
function generateEngineBellProfile(throatRadius: number, exitRadius: number, length: number) {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    // Parabolic expansion from throat to exit
    const r = throatRadius + (exitRadius - throatRadius) * Math.pow(t, 0.7);
    points.push(new THREE.Vector2(r, t * length));
  }
  return points;
}
```

---

## 3. Rocket Data Schema

```typescript
interface RocketSpec {
  id: string;
  name: string;                    // "Falcon 9"
  manufacturer: string;            // "SpaceX"

  // Overall dimensions (meters)
  totalHeight: number;             // 70
  maxDiameter: number;             // 3.66

  // Nose cone / payload fairing
  fairing: {
    height: number;                // 13.1
    diameter: number;              // 5.2
    shape: 'conical' | 'ogive' | 'elliptical' | 'vonKarman' | 'biconic';
  };

  // Stages (ordered top to bottom)
  stages: Array<{
    name: string;                  // "Second Stage"
    height: number;                // 12.6
    diameter: number;              // 3.66
    engines: {
      count: number;              // 1
      nozzleExitDiameter: number; // 0.98
      arrangement: 'single' | 'cluster' | 'ring';
      ringRadius?: number;        // for clustered engines
    };
    color: string;                // "#f5f5f5"
    hasGridFins?: boolean;
    hasLandingLegs?: boolean;
  }>;

  // Strap-on boosters (optional)
  boosters?: {
    count: number;                // 2 (for Delta IV Heavy, etc.)
    height: number;
    diameter: number;
    noseConeShape: 'conical' | 'ogive';
    engines: { count: number; nozzleExitDiameter: number };
    attachAngleOffset?: number;   // degrees, default evenly spaced
  };

  // Visual details
  colorScheme: {
    primary: string;
    secondary: string;
    accent: string;
  };

  // Metadata
  country: string;
  firstFlight: string;
  status: 'active' | 'retired' | 'development';
}
```

### Example Data — Falcon 9

```typescript
const falcon9: RocketSpec = {
  id: 'falcon-9',
  name: 'Falcon 9',
  manufacturer: 'SpaceX',
  totalHeight: 70,
  maxDiameter: 3.66,
  fairing: { height: 13.1, diameter: 5.2, shape: 'ogive' },
  stages: [
    {
      name: 'Second Stage',
      height: 12.6,
      diameter: 3.66,
      engines: { count: 1, nozzleExitDiameter: 0.98, arrangement: 'single' },
      color: '#f0f0f0',
    },
    {
      name: 'First Stage',
      height: 42.6,
      diameter: 3.66,
      engines: { count: 9, nozzleExitDiameter: 0.92, arrangement: 'ring', ringRadius: 1.2 },
      color: '#f0f0f0',
      hasGridFins: true,
      hasLandingLegs: true,
    },
  ],
  colorScheme: { primary: '#f0f0f0', secondary: '#1a1a1a', accent: '#005288' },
  country: 'USA',
  firstFlight: '2010-06-04',
  status: 'active',
};
```

---

## 4. Annotations and Labels in 3D

Drei provides several components for labeling:

| Component | Use Case | Performance |
|-----------|----------|-------------|
| `<Html>` | Rich HTML tooltips anchored to 3D points | Good for <50 labels |
| `<Text>` | SDF-rendered text (troika-3d-text) | Excellent, GPU-based |
| `<Billboard>` | Always-facing-camera wrapper | Good with `<Text>` |
| `<Annotation>` | Numbered markers (Drei built-in) | Good for callouts |
| `<Line>` + `<Text>` | Dimension lines with measurements | Custom but performant |

### Recommended: Hybrid approach
- Use `<Text>` inside `<Billboard>` for always-visible labels (stage names, heights)
- Use `<Html>` for detailed hover popups (engine specs, materials)
- Use `<Line>` for dimension arrows

---

## 5. Cross-Section / Cutaway Views

Two approaches:

### A. Clipping Planes (recommended)
```tsx
const clippingPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

<Canvas gl={{ localClippingEnabled: true }}>
  <mesh>
    <cylinderGeometry args={[1.83, 1.83, 42, 32]} />
    <meshStandardMaterial clippingPlanes={[clippingPlane]} side={THREE.DoubleSide} />
  </mesh>
</Canvas>
```

### B. CSG (Constructive Solid Geometry)
Use `three-bvh-csg` for boolean subtraction — cut away half the rocket to show internal structure (fuel tanks, engine mounts).

---

## 6. Stage Separation Animation

```tsx
import { useSpring, animated } from '@react-spring/three';

function AnimatedStage({ specs, separated }: { specs: StageSpec; separated: boolean }) {
  const spring = useSpring({
    positionY: separated ? specs.originalY + 20 : specs.originalY,
    config: { mass: 5, tension: 50, friction: 30 },
  });

  return (
    <animated.group position-y={spring.positionY}>
      <StageGeometry specs={specs} />
    </animated.group>
  );
}
```

---

## 7. Performance Strategy for 50+ Rockets

### Architecture: Gallery View + Detail View

| Concern | Strategy |
|---------|----------|
| **Gallery (50+ thumbnails)** | Pre-render to `<canvas>` thumbnails via `gl.toDataURL()`, or use instanced simplified meshes |
| **Detail view (1 rocket)** | Full geometry with LOD, annotations, animations |
| **LOD** | Drei `<Detailed distances={[0, 30, 60]}>` — 3 levels per rocket |
| **Lazy loading** | React.lazy + Suspense for rocket components; only load detail geometry on click |
| **Instancing** | For gallery grid, use `<InstancedMesh>` for repeated cylinder bodies |
| **Frame budget** | Use `useFrame` with direct mutations (no React state); cap DPR at 1.5 |
| **Off-screen** | Use `frameloop="demand"` — only re-render on interaction |

### LOD Levels

| Level | Distance | Geometry |
|-------|----------|----------|
| High | 0–30 | Full detail: 32-segment cylinders, engine bells, grid fins, labels |
| Medium | 30–60 | 16-segment cylinders, simplified engines, no labels |
| Low | 60+ | 8-segment cylinders, single cone nozzle, flat color |

### Expected Performance
- **50 simplified rockets** in a grid: ~2ms frame time (trivial)
- **1 detailed rocket** with annotations: ~4ms frame time
- **Stage separation animation**: 60fps easily with spring physics
- Total triangle count for 50 low-detail rockets: ~50,000 (well within budget)

---

## 8. Open Source References

| Project | URL | Notes |
|---------|-----|-------|
| **Rockety** | https://github.com/ian-shade/Rockety | Three.js rocket with physics simulation, thrust control |
| **Rocket-Simulation** | https://github.com/georgeNigoghossian/Rocket-Simulation | Parametric rocket with adjustable characteristics |
| **WebGL-Orbiter** | https://github.com/msakuta/WebGL-Orbiter | Orbit simulator with Three.js |
| **OpenRocket** | https://github.com/openrocket/openrocket | Java-based, but has nose cone math (ogive, Haack, parabolic) |
| **NASA 3D Resources** | https://github.com/nasa/NASA-3D-Resources | Free .glb models for reference geometry validation |
| **Drei** | https://github.com/pmndrs/drei | 100+ R3F helpers (Html, Text, Billboard, LOD, etc.) |

---

## 9. Implementation Plan

### Phase 1: Core Engine (Week 1)
1. Set up R3F Canvas in Next.js with OrbitControls
2. Build `<RocketGenerator specs={rocketSpec} />` component
3. Implement CylinderGeometry stages + ConeGeometry nose cones
4. Add LatheGeometry for advanced nose cone profiles
5. Add engine nozzle bells with parabolic profiles

### Phase 2: Visual Polish (Week 2)
1. Color schemes and metallic materials (PBR)
2. Stage separator rings
3. Grid fins and landing legs for applicable rockets
4. Strap-on booster support (Delta IV Heavy, Ariane 5)
5. Labels and dimension annotations

### Phase 3: Interactions (Week 3)
1. Stage separation animation with react-spring
2. Cross-section/cutaway toggle with clipping planes
3. Hover tooltips with engine specs
4. Comparison mode (two rockets side by side)
5. Gallery view with 50+ rockets

### Phase 4: Data (Ongoing)
1. Build RocketSpec database for 50+ rockets
2. Sources: Wikipedia infoboxes, spaceflight101.com, manufacturer specs
3. Validate proportions against NASA 3D Resources reference models

---

## 10. Key npm Packages

```bash
npm install three @react-three/fiber @react-three/drei @react-spring/three leva
npm install -D @types/three
```

No additional packages needed — all geometry is built from Three.js primitives.
