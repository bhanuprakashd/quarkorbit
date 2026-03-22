'use client';

import { useRef, useMemo, useState, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Line, Html, Stars } from '@react-three/drei';
import * as THREE from 'three';
import {
  SceneData, circularOrbitRing, hohmannArc,
  planetOrbitRing, solarArc, planetPositionAtDate,
  PLANET_SMA_AU, PLANET_COLORS,
  MOON_DATA, MoonEntry, moonOrbitRing,
} from './orbitMath';

const PLANET_SIZES_KM: Record<string, number> = {
  mercury: 2440,
  venus: 6052,
  earth: 6371,
  mars: 3390,
  jupiter: 69911,
  saturn: 58232,
  uranus: 25362,
  neptune: 24622,
};

const PLANET_COLORS_ENHANCED: Record<string, string> = {
  mercury: '#a5a5a5',
  venus: '#e6c87a',
  earth: '#4a90d9',
  mars: '#c1440e',
  jupiter: '#c88b3a',
  saturn: '#e8d5a3',
  uranus: '#7de8e8',
  neptune: '#4169e1',
};

const KUIPER_BELT_ASTEROID_COUNT = 300;

function ec(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, z, y);
}
function ecTuple(v: [number, number, number]): [number, number, number] {
  return [v[0], v[2], v[1]];
}

function OrbitRing({ points, color = '#ffffff', opacity = 0.3, lineWidth = 1 }: {
  points: THREE.Vector3[]; color?: string; opacity?: number; lineWidth?: number;
}) {
  return <Line points={points} color={color} lineWidth={lineWidth} transparent opacity={opacity} />;
}

function SpacecraftDot({ arc, t }: { arc: THREE.Vector3[]; t: number }) {
  if (arc.length === 0) return null;
  const frac = Math.max(0, Math.min(1, t)) * (arc.length - 1);
  const lo = Math.floor(frac);
  const hi = Math.min(lo + 1, arc.length - 1);
  const alpha = frac - lo;
  const pos = new THREE.Vector3().lerpVectors(arc[lo], arc[hi], alpha);
  return (
    <Html position={pos} center style={{ pointerEvents: 'none', userSelect: 'none' }}>
      <span style={{ fontSize: '20px', filter: 'drop-shadow(0 0 8px #00ff88) drop-shadow(0 0 16px #00ff88)' }}>🚀</span>
    </Html>
  );
}

function Sun({ size }: { size: number }) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[size, 32, 32]} />
        <meshStandardMaterial
          color="#fff4e0"
          emissive="#ffaa00"
          emissiveIntensity={4}
        />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={2} color="#fff5e0" distance={200} decay={0.5} />
      <ambientLight intensity={0.15} />
    </group>
  );
}

function KuiperBeltAsteroids({ sceneRadius }: { sceneRadius: number }) {
  const asteroids = useMemo(() => {
    const items: { position: THREE.Vector3; size: number; color: string }[] = [];
    for (let i = 0; i < KUIPER_BELT_ASTEROID_COUNT; i++) {
      const r = 30 + Math.random() * 20;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 3;
      items.push({
        position: new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta)),
        size: 0.02 + Math.random() * 0.06,
        color: Math.random() > 0.5 ? '#8b7355' : '#6b5b4f',
      });
    }
    return items;
  }, []);

  if (sceneRadius < 25) return null;

  return (
    <group>
      {asteroids.map((asteroid, i) => (
        <mesh key={i} position={asteroid.position}>
          <sphereGeometry args={[asteroid.size, 6, 6]} />
          <meshStandardMaterial
            color={asteroid.color}
            roughness={0.9}
            metalness={0.1}
            transparent
            opacity={0.5}
          />
        </mesh>
      ))}
    </group>
  );
}

