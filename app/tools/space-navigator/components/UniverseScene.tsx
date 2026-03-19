'use client';

import { useRef, useMemo, useEffect, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { BodyInfo, Waypoint } from '../types';
import { PLANET_COLORS, PLANET_DISPLAY_RADIUS, getStarColor } from '../bodies';

// ── Orbital ring for a planet ───────────────────────────────────────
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

function Planet({ body }: { body: BodyInfo }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const color = PLANET_COLORS[body.name] || '#888888';
  const radius = PLANET_DISPLAY_RADIUS[body.name] || 0.02;
  // Orbital distance from Sun for the ring
  const orbitRadius = Math.sqrt(body.x ** 2 + body.y ** 2 + body.z ** 2);

  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.3;
  });

  return (
    <>
      {/* Orbital ring around the Sun */}
      <OrbitRing radius={orbitRadius} color={color} />

      {/* Planet sphere + glow + label */}
      <group position={[body.x, body.z, body.y]}>
        {/* Atmosphere glow */}
        <mesh>
          <sphereGeometry args={[radius * 1.4, 32, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.1} />
        </mesh>
        {/* Planet surface */}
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
        {/* Label */}
        <Html distanceFactor={5} style={{ pointerEvents: 'none' }}>
          <div style={{
            color: 'white', fontSize: '11px', textTransform: 'capitalize',
            background: 'rgba(0,0,0,0.7)', padding: '3px 8px', borderRadius: '4px',
            whiteSpace: 'nowrap', border: `1px solid ${color}44`,
            fontWeight: 500,
          }}>
            {body.name}
          </div>
        </Html>
      </group>
    </>
  );
}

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

// ── Flight path: solid glowing line ────────────────────────────────
function FlightPath({ waypoints }: { waypoints: Waypoint[] }) {
  const points = useMemo(
    () => waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au)),
    [waypoints],
  );
  if (points.length < 2) return null;
  return (
    <>
      {/* Outer glow */}
      <Line points={points} color="#00d4ff" lineWidth={3} transparent opacity={0.3} />
      {/* Core line */}
      <Line points={points} color="#ffffff" lineWidth={1.5} transparent opacity={0.8} />
    </>
  );
}

// ── Rocket built from primitives ───────────────────────────────────
function RocketModel() {
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      {/* Nosecone */}
      <mesh position={[0, 0.04, 0]}>
        <coneGeometry args={[0.008, 0.025, 8]} />
        <meshStandardMaterial color="#e0e0e0" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Main body */}
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.04, 8]} />
        <meshStandardMaterial color="#cccccc" metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Body stripe */}
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.0085, 0.0085, 0.008, 8]} />
        <meshStandardMaterial color="#00d4ff" emissive="#00d4ff" emissiveIntensity={0.5} />
      </mesh>
      {/* Engine section */}
      <mesh position={[0, -0.015, 0]}>
        <cylinderGeometry args={[0.008, 0.012, 0.015, 8]} />
        <meshStandardMaterial color="#888888" metalness={0.7} roughness={0.2} />
      </mesh>
      {/* Engine nozzle */}
      <mesh position={[0, -0.027, 0]}>
        <coneGeometry args={[0.01, 0.012, 8]} />
        <meshStandardMaterial color="#555555" metalness={0.8} roughness={0.2} />
      </mesh>
      {/* Fins (4x) */}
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
      {/* Engine flame */}
      <mesh position={[0, -0.04, 0]}>
        <coneGeometry args={[0.007, 0.03, 8]} />
        <meshBasicMaterial color="#ff6600" transparent opacity={0.8} />
      </mesh>
      <mesh position={[0, -0.045, 0]}>
        <coneGeometry args={[0.004, 0.02, 8]} />
        <meshBasicMaterial color="#ffcc00" transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

// ── Spacecraft with trail ──────────────────────────────────────────
function Spacecraft({ spline, progress }: { spline: THREE.CatmullRomCurve3; progress: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.PointLight>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    const t = Math.min(1, Math.max(0, progress));
    const pos = spline.getPointAt(t);
    groupRef.current.position.copy(pos);

    // Look ahead for orientation
    const lookT = Math.min(1, t + 0.01);
    const lookPos = spline.getPointAt(lookT);
    groupRef.current.lookAt(lookPos);

    // Engine glow follows
    if (glowRef.current) glowRef.current.position.copy(pos);
  });

  return (
    <>
      <group ref={groupRef} scale={[1.5, 1.5, 1.5]}>
        <RocketModel />
      </group>
      {/* Engine glow light */}
      <pointLight ref={glowRef} color="#ff6600" intensity={2} distance={0.5} />
    </>
  );
}

