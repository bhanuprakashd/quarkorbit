'use client';

import { useRef, useMemo, useEffect, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { BodyInfo, Waypoint, ScaleConfig } from '../types';
import {
  PLANET_COLORS, PLANET_DISPLAY_RADIUS, getStarColor,
  SATURN_RING, generateBeltPositions, ASTEROID_BELT, KUIPER_BELT, NEARBY_STARS,
} from '../bodies';

// ── Scale layer system ──────────────────────────────────────────────

function getScaleConfig(cameraDistance: number): ScaleConfig {
  if (cameraDistance < 0.001) return {
    layer: 'launch', planetScale: 1000, showAsteroids: false,
    showKuiper: false, showNearbyStars: false, showGalaxy: false, sunScale: 0,
  };
  if (cameraDistance < 0.1) return {
    layer: 'orbital', planetScale: 100, showAsteroids: false,
    showKuiper: false, showNearbyStars: false, showGalaxy: false, sunScale: 0.5,
  };
  if (cameraDistance < 5) return {
    layer: 'inner', planetScale: 1, showAsteroids: true,
    showKuiper: false, showNearbyStars: false, showGalaxy: false, sunScale: 1,
  };
  if (cameraDistance < 50) return {
    layer: 'outer', planetScale: 1, showAsteroids: true,
    showKuiper: true, showNearbyStars: false, showGalaxy: false, sunScale: 1,
  };
  if (cameraDistance < 500) return {
    layer: 'interstellar', planetScale: 0.1, showAsteroids: false,
    showKuiper: false, showNearbyStars: true, showGalaxy: false, sunScale: 0.3,
  };
  return {
    layer: 'galactic', planetScale: 0, showAsteroids: false,
    showKuiper: false, showNearbyStars: true, showGalaxy: true, sunScale: 0,
  };
}

function useScaleLayer(): ScaleConfig {
  const { camera } = useThree();
  const configRef = useRef<ScaleConfig>(getScaleConfig(5));
  const [config, setConfig] = useState<ScaleConfig>(() => getScaleConfig(5));

  useFrame(() => {
    const dist = camera.position.length();
    const newConfig = getScaleConfig(dist);
    if (newConfig.layer !== configRef.current.layer) {
      configRef.current = newConfig;
      setConfig(newConfig);
    }
  });

  return config;
}

// ── Orbital ring ────────────────────────────────────────────────────

function OrbitRing({ radius, color }: { radius: number; color: string }) {
  const points = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 128;
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
    }
    return pts;
  }, [radius]);

  return <Line points={points} color={color} lineWidth={0.5} transparent opacity={0.25} />;
}

// ── Saturn Rings ────────────────────────────────────────────────────

function SaturnRings() {
  return (
    <mesh rotation={[Math.PI / 2 + 0.4, 0, 0]}>
      <ringGeometry args={[SATURN_RING.innerRadius, SATURN_RING.outerRadius, 64]} />
      <meshBasicMaterial
        color={SATURN_RING.color}
        transparent
        opacity={SATURN_RING.opacity}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

// ── Planet with scale-aware visibility ──────────────────────────────

function Planet({ body, scaleConfig }: { body: BodyInfo; scaleConfig: ScaleConfig }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const color = PLANET_COLORS[body.name] || '#888888';
  const radius = PLANET_DISPLAY_RADIUS[body.name] || 0.02;
  const orbitRadius = Math.sqrt(body.x ** 2 + body.y ** 2 + body.z ** 2);

  if (scaleConfig.planetScale === 0) return null;

  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.3;
  });

  return (
    <>
      <OrbitRing radius={orbitRadius} color={color} />
      <group position={[body.x, body.z, body.y]}>
        <mesh>
          <sphereGeometry args={[radius * 1.4, 32, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.1} />
        </mesh>
        <mesh ref={meshRef}>
          <sphereGeometry args={[radius, 32, 32]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.15}
            roughness={0.7}
            metalness={0.1}
          />
        </mesh>
        {body.name === 'saturn' && <SaturnRings />}
        <Html distanceFactor={5} style={{ pointerEvents: 'none' }}>
          <div style={{
            color: 'white', fontSize: '11px', textTransform: 'capitalize',
            background: 'rgba(0,0,0,0.7)', padding: '3px 8px', borderRadius: '4px',
            whiteSpace: 'nowrap', border: `1px solid ${color}44`, fontWeight: 500,
          }}>
            {body.name}
          </div>
        </Html>
      </group>
    </>
  );
}

// ── Asteroid Belt ───────────────────────────────────────────────────

function AsteroidBelt() {
  const positions = useMemo(
    () => generateBeltPositions(
      ASTEROID_BELT.count, ASTEROID_BELT.minRadius,
      ASTEROID_BELT.maxRadius, ASTEROID_BELT.verticalSpread,
    ),
    [],
  );

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={ASTEROID_BELT.pointSize}
        color={ASTEROID_BELT.color}
        transparent
        opacity={0.6}
        sizeAttenuation
      />
    </points>
  );
}

