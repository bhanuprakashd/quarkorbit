'use client';

import { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Line, Html, Stars } from '@react-three/drei';
import * as THREE from 'three';
import {
  SceneData, circularOrbitRing, hohmannArc,
  planetOrbitRing, solarArc,
  PLANET_SMA_AU, PLANET_COLORS,
} from './orbitMath';

// Ecliptic [x,y,z] → Three.js [x,z,y]  (ecliptic plane becomes XZ horizontal plane)
function ec(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, z, y);
}
function ecTuple(v: [number, number, number]): [number, number, number] {
  return [v[0], v[2], v[1]];
}

// ── Shared primitives ────────────────────────────────────────────────

function OrbitRing({ points, color = '#ffffff', opacity = 0.3 }: {
  points: THREE.Vector3[]; color?: string; opacity?: number;
}) {
  return <Line points={points} color={color} lineWidth={1} transparent opacity={opacity} />;
}

function SpacecraftDot({ arc, t }: { arc: THREE.Vector3[]; t: number }) {
  const idx = Math.min(Math.floor(t * (arc.length - 1)), arc.length - 1);
  const pos = arc[idx];
  return (
    <Html position={pos} center style={{ pointerEvents: 'none', userSelect: 'none' }}>
      <span style={{ fontSize: '18px', filter: 'drop-shadow(0 0 4px #00ff88)' }}>🚀</span>
    </Html>
  );
}

// ── Earth scene ──────────────────────────────────────────────────────

function EarthScene({ r1_km, r2_km, t }: { r1_km: number; r2_km: number; t: number }) {
  const dep = useMemo(() => circularOrbitRing(r1_km), [r1_km]);
  const arr = useMemo(() => circularOrbitRing(r2_km), [r2_km]);
  const arc = useMemo(() => hohmannArc(r1_km, r2_km), [r1_km, r2_km]);

  const alt1 = Math.round(r1_km - 6371);
  const alt2 = Math.round(r2_km - 6371);

  return (
    <>
      {/* Earth */}
      <mesh>
        <sphereGeometry args={[1, 32, 32]} />
        <meshStandardMaterial color="#1a6ba0" />
      </mesh>
      {/* Orbit rings */}
      <OrbitRing points={dep} color="#aaaaff" opacity={0.5} />
      <OrbitRing points={arr} color="#ffaaaa" opacity={0.5} />
      {/* Transfer arc */}
      <Line points={arc} color="#00ff88" lineWidth={2} />
      <SpacecraftDot arc={arc} t={t} />
      {/* Labels */}
      <Html position={[dep[32].x * 1.12, 0.08, dep[32].z * 1.12]} center>
        <span style={{ color: '#aaaaff', fontSize: '10px', whiteSpace: 'nowrap' }}>
          {alt1 > 0 ? `+${alt1} km` : `r=${r1_km} km`}
        </span>
      </Html>
      <Html position={[arr[32].x * 1.08, 0.08, arr[32].z * 1.08]} center>
        <span style={{ color: '#ffaaaa', fontSize: '10px', whiteSpace: 'nowrap' }}>
          {alt2 > 0 ? `+${alt2} km` : `r=${r2_km} km`}
        </span>
      </Html>
    </>
  );
}

// ── Solar scene ──────────────────────────────────────────────────────

function SolarScene({
  r1_au, r2_au, tof_days, departure_body, arrival_body, t,
}: {
  r1_au: [number, number, number];
  r2_au: [number, number, number];
  tof_days: number;
  departure_body: string;
  arrival_body: string;
  t: number;
}) {
  const arc = useMemo(() => solarArc(ecTuple(r1_au), ecTuple(r2_au)), [r1_au, r2_au]);

  return (
    <>
      {/* Sun */}
      <mesh>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshStandardMaterial color="#FFD700" emissive="#FFD700" emissiveIntensity={3} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={3} color="#FFF5E0" />

      {/* Planet orbit rings */}
      {Object.entries(PLANET_SMA_AU).map(([name, sma]) => {
        const pts = planetOrbitRing(sma);
        const isActive = name === departure_body || name === arrival_body;
        return (
          <OrbitRing key={name} points={pts}
            color={isActive ? PLANET_COLORS[name] : '#444455'}
            opacity={isActive ? 0.7 : 0.25}
          />
        );
      })}

      {/* Planet dots at transfer positions */}
      {[
        { body: departure_body, pos: ec(...r1_au) },
        { body: arrival_body,   pos: ec(...r2_au) },
      ].map(({ body, pos }) => (
        <group key={body}>
          <mesh position={pos}>
            <sphereGeometry args={[0.035, 12, 12]} />
            <meshStandardMaterial
              color={PLANET_COLORS[body] ?? '#ffffff'}
              emissive={PLANET_COLORS[body] ?? '#ffffff'}
              emissiveIntensity={1}
            />
          </mesh>
          <Html position={[pos.x, pos.y + 0.08, pos.z]} center>
            <span style={{ color: PLANET_COLORS[body] ?? '#fff', fontSize: '10px', textTransform: 'capitalize' }}>
              {body}
            </span>
          </Html>
        </group>
      ))}

      {/* Transfer arc */}
      <Line points={arc} color="#00ff88" lineWidth={2} />
      <SpacecraftDot arc={arc} t={t} />

      {/* TOF label at midpoint */}
      {arc[50] && (
        <Html position={[arc[50].x, arc[50].y + 0.12, arc[50].z]} center>
          <span style={{ color: '#00ff88', fontSize: '10px' }}>{tof_days} days</span>
        </Html>
      )}
    </>
  );
}