function Planet({
  name, position, sceneRadius, isActive, isDeparture, isArrival
}: {
  name: string;
  position: THREE.Vector3;
  sceneRadius: number;
  isActive: boolean;
  isDeparture?: boolean;
  isArrival?: boolean;
}) {
  const baseSize = PLANET_SIZES_KM[name] || 5000;
  const earthSize = PLANET_SIZES_KM.earth;
  const relativeSize = baseSize / earthSize;
  const planetSize = Math.max(0.08, Math.min(0.4, relativeSize * 0.06));
  
  const color = PLANET_COLORS_ENHANCED[name] || '#888888';
  const labelColor = isDeparture ? '#00ff88' : isArrival ? '#ff8800' : (isActive ? '#ffffff' : '#666666');
  const fontSize = isDeparture || isArrival ? 14 : isActive ? 12 : 10;
  const fontWeight = isDeparture || isArrival ? 700 : 500;
  
  return (
    <group>
      {(isDeparture || isArrival) && (
        <mesh position={position}>
          <sphereGeometry args={[planetSize * 2.5, 16, 16]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={1.0}
            transparent
            opacity={0.07}
            depthWrite={false}
          />
        </mesh>
      )}
      <mesh position={position}>
        <sphereGeometry args={[planetSize, 32, 32]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isDeparture || isArrival ? 2.0 : isActive ? 1.5 : 0.6}
          roughness={0.8}
          metalness={0.1}
          transparent={!isActive}
          opacity={isActive ? 1.0 : 0.7}
        />
      </mesh>
      
      {name === 'saturn' && (
        <group position={position}>
          <mesh rotation={[Math.PI / 2.2, 0, 0]}>
            <ringGeometry args={[planetSize * 1.5, planetSize * 2.5, 64]} />
            <meshStandardMaterial
              color="#c9b896"
              side={THREE.DoubleSide}
              transparent
              opacity={0.4}
            />
          </mesh>
        </group>
      )}
      
      {name === 'uranus' && (
        <group position={position}>
          <mesh rotation={[Math.PI / 2.2, 0, 0]}>
            <ringGeometry args={[planetSize * 1.4, planetSize * 2.1, 64]} />
            <meshStandardMaterial
              color="#7de8e8"
              side={THREE.DoubleSide}
              transparent
              opacity={0.35}
            />
          </mesh>
        </group>
      )}
      
      <Html position={[position.x, position.y + planetSize * 3.5, position.z]} center>
        <span style={{
          color: labelColor,
          fontSize: `${fontSize}px`,
          fontWeight,
          textTransform: 'capitalize',
          textShadow: '0 0 10px #000, 0 0 20px #000',
          whiteSpace: 'nowrap',
        }}>
          {name} {isDeparture ? '🚀' : ''}
        </span>
      </Html>
    </group>
  );
}

const MOON_SPEED = 500; // 500× real-time so orbits are visually animated

function MoonSystem({ planetPosition, planetName }: {
  planetPosition: THREE.Vector3;
  planetName: string;
}) {
  const moons = MOON_DATA.filter(m => m.parent === planetName);
  if (moons.length === 0) return null;

  return (
    <>
      {moons.map(moon => (
        <MoonOrbit key={moon.name} moon={moon} planetPosition={planetPosition} />
      ))}
    </>
  );
}

function MoonOrbit({ moon, planetPosition }: { moon: MoonEntry; planetPosition: THREE.Vector3 }) {
  const meshRef = useRef<THREE.Mesh>(null!);
  const orbitRing = useMemo(
    () => moonOrbitRing(planetPosition, moon.displayRadius),
    // Use scalar coords as deps — Vector3 is a new object reference each render
    [planetPosition.x, planetPosition.y, planetPosition.z, moon.displayRadius],
  );

  useFrame(() => {
    if (!meshRef.current) return;
    const angle = (Date.now() / 1000) * (2 * Math.PI / Math.abs(moon.periodDays * 86400)) * MOON_SPEED;
    const sign = moon.periodDays < 0 ? -1 : 1;
    meshRef.current.position.set(
      planetPosition.x + moon.displayRadius * Math.cos(sign * angle),
      planetPosition.y,
      planetPosition.z + moon.displayRadius * Math.sin(sign * angle),
    );
  });

  return (
    <>
      <Line points={orbitRing} color="#ffffff" lineWidth={0.4} transparent opacity={0.08} />
      <mesh ref={meshRef} position={[planetPosition.x + moon.displayRadius, planetPosition.y, planetPosition.z]}>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshStandardMaterial color={moon.color} emissive={moon.color} emissiveIntensity={1.2} />
      </mesh>
      {moon.displayRadius > 0.5 && (
        <Html
          position={[planetPosition.x + moon.displayRadius + 0.04, planetPosition.y + 0.04, planetPosition.z]}
          center
        >
          <span style={{ color: moon.color, fontSize: '9px', opacity: 0.7, whiteSpace: 'nowrap', textShadow: '0 0 4px #000' }}>
            {moon.name}
          </span>
        </Html>
      )}
    </>
  );
}

function AllPlanets({ sceneRadius, activePlanets, date }: {
  sceneRadius: number;
  activePlanets: string[];
  date?: string;
}) {
  const resolvedDate = date || new Date().toISOString().split('T')[0];

  const planetElements = useMemo(() => {
    const elements: { name: string; orbit: THREE.Vector3[]; color: string; position: THREE.Vector3 | null }[] = [];
    const sma = PLANET_SMA_AU;

    for (const name of Object.keys(sma)) {
      if (sma[name] > sceneRadius * 1.1) continue;
      // Skip active planets - they'll be shown at transfer positions
      if (activePlanets.includes(name)) continue;
      const pts = planetOrbitRing(name);
      const position = planetPositionAtDate(name, resolvedDate);
      elements.push({
        name,
        orbit: pts,
        color: PLANET_COLORS_ENHANCED[name] || '#444444',
        position,
      });
    }
    return elements;
  }, [sceneRadius, activePlanets, resolvedDate]);

  return (
    <>
      {planetElements.map(({ name, orbit, color, position }) => (
        <group key={name}>
          <OrbitRing
            points={orbit}
            color={color}
            opacity={0.15}
            lineWidth={0.8}
          />
          {position && (
            <Planet
              name={name}
              position={position}
              sceneRadius={sceneRadius}
              isActive={false}
            />
          )}
        </group>
      ))}
    </>
  );
}

function EarthScene({ r1_km, r2_km, t }: { r1_km: number; r2_km: number; t: number }) {
  const dep = useMemo(() => circularOrbitRing(r1_km), [r1_km]);
  const arr = useMemo(() => circularOrbitRing(r2_km), [r2_km]);
  const arc = useMemo(() => hohmannArc(r1_km, r2_km), [r1_km, r2_km]);

  const alt1 = Math.round(r1_km - 6371);
  const alt2 = Math.round(r2_km - 6371);

  return (
    <>
      <mesh>
        <sphereGeometry args={[1, 32, 32]} />
        <meshStandardMaterial color="#4a90d9" />
      </mesh>
      <OrbitRing points={dep} color="#aaaaff" opacity={0.5} />
      <OrbitRing points={arr} color="#ffaaaa" opacity={0.5} />
      <Line points={arc} color="#00ff88" lineWidth={2} />
      <SpacecraftDot arc={arc} t={t} />
      <Html position={[dep[32].x * 1.15, 0.15, dep[32].z * 1.15]} center>
        <span style={{ color: '#aaaaff', fontSize: '11px', whiteSpace: 'nowrap', textShadow: '0 0 4px #000' }}>
          {alt1 > 0 ? `+${alt1} km` : `${r1_km} km`}
        </span>
      </Html>
      <Html position={[arr[32].x * 1.12, 0.15, arr[32].z * 1.12]} center>
        <span style={{ color: '#ffaaaa', fontSize: '11px', whiteSpace: 'nowrap', textShadow: '0 0 4px #000' }}>
          {alt2 > 0 ? `+${alt2} km` : `${r2_km} km`}
        </span>
      </Html>
    </>
  );
}

function CameraController({ dist }: { dist: number }) {
  const { camera } = useThree();
  const targetDist = Math.max(dist * 1.8, 20);
  useEffect(() => {
    camera.position.set(0, targetDist * 0.4, targetDist * 0.7);
    camera.lookAt(0, 0, 0);
  }, [camera, targetDist]);
  return null;
}

function SolarScene({
  r1_au, r2_au, tof_days, departure_body, arrival_body, t, windows, departure_date,
}: {
  r1_au: [number, number, number];
  r2_au: [number, number, number];
  tof_days: number;
  departure_body: string;
  arrival_body: string;
  t: number;
  windows?: { r1_au: [number, number, number]; r2_au: [number, number, number]; tof_days: number; total_dv_km_s: number }[];
  departure_date?: string;
}) {
  const arc = useMemo(() => {
    if (!r1_au || !r2_au || r1_au.some(isNaN) || r2_au.some(isNaN)) {
      return [];
    }
    return solarArc(ecTuple(r1_au), ecTuple(r2_au));
  }, [r1_au, r2_au]);
  
  const otherArcs = useMemo(() => {
    if (!windows || windows.length <= 1) return [];
    return windows.slice(1).filter(w => w.r1_au && w.r2_au).map(w => ({
      arc: solarArc(ecTuple(w.r1_au), ecTuple(w.r2_au)),
    }));
  }, [windows]);

  const sceneRadius = Math.max(
    r1_au ? Math.sqrt(r1_au[0]**2 + r1_au[1]**2 + r1_au[2]**2) : 0,
    r2_au ? Math.sqrt(r2_au[0]**2 + r2_au[1]**2 + r2_au[2]**2) : 0,
    10
  ) * 1.4;

  const sunSize = Math.min(0.3, sceneRadius * 0.012);
  const activePlanets = [departure_body, arrival_body];

  // Get orbit rings for active planets
  const activeOrbits = useMemo(() => {
    return activePlanets.map(name => ({
      name,
      orbit: planetOrbitRing(name),
      color: PLANET_COLORS_ENHANCED[name] || '#444444',
    })).filter(o => o.orbit.length > 0);
  }, [activePlanets]);

  return (
    <>
      <Sun size={sunSize} />
      <Stars radius={300} depth={100} count={4000} factor={5} saturation={0} />
      
      {/* Active planet orbits */}
      {activeOrbits.map(({ name, orbit, color }) => (
        <OrbitRing key={`active-orbit-${name}`} points={orbit} color={color} opacity={0.5} lineWidth={1.2} />
      ))}
      
      <AllPlanets sceneRadius={sceneRadius} activePlanets={activePlanets} date={departure_date} />
      
      <KuiperBeltAsteroids sceneRadius={sceneRadius} />

      <Planet
        name={departure_body}
        position={ec(...r1_au)}
        sceneRadius={sceneRadius}
        isActive={true}
        isDeparture={true}
      />
      <MoonSystem planetPosition={ec(...r1_au)} planetName={departure_body} />

      <Planet
        name={arrival_body}
        position={ec(...r2_au)}
        sceneRadius={sceneRadius}
        isActive={true}
        isArrival={true}
      />
      <MoonSystem planetPosition={ec(...r2_au)} planetName={arrival_body} />

      {otherArcs.map(({ arc: otherArc }, idx) => (
        otherArc && otherArc.length > 1 && (
          <Line key={`other-${idx}`} points={otherArc} color="#00ff88" lineWidth={1} transparent opacity={0.12} />
        )
      ))}

      {arc && arc.length > 1 && (
        <>
          {/* Glow layer */}
          <Line points={arc} color="#00ff88" lineWidth={10} transparent opacity={0.08} />
          <Line points={arc} color="#00ff88" lineWidth={5} transparent opacity={0.15} />
          {/* Main arc */}
          <Line points={arc} color="#00ff88" lineWidth={2.5} />
          <SpacecraftDot arc={arc} t={t} />
        </>
      )}

      {arc && arc.length > 1 && arc[Math.floor(arc.length / 2)] && (
        <Html position={[arc[Math.floor(arc.length / 2)].x, arc[Math.floor(arc.length / 2)].y + 0.5, arc[Math.floor(arc.length / 2)].z]} center>
          <span style={{ color: '#00ff88', fontSize: '12px', fontWeight: 600, textShadow: '0 0 6px #000' }}>
            {tof_days} days
          </span>
        </Html>
      )}

      {windows && windows.length > 1 && (
        <Html position={[0, sceneRadius * 0.9, 0]} center>
          <span style={{ 
            color: '#00d4ff', 
            fontSize: '13px', 
            fontWeight: 600, 
            background: 'rgba(0,0,0,0.85)', 
            padding: '8px 16px', 
            borderRadius: '20px',
            border: '1px solid #00d4ff40',
            textShadow: '0 0 4px #000' 
          }}>
            {windows.length} windows • Best: {windows[0].total_dv_km_s.toFixed(2)} km/s
          </span>
        </Html>
      )}

      <Html position={[-sceneRadius * 0.85, -sceneRadius * 0.8, 0]} center>
        <div style={{ color: '#666', fontSize: '10px', textAlign: 'left', textShadow: '0 0 2px #000' }}>
          <div>Scale: 1 AU ≈ {Math.round(sceneRadius / 10)} units</div>
          <div style={{ marginTop: '3px' }}>○ Sun • ● Planets • ═ Transfer</div>
        </div>
      </Html>
    </>
  );
}

function SolarPositionsScene({ planets }: {
  planets: { name: string; x_au: number; y_au: number; z_au: number }[];
}) {
  const sceneRadius = Math.max(
    ...planets.map(p => Math.sqrt(p.x_au**2 + p.y_au**2 + p.z_au**2)),
    10
  ) * 1.5;

  const sunSize = Math.min(0.25, sceneRadius * 0.01);
  const activePlanets = planets.map(p => p.name);

  return (
    <>
      <Sun size={sunSize} />
      <Stars radius={300} depth={100} count={4000} factor={5} saturation={0} />
      
      <AllPlanets sceneRadius={sceneRadius} activePlanets={activePlanets} />
      <KuiperBeltAsteroids sceneRadius={sceneRadius} />
      
      {planets.map(({ name, x_au, y_au, z_au }) => (
        <group key={name}>
          <Planet
            name={name}
            position={ec(x_au, y_au, z_au)}
            sceneRadius={sceneRadius}
            isActive={true}
          />
          <MoonSystem planetPosition={ec(x_au, y_au, z_au)} planetName={name} />
        </group>
      ))}
    </>
  );
}

function IdleScene() {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((_, delta) => { ref.current.rotation.y += delta * 0.1; });
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.5, 16, 16]} />
      <meshStandardMaterial color="#4a90d9" wireframe />
    </mesh>
  );
}