// ── Kuiper Belt ─────────────────────────────────────────────────────

function KuiperBelt() {
  const positions = useMemo(
    () => generateBeltPositions(
      KUIPER_BELT.count, KUIPER_BELT.minRadius,
      KUIPER_BELT.maxRadius, KUIPER_BELT.verticalSpread,
    ),
    [],
  );

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={KUIPER_BELT.pointSize}
        color={KUIPER_BELT.color}
        transparent
        opacity={0.4}
        sizeAttenuation
      />
    </points>
  );
}

// ── Nearby Stars (interstellar layer) ───────────────────────────────

function NearbyStarField() {
  const { positions, colors } = useMemo(() => {
    const pos = new Float32Array(NEARBY_STARS.length * 3);
    const col = new Float32Array(NEARBY_STARS.length * 3);
    NEARBY_STARS.forEach((s, i) => {
      pos[i * 3] = s.x;
      pos[i * 3 + 1] = s.y;
      pos[i * 3 + 2] = s.z;
      const c = new THREE.Color(getStarColor(s.spect));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    });
    return { positions: pos, colors: col };
  }, []);

  return (
    <>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={2} vertexColors sizeAttenuation />
      </points>
      {NEARBY_STARS.filter((s) => s.mag < 5).map((s) => (
        <Html key={s.name} position={[s.x, s.y + 5, s.z]} style={{ pointerEvents: 'none' }}>
          <div style={{
            color: getStarColor(s.spect), fontSize: '10px',
            background: 'rgba(0,0,0,0.6)', padding: '2px 6px',
            borderRadius: '3px', whiteSpace: 'nowrap',
          }}>
            {s.name}
          </div>
        </Html>
      ))}
    </>
  );
}

// ── Milky Way Disc (galactic layer) ─────────────────────────────────

function MilkyWayDisc() {
  const texture = useMemo(() => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;

    // Spiral arms
    for (let arm = 0; arm < 4; arm++) {
      const armOffset = (arm / 4) * Math.PI * 2;
      for (let i = 0; i < 2000; i++) {
        const t = i / 2000;
        const r = t * size * 0.45;
        const theta = t * Math.PI * 3 + armOffset;
        const spread = 15 + t * 25;
        const x = cx + Math.cos(theta) * r + (Math.random() - 0.5) * spread;
        const y = cy + Math.sin(theta) * r + (Math.random() - 0.5) * spread;
        const brightness = (1 - t * 0.7) * 0.8;
        const gb = Math.floor(180 * brightness + Math.random() * 40);
        const rb = Math.floor(200 * brightness + Math.random() * 55);
        ctx.fillStyle = `rgba(${rb}, ${gb}, ${Math.floor(gb * 0.8)}, ${0.3 + Math.random() * 0.4})`;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    // Central bulge
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.15);
    gradient.addColorStop(0, 'rgba(255, 240, 200, 0.8)');
    gradient.addColorStop(0.5, 'rgba(255, 220, 150, 0.3)');
    gradient.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  return (
    <group rotation={[Math.PI / 3, 0, 0]}>
      <mesh>
        <planeGeometry args={[2000, 2000]} />
        <meshBasicMaterial map={texture} transparent opacity={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* Sun position marker */}
      <mesh position={[300, 100, 0]}>
        <sphereGeometry args={[5, 16, 16]} />
        <meshBasicMaterial color="#ffff00" />
      </mesh>
      <Html position={[300, 115, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{
          color: '#ffff00', fontSize: '11px', fontWeight: 600,
          background: 'rgba(0,0,0,0.6)', padding: '2px 6px', borderRadius: '3px',
        }}>
          Sun (You are here)
        </div>
      </Html>
    </group>
  );
}

// ── Thruster Particles ──────────────────────────────────────────────

function ThrusterParticles({ active }: { active: boolean }) {
  const pointsRef = useRef<THREE.Points>(null);
  const particleCount = 80;

  const velocities = useMemo(() => {
    const vel = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      vel[i * 3] = (Math.random() - 0.5) * 0.001;
      vel[i * 3 + 1] = -(0.002 + Math.random() * 0.004);
      vel[i * 3 + 2] = (Math.random() - 0.5) * 0.001;
    }
    return vel;
  }, []);

  const positions = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.003;
      pos[i * 3 + 1] = -Math.random() * 0.04;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.003;
    }
    return pos;
  }, []);

  useFrame(() => {
    if (!pointsRef.current || !active) return;
    const posAttr = pointsRef.current.geometry.attributes.position;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < particleCount; i++) {
      arr[i * 3] += velocities[i * 3];
      arr[i * 3 + 1] += velocities[i * 3 + 1];
      arr[i * 3 + 2] += velocities[i * 3 + 2];
      if (arr[i * 3 + 1] < -0.06) {
        arr[i * 3] = (Math.random() - 0.5) * 0.003;
        arr[i * 3 + 1] = -0.025;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 0.003;
      }
    }
    posAttr.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.003} color="#ff8833" transparent opacity={0.8} sizeAttenuation />
    </points>
  );
}