// ── Solar positions scene (no arc) ───────────────────────────────────

function SolarPositionsScene({ planets }: {
  planets: { name: string; x_au: number; y_au: number; z_au: number }[];
}) {
  return (
    <>
      <mesh>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshStandardMaterial color="#FFD700" emissive="#FFD700" emissiveIntensity={3} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={3} color="#FFF5E0" />
      {Object.entries(PLANET_SMA_AU).map(([name, sma]) => (
        <OrbitRing key={name} points={planetOrbitRing(sma)} color="#444455" opacity={0.2} />
      ))}
      {planets.map(({ name, x_au, y_au, z_au }) => {
        const pos = ec(x_au, y_au, z_au);
        return (
          <group key={name}>
            <mesh position={pos}>
              <sphereGeometry args={[0.04, 12, 12]} />
              <meshStandardMaterial
                color={PLANET_COLORS[name] ?? '#ffffff'}
                emissive={PLANET_COLORS[name] ?? '#ffffff'}
                emissiveIntensity={1.5}
              />
            </mesh>
            <Html position={[pos.x, pos.y + 0.08, pos.z]} center>
              <span style={{ color: PLANET_COLORS[name] ?? '#fff', fontSize: '10px', textTransform: 'capitalize' }}>
                {name}
              </span>
            </Html>
          </group>
        );
      })}
    </>
  );
}

// ── Idle scene ───────────────────────────────────────────────────────

function IdleScene() {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((_, delta) => { ref.current.rotation.y += delta * 0.1; });
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.5, 16, 16]} />
      <meshStandardMaterial color="#1a6ba0" wireframe />
    </mesh>
  );
}

// ── Main export ──────────────────────────────────────────────────────

export default function OrbitViewer({ sceneData }: { sceneData: SceneData }) {
  const [t, setT] = useState(0);

  const modeLabel =
    sceneData.mode === 'earth' ? '🌍 Earth Orbit' :
    sceneData.mode === 'solar' || sceneData.mode === 'solar-positions' ? '☀️ Solar System' :
    null;

  const showSlider = sceneData.mode === 'earth' || sceneData.mode === 'solar';

  const cameraPos: [number, number, number] =
    sceneData.mode === 'earth' ? [0, 8, 8] :
    sceneData.mode === 'solar' || sceneData.mode === 'solar-positions' ? [0, 6, 10] :
    [0, 0, 4];

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0a0a1a' }}>
      {/* Mode badge */}
      {modeLabel && (
        <div style={{
          position: 'absolute', top: '12px', right: '12px', zIndex: 10,
          padding: '4px 10px', borderRadius: '20px',
          background: 'rgba(0,0,0,0.6)', border: '1px solid #333',
          fontSize: '11px', color: '#ccc',
        }}>
          {modeLabel}
        </div>
      )}

      {/* Canvas */}
      <div style={{ flex: 1, position: 'relative' }}>
        <Canvas camera={{ position: cameraPos, fov: 50 }} style={{ background: '#050510' }}>
          <ambientLight intensity={0.2} />
          <Stars radius={80} depth={50} count={1000} factor={3} />
          <OrbitControls enablePan={true} enableZoom={true} enableRotate={true} />

          {sceneData.mode === 'idle' && <IdleScene />}
          {sceneData.mode === 'earth' && (
            <EarthScene r1_km={sceneData.r1_km} r2_km={sceneData.r2_km} t={t} />
          )}
          {sceneData.mode === 'solar' && (
            <SolarScene {...sceneData} t={t} />
          )}
          {sceneData.mode === 'solar-positions' && (
            <SolarPositionsScene planets={sceneData.planets} />
          )}
        </Canvas>

        {/* Idle overlay */}
        {sceneData.mode === 'idle' && (
          <div style={{
            position: 'absolute', bottom: '60px', left: 0, right: 0,
            textAlign: 'center', color: '#555', fontSize: '12px', pointerEvents: 'none',
          }}>
            Ask a mission question to visualize the trajectory
          </div>
        )}
      </div>

      {/* Timeline slider */}
      {showSlider && (
        <div style={{ padding: '10px 16px', background: '#0d0d1f', borderTop: '1px solid #1a1a2e' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '11px', color: '#555', minWidth: '60px' }}>Timeline</span>
            <input
              type="range" min={0} max={100} value={Math.round(t * 100)}
              onChange={e => setT(Number(e.target.value) / 100)}
              style={{ flex: 1, accentColor: '#00ff88' }}
            />
            <span style={{ fontSize: '11px', color: '#555', minWidth: '32px', textAlign: 'right' }}>
              {Math.round(t * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