export default function OrbitViewer({ sceneData }: { sceneData: SceneData }) {
  const [t, setT] = useState(0);

  const modeLabel =
    sceneData.mode === 'earth' ? '🌍 Earth Orbit' :
    sceneData.mode === 'solar' || sceneData.mode === 'solar-positions' ? '☀️ Solar System' :
    null;

  const showSlider = sceneData.mode === 'earth' || sceneData.mode === 'solar';

  const cameraPos: [number, number, number] =
    sceneData.mode === 'earth' ? [0, 8, 8] :
    sceneData.mode === 'solar' || sceneData.mode === 'solar-positions' ? [0, 12, 18] :
    [0, 0, 4];

  const maxOrbitDist: number | null = (() => {
    if (sceneData.mode === 'solar') {
      const d1 = Math.sqrt(sceneData.r1_au[0] ** 2 + sceneData.r1_au[1] ** 2 + sceneData.r1_au[2] ** 2);
      const d2 = Math.sqrt(sceneData.r2_au[0] ** 2 + sceneData.r2_au[1] ** 2 + sceneData.r2_au[2] ** 2);
      return Math.max(d1, d2, 5);
    }
    if (sceneData.mode === 'solar-positions' && sceneData.planets.length > 0) {
      return Math.max(...sceneData.planets.map(p => Math.sqrt(p.x_au ** 2 + p.y_au ** 2 + p.z_au ** 2)), 5);
    }
    return null;
  })();

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#020208' }}>
      {modeLabel && (
        <div style={{
          position: 'absolute', top: '12px', right: '12px', zIndex: 10,
          padding: '6px 12px', borderRadius: '20px',
          background: 'rgba(0,0,0,0.7)', border: '1px solid #333',
          fontSize: '12px', color: '#ccc',
        }}>
          {modeLabel}
        </div>
      )}

      <div style={{ flex: 1, position: 'relative' }}>
        <Canvas camera={{ position: cameraPos, fov: 45 }} style={{ background: '#010106' }}>
          <ambientLight intensity={0.1} />
          <OrbitControls enablePan={true} enableZoom={true} enableRotate={true} minDistance={2} maxDistance={500} />
          {maxOrbitDist !== null && <CameraController dist={maxOrbitDist} />}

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

        {sceneData.mode === 'idle' && (
          <div style={{
            position: 'absolute', bottom: '60px', left: 0, right: 0,
            textAlign: 'center', color: '#444', fontSize: '13px', pointerEvents: 'none',
          }}>
            Ask about space missions to visualize trajectories
          </div>
        )}
      </div>

      {showSlider && (
        <div style={{ padding: '12px 20px', background: '#0a0a15', borderTop: '1px solid #1a1a2e' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '11px', color: '#444', minWidth: '60px' }}>Timeline</span>
            <input
              type="range" min={0} max={100} value={Math.round(t * 100)}
              onChange={e => setT(Number(e.target.value) / 100)}
              style={{ flex: 1, accentColor: '#00ff88', cursor: 'pointer' }}
            />
            <span style={{ fontSize: '11px', color: '#666', minWidth: '40px', textAlign: 'right' }}>
              {Math.round(t * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