// ── Rocket Model ────────────────────────────────────────────────────

function RocketModel({ showThrusters = false }: { showThrusters?: boolean }) {
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh position={[0, 0.04, 0]}>
        <coneGeometry args={[0.008, 0.025, 8]} />
        <meshStandardMaterial color="#e0e0e0" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.04, 8]} />
        <meshStandardMaterial color="#cccccc" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.0085, 0.0085, 0.008, 8]} />
        <meshStandardMaterial color="#00d4ff" emissive="#00d4ff" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, -0.015, 0]}>
        <cylinderGeometry args={[0.008, 0.012, 0.015, 8]} />
        <meshStandardMaterial color="#888888" metalness={0.7} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.027, 0]}>
        <coneGeometry args={[0.01, 0.012, 8]} />
        <meshStandardMaterial color="#555555" metalness={0.8} roughness={0.2} />
      </mesh>
      {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((angle, i) => (
        <mesh
          key={i}
          position={[
            Math.cos(angle) * 0.012,
            -0.018,
            Math.sin(angle) * 0.012,
          ]}
          rotation={[0, -angle, 0]}
        >
          <boxGeometry args={[0.001, 0.02, 0.015]} />
          <meshStandardMaterial color="#cc3333" emissive="#cc3333" emissiveIntensity={0.2} />
        </mesh>
      ))}
      <mesh position={[0, -0.04, 0]}>
        <coneGeometry args={[0.007, 0.03, 8]} />
        <meshBasicMaterial color="#ff6600" transparent opacity={0.8} />
      </mesh>
      <mesh position={[0, -0.045, 0]}>
        <coneGeometry args={[0.004, 0.02, 8]} />
        <meshBasicMaterial color="#ffcc00" transparent opacity={0.9} />
      </mesh>
      <ThrusterParticles active={showThrusters} />
    </group>
  );
}

// ── Flight path ─────────────────────────────────────────────────────

function FlightPath({ waypoints }: { waypoints: Waypoint[] }) {
  const points = useMemo(
    () => waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au)),
    [waypoints],
  );
  if (points.length < 2) return null;
  return (
    <>
      <Line points={points} color="#00d4ff" lineWidth={3} transparent opacity={0.3} />
      <Line points={points} color="#ffffff" lineWidth={1.5} transparent opacity={0.8} />
    </>
  );
}

// ── Spacecraft with launch/arrival phases ───────────────────────────

function Spacecraft({ spline, progress }: { spline: THREE.CatmullRomCurve3; progress: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.PointLight>(null);
  const isLaunching = progress < 0.05;
  const isArriving = progress > 0.95;

  useFrame(() => {
    if (!groupRef.current) return;
    const t = Math.min(1, Math.max(0, progress));
    const pos = spline.getPointAt(t);
    groupRef.current.position.copy(pos);

    const lookT = Math.min(1, t + 0.01);
    const lookPos = spline.getPointAt(lookT);
    groupRef.current.lookAt(lookPos);

    if (glowRef.current) glowRef.current.position.copy(pos);
  });

  return (
    <>
      <group ref={groupRef} scale={[1.5, 1.5, 1.5]}>
        <RocketModel showThrusters={isLaunching || isArriving} />
      </group>
      <pointLight ref={glowRef} color="#ff6600" intensity={isLaunching ? 5 : 2} distance={0.5} />
    </>
  );
}

// ── Spacecraft trail ────────────────────────────────────────────────

function SpacecraftTrail({ spline, progress }: { spline: THREE.CatmullRomCurve3; progress: number }) {
  const trailPoints = useMemo(() => {
    if (progress <= 0) return [];
    const count = Math.max(2, Math.floor(progress * 100));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= count; i++) {
      const t = (i / count) * progress;
      pts.push(spline.getPointAt(Math.min(1, t)));
    }
    return pts;
  }, [spline, Math.floor(progress * 50)]);

  if (trailPoints.length < 2) return null;
  return <Line points={trailPoints} color="#00d4ff" lineWidth={2} transparent opacity={0.6} />;
}