// ── Trail behind spacecraft ────────────────────────────────────────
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
  }, [spline, Math.floor(progress * 50)]); // update every 2%

  if (trailPoints.length < 2) return null;
  return <Line points={trailPoints} color="#00d4ff" lineWidth={2} transparent opacity={0.6} />;
}

// ── Camera that frames the trajectory ──────────────────────────────
function AutoFrameCamera({ spline, playing, progress }: {
  spline: THREE.CatmullRomCurve3 | null;
  playing: boolean;
  progress: number;
}) {
  const { camera } = useThree();
  const hasFramed = useRef(false);

  useEffect(() => {
    // Frame the trajectory when it first appears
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

  // Reset when new trajectory
  useEffect(() => {
    hasFramed.current = false;
  }, [spline]);

  // Follow spacecraft during playback
  useFrame(() => {
    if (!playing || !spline) return;
    const t = Math.min(1, Math.max(0, progress));
    const pos = spline.getPointAt(t);
    const lookT = Math.min(1, t + 0.05);
    const ahead = spline.getPointAt(lookT);
    const dir = ahead.clone().sub(pos).normalize();

    // Camera behind and above spacecraft
    const camTarget = pos.clone()
      .sub(dir.multiplyScalar(0.5))
      .add(new THREE.Vector3(0, 0.3, 0));

    camera.position.lerp(camTarget, 0.03);
    camera.lookAt(pos);
  });

  return null;
}

// ── Departure/Arrival markers ──────────────────────────────────────
function EndpointMarkers({ waypoints }: { waypoints: Waypoint[] }) {
  if (waypoints.length < 2) return null;
  const start = waypoints[0];
  const end = waypoints[waypoints.length - 1];

  return (
    <>
      {/* Departure ring */}
      <mesh position={[start.x_au, start.z_au, start.y_au]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.03, 0.05, 32]} />
        <meshBasicMaterial color="#00ff88" side={THREE.DoubleSide} transparent opacity={0.8} />
      </mesh>
      <Html position={[start.x_au, start.z_au + 0.1, start.y_au]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: '#00ff88', fontSize: '11px', fontWeight: 600, whiteSpace: 'nowrap' }}>
          DEPARTURE
        </div>
      </Html>

      {/* Arrival ring */}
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

// ── Main Scene ─────────────────────────────────────────────────────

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

  // Build spline from waypoints
  useEffect(() => {
    if (waypoints.length < 2) {
      setSpline(null);
      return;
    }
    const points = waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au));
    setSpline(new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5));
  }, [waypoints]);

  // Animate progress
  useFrame((_, delta) => {
    if (playing && spline) {
      const baseSpeed = 1 / 120; // 120 seconds for full journey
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

      {/* Sun core */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.07, 32, 32]} />
        <meshBasicMaterial color="#fffaf0" />
      </mesh>
      {/* Sun glow */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.12, 32, 32]} />
        <meshBasicMaterial color="#ffcc00" transparent opacity={0.15} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.2, 32, 32]} />
        <meshBasicMaterial color="#ff8800" transparent opacity={0.05} />
      </mesh>
      <pointLight position={[0, 0, 0]} color="#fff5e6" intensity={2} distance={40} />

      {/* Planets */}
      {planets.map((p) => <Planet key={p.name} body={p} />)}

      {/* Moons */}
      {moons.map((m) => (
        <mesh key={m.name} position={[m.x, m.z, m.y]}>
          <sphereGeometry args={[0.008, 16, 16]} />
          <meshStandardMaterial color="#cccccc" />
        </mesh>
      ))}

      {/* Stars */}
      {stars.length > 0 && <StarField stars={stars} />}

      {/* Flight path line (always visible when route exists) */}
      {waypoints.length > 1 && <FlightPath waypoints={waypoints} />}

      {/* Departure/Arrival markers */}
      {waypoints.length > 1 && <EndpointMarkers waypoints={waypoints} />}

      {/* Spacecraft + trail (uses state, not ref — always renders when spline exists) */}
      {spline && (
        <>
          <Spacecraft spline={spline} progress={progress} />
          <SpacecraftTrail spline={spline} progress={progress} />
        </>
      )}

      {/* Camera auto-framing */}
      <AutoFrameCamera spline={spline} playing={playing} progress={progress} />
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
