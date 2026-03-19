'use client';

import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { BodyInfo, Waypoint } from '../types';
import { PLANET_COLORS, PLANET_DISPLAY_RADIUS, getStarColor } from '../bodies';

function Planet({ body }: { body: BodyInfo }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const color = PLANET_COLORS[body.name] || '#888888';
  const radius = PLANET_DISPLAY_RADIUS[body.name] || 0.02;

  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.1;
  });

  return (
    <group position={[body.x, body.z, body.y]}>
      <mesh ref={meshRef}>
        <sphereGeometry args={[radius, 32, 32]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <Html distanceFactor={5} style={{ pointerEvents: 'none' }}>
        <div style={{
          color: 'white', fontSize: '10px', textTransform: 'capitalize',
          background: 'rgba(0,0,0,0.6)', padding: '2px 6px', borderRadius: '4px',
          whiteSpace: 'nowrap',
        }}>
          {body.name}
        </div>
      </Html>
    </group>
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

function Spacecraft({
  splineRef,
  progressRef,
}: {
  splineRef: React.MutableRefObject<THREE.CatmullRomCurve3 | null>;
  progressRef: React.MutableRefObject<number>;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const trailRef = useRef<THREE.BufferGeometry>(null);
  const trailPositions = useRef<number[]>([]);

  useFrame(() => {
    if (!splineRef.current || !meshRef.current) return;
    const t = Math.min(1, Math.max(0, progressRef.current));
    const pos = splineRef.current.getPointAt(t);
    meshRef.current.position.copy(pos);

    const lookT = Math.min(1, t + 0.01);
    const lookPos = splineRef.current.getPointAt(lookT);
    meshRef.current.lookAt(lookPos);

    trailPositions.current.push(pos.x, pos.y, pos.z);
    if (trailPositions.current.length > 900) {
      trailPositions.current = trailPositions.current.slice(-900);
    }
    if (trailRef.current) {
      const arr = new Float32Array(trailPositions.current);
      trailRef.current.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    }
  });

  return (
    <>
      <mesh ref={meshRef}>
        <coneGeometry args={[0.015, 0.05, 8]} />
        <meshStandardMaterial color="#00d4ff" emissive="#00d4ff" emissiveIntensity={0.5} />
      </mesh>
      <line>
        <bufferGeometry ref={trailRef} />
        <lineBasicMaterial color="#00d4ff" transparent opacity={0.4} />
      </line>
    </>
  );
}

function FlightPath({ waypoints }: { waypoints: Waypoint[] }) {
  const points = useMemo(
    () => waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au)),
    [waypoints],
  );
  if (points.length < 2) return null;
  return (
    <Line
      points={points}
      color="#ffffff"
      lineWidth={1}
      transparent
      opacity={0.2}
      dashed
      dashScale={50}
      dashSize={0.02}
      gapSize={0.02}
    />
  );
}

function CameraFollow({
  splineRef,
  progressRef,
  following,
}: {
  splineRef: React.MutableRefObject<THREE.CatmullRomCurve3 | null>;
  progressRef: React.MutableRefObject<number>;
  following: boolean;
}) {
  const { camera } = useThree();

  useFrame(() => {
    if (!following || !splineRef.current) return;
    const t = Math.min(1, Math.max(0, progressRef.current));
    const pos = splineRef.current.getPointAt(t);
    const lookT = Math.min(1, t + 0.02);
    const lookPos = splineRef.current.getPointAt(lookT);
    const dir = lookPos.clone().sub(pos).normalize();
    const camPos = pos.clone().sub(dir.multiplyScalar(0.3)).add(new THREE.Vector3(0, 0.15, 0));
    camera.position.lerp(camPos, 0.05);
    camera.lookAt(pos);
  });

  return null;
}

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
  const splineRef = useRef<THREE.CatmullRomCurve3 | null>(null);
  const progressRef = useRef(0);
  progressRef.current = progress;

  useEffect(() => {
    if (waypoints.length < 2) {
      splineRef.current = null;
      return;
    }
    const points = waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au));
    splineRef.current = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  }, [waypoints]);

  useFrame((_, delta) => {
    if (playing && splineRef.current) {
      const baseSpeed = 1 / 60;
      const next = Math.min(1, progressRef.current + delta * baseSpeed * props.speed);
      progressRef.current = next;
      onProgressUpdate(next);
    }
  });

  const planets = bodies.filter((b) => b.type === 'planet');
  const moons = bodies.filter((b) => b.type === 'moon');
  const stars = bodies.filter((b) => b.type === 'star');

  return (
    <>
      <ambientLight intensity={0.15} />
      <pointLight position={[0, 0, 0]} intensity={2} color="#fff5e6" />
      <Stars radius={300} depth={100} count={50000} factor={4} fade speed={0.5} />
      <OrbitControls enablePan enableZoom enableRotate />

      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.05, 32, 32]} />
        <meshBasicMaterial color="#fff5e6" />
      </mesh>

      {planets.map((p) => <Planet key={p.name} body={p} />)}

      {moons.map((m) => (
        <mesh key={m.name} position={[m.x, m.z, m.y]}>
          <sphereGeometry args={[0.008, 16, 16]} />
          <meshStandardMaterial color="#cccccc" />
        </mesh>
      ))}

      {stars.length > 0 && <StarField stars={stars} />}

      {waypoints.length > 1 && <FlightPath waypoints={waypoints} />}

      {waypoints.length > 1 && splineRef.current && (
        <>
          <Spacecraft splineRef={splineRef} progressRef={progressRef} />
          <CameraFollow splineRef={splineRef} progressRef={progressRef} following={playing} />
        </>
      )}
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