// ── Endpoint markers ────────────────────────────────────────────────

function EndpointMarkers({ waypoints }: { waypoints: Waypoint[] }) {
  if (waypoints.length < 2) return null;
  const start = waypoints[0];
  const end = waypoints[waypoints.length - 1];

  return (
    <>
      <mesh position={[start.x_au, start.z_au, start.y_au]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.03, 0.05, 32]} />
        <meshBasicMaterial color="#00ff88" side={THREE.DoubleSide} transparent opacity={0.8} />
      </mesh>
      <Html position={[start.x_au, start.z_au + 0.1, start.y_au]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: '#00ff88', fontSize: '11px', fontWeight: 600, whiteSpace: 'nowrap' }}>
          DEPARTURE
        </div>
      </Html>
      <mesh position={[end.x_au, end.z_au, end.y_au]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.03, 0.05, 32]} />
        <meshBasicMaterial color="#ff4444" side={THREE.DoubleSide} transparent opacity={0.8} />
      </mesh>
      <Html position={[end.x_au, end.z_au + 0.1, end.y_au]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: '#ff4444', fontSize: '11px', fontWeight: 600, whiteSpace: 'nowrap' }}>
          ARRIVAL
        </div>
      </Html>
    </>
  );
}

// ── Camera with launch/arrival awareness ────────────────────────────

function AutoFrameCamera({ spline, playing, progress }: {
  spline: THREE.CatmullRomCurve3 | null;
  playing: boolean;
  progress: number;
}) {
  const { camera } = useThree();
  const hasFramed = useRef(false);

  useEffect(() => {
    if (spline && !hasFramed.current) {
      const box = new THREE.Box3();
      for (let i = 0; i <= 20; i++) {
        box.expandByPoint(spline.getPointAt(i / 20));
      }
      const center = new THREE.Vector3();
      box.getCenter(center);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      camera.position.set(center.x, center.y + maxDim * 1.5, center.z + maxDim * 1.5);
      camera.lookAt(center);
      hasFramed.current = true;
    }
  }, [spline, camera]);

  useEffect(() => {
    hasFramed.current = false;
  }, [spline]);

  useFrame(() => {
    if (!playing || !spline) return;
    const t = Math.min(1, Math.max(0, progress));
    const pos = spline.getPointAt(t);

    if (t < 0.05) {
      // Launch phase: close-up
      const camTarget = pos.clone().add(new THREE.Vector3(0.02, 0.01, 0.02));
      camera.position.lerp(camTarget, 0.05);
      camera.lookAt(pos.clone().add(new THREE.Vector3(0, 0.05, 0)));
    } else if (t > 0.95) {
      // Arrival phase: close approach
      const lookT = Math.min(1, t + 0.02);
      const ahead = spline.getPointAt(lookT);
      const camTarget = pos.clone().add(new THREE.Vector3(0.02, 0.01, 0.02));
      camera.position.lerp(camTarget, 0.05);
      camera.lookAt(ahead);
    } else {
      // Cruise: behind and above
      const lookT = Math.min(1, t + 0.05);
      const ahead = spline.getPointAt(lookT);
      const dir = ahead.clone().sub(pos).normalize();
      const camTarget = pos.clone()
        .sub(dir.multiplyScalar(0.5))
        .add(new THREE.Vector3(0, 0.3, 0));
      camera.position.lerp(camTarget, 0.03);
      camera.lookAt(pos);
    }
  });

  return null;
}

// ── Scale Indicator HUD ─────────────────────────────────────────────

function ScaleIndicator({ layer }: { layer: string }) {
  const labels: Record<string, string> = {
    launch: 'Planet Surface',
    orbital: 'Low Orbit',
    inner: 'Inner Solar System',
    outer: 'Outer Solar System',
    interstellar: 'Interstellar Space',
    galactic: 'Milky Way Galaxy',
  };

  return (
    <Html position={[0, 0, 0]} style={{ pointerEvents: 'none' }} fullscreen>
      <div style={{
        position: 'fixed', bottom: '80px', left: '50%', transform: 'translateX(-50%)',
        color: 'rgba(255,255,255,0.6)', fontSize: '12px', fontWeight: 500,
        background: 'rgba(0,0,0,0.4)', padding: '4px 12px', borderRadius: '12px',
        border: '1px solid rgba(255,255,255,0.1)',
      }}>
        {labels[layer] || layer}
      </div>
    </Html>
  );
}

// ── Star Field (from bodies API) ────────────────────────────────────

function StarField({ stars }: { stars: BodyInfo[] }) {
  const { positions, colors } = useMemo(() => {
    const pos = new Float32Array(stars.length * 3);
    const col = new Float32Array(stars.length * 3);
    stars.forEach((s, i) => {
      pos[i * 3] = s.x * 50;
      pos[i * 3 + 1] = s.z * 50;
      pos[i * 3 + 2] = s.y * 50;
      const c = new THREE.Color(getStarColor(s.spect));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    });
    return { positions: pos, colors: col };
  }, [stars]);

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.3} vertexColors sizeAttenuation />
    </points>
  );
}

// ── Main Scene ──────────────────────────────────────────────────────

interface UniverseSceneProps {
  bodies: BodyInfo[];
  waypoints: Waypoint[];
  progress: number;
  playing: boolean;
  speed: number;
  onProgressUpdate: (t: number) => void;
}

function SceneContent(props: UniverseSceneProps) {
  const { bodies, waypoints, progress, playing, onProgressUpdate } = props;
  const [spline, setSpline] = useState<THREE.CatmullRomCurve3 | null>(null);
  const scaleConfig = useScaleLayer();

  useEffect(() => {
    if (waypoints.length < 2) {
      setSpline(null);
      return;
    }
    const points = waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au));
    setSpline(new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5));
  }, [waypoints]);

  useFrame((_, delta) => {
    if (playing && spline) {
      const baseSpeed = 1 / 120;
      const next = Math.min(1, progress + delta * baseSpeed * props.speed);
      onProgressUpdate(next);
    }
  });

  const planets = bodies.filter((b) => b.type === 'planet');
  const moons = bodies.filter((b) => b.type === 'moon');
  const stars = bodies.filter((b) => b.type === 'star');

  return (
    <>
      <ambientLight intensity={0.2} />
      <pointLight position={[0, 0, 0]} intensity={3} color="#fff5e6" />
      <Stars radius={300} depth={100} count={50000} factor={4} fade speed={0.5} />
      <OrbitControls enablePan enableZoom enableRotate />

      {/* Sun */}
      {scaleConfig.sunScale > 0 && (
        <group scale={[scaleConfig.sunScale, scaleConfig.sunScale, scaleConfig.sunScale]}>
          <mesh>
            <sphereGeometry args={[0.07, 32, 32]} />
            <meshBasicMaterial color="#fffaf0" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.12, 32, 32]} />
            <meshBasicMaterial color="#ffcc00" transparent opacity={0.15} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.2, 32, 32]} />
            <meshBasicMaterial color="#ff8800" transparent opacity={0.05} />
          </mesh>
        </group>
      )}
      <pointLight position={[0, 0, 0]} color="#fff5e6" intensity={2} distance={40} />

      {/* Planets */}
      {planets.map((p) => <Planet key={p.name} body={p} scaleConfig={scaleConfig} />)}

      {/* Moons */}
      {scaleConfig.planetScale > 0 && moons.map((m) => (
        <mesh key={m.name} position={[m.x, m.z, m.y]}>
          <sphereGeometry args={[0.008, 16, 16]} />
          <meshStandardMaterial color="#cccccc" />
        </mesh>
      ))}

      {/* API Stars */}
      {stars.length > 0 && <StarField stars={stars} />}

      {/* Asteroid Belt */}
      {scaleConfig.showAsteroids && <AsteroidBelt />}

      {/* Kuiper Belt */}
      {scaleConfig.showKuiper && <KuiperBelt />}

      {/* Nearby Stars */}
      {scaleConfig.showNearbyStars && <NearbyStarField />}

      {/* Milky Way */}
      {scaleConfig.showGalaxy && <MilkyWayDisc />}

      {/* Flight path */}
      {waypoints.length > 1 && <FlightPath waypoints={waypoints} />}
      {waypoints.length > 1 && <EndpointMarkers waypoints={waypoints} />}

      {/* Spacecraft */}
      {spline && (
        <>
          <Spacecraft spline={spline} progress={progress} />
          <SpacecraftTrail spline={spline} progress={progress} />
        </>
      )}

      <AutoFrameCamera spline={spline} playing={playing} progress={progress} />
      <ScaleIndicator layer={scaleConfig.layer} />
    </>
  );
}

export default function UniverseScene(props: UniverseSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 3, 5], fov: 50 }}
      style={{ background: '#010106', width: '100%', height: '100%' }}
      gl={{ logarithmicDepthBuffer: true }}
    >
      <SceneContent {...props} />
    </Canvas>
  );
}
