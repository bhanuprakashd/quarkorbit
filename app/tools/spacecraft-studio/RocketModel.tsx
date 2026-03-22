'use client';

import { useRef, useMemo, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';

/* ── Types ────────────────────────────────────────────────────────── */

export interface StageSpec {
  stageNumber: number;
  name: string;
  length: number;
  diameter: number;
  engineName: string;
  engineCount: number;
  propellantType: string;
  thrustVacuum: number;
  burnTime?: number;
}

export interface BoosterSpec {
  count: number;
  name: string;
  length: number;
  diameter: number;
  engineName: string;
  thrustVacuum: number;
  propellantType: string;
}

export interface RocketSpec {
  id: string;
  name: string;
  variant?: string;
  status: string;
  firstFlight: number;
  totalHeight: number;
  coreDiameter: number;
  liftoffMass: number;
  payloadLEO: number | null;
  payloadGTO?: number | null;
  payloadSSO?: number | null;
  numStages: number;
  fairingDiameter?: number;
  fairingLength?: number;
  boosters?: BoosterSpec;
  stages: StageSpec[];
}

/* ── Constants ────────────────────────────────────────────────────── */
const SCALE = 0.02;

/* ── Lerp helper ──────────────────────────────────────────────────── */
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.min(Math.max(t, 0), 1);
}

/* ── Procedural panel texture ─────────────────────────────────────── */
function createPanelTexture(color: string, variant: 'white' | 'metal' | 'carbon' = 'white'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);

  // Panel lines
  ctx.strokeStyle = variant === 'metal' ? 'rgba(100,100,120,0.12)' :
                    variant === 'carbon' ? 'rgba(0,0,0,0.15)' : 'rgba(0,0,0,0.05)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }

  // Rivets
  if (variant !== 'carbon') {
    ctx.fillStyle = variant === 'metal' ? 'rgba(150,150,160,0.2)' : 'rgba(0,0,0,0.03)';
    for (let y = 0; y < 256; y += 32) {
      for (let x = 8; x < 256; x += 16) {
        ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  return tex;
}

/* ── Von Karman Ogive Nose Cone ───────────────────────────────────── */
function NoseCone({ y, radius, length, color = '#f0f0f0' }: { y: number; radius: number; length: number; color?: string }) {
  const geom = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    // Build from tip (top) to base (bottom) so the cone points UP
    for (let i = 40; i >= 0; i--) {
      const x = (i / 40) * length;
      const theta = Math.acos(1 - (2 * x) / length);
      const r = (radius / Math.sqrt(Math.PI)) * Math.sqrt(theta - Math.sin(2 * theta) / 2);
      pts.push(new THREE.Vector2(Math.max(r, 0.001), length - x));
    }
    return new THREE.LatheGeometry(pts, 32);
  }, [radius, length]);

  return (
    <mesh position={[0, y, 0]} geometry={geom}>
      <meshStandardMaterial color={color} metalness={0.1} roughness={0.4} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── De Laval Engine Nozzle ───────────────────────────────────────── */
function EngineNozzle({ position, scale = 1, glowing = false }: {
  position: [number, number, number]; scale?: number; glowing?: boolean;
}) {
  const geom = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const Rt = 0.08 * scale, Re = 0.35 * scale, Rc = 0.15 * scale;

    // Convergent
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(new THREE.Vector2(Rc - (Rc - Rt) * t * t, -t * 0.2 * scale));
    }
    // Divergent (parabolic bell)
    for (let i = 1; i <= 20; i++) {
      const t = i / 20;
      pts.push(new THREE.Vector2(Rt + (Re - Rt) * (1 - (1 - t) ** 2), -0.2 * scale - t * 0.5 * scale));
    }
    return new THREE.LatheGeometry(pts, 16);
  }, [scale]);

  const flameRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (flameRef.current && glowing) {
      const flicker = 0.2 + Math.sin(state.clock.elapsedTime * 20) * 0.05 + Math.random() * 0.05;
      (flameRef.current.material as THREE.MeshBasicMaterial).opacity = flicker;
      flameRef.current.scale.y = 0.8 + Math.sin(state.clock.elapsedTime * 15) * 0.2;
    }
  });

  return (
    <group position={position}>
      <mesh geometry={geom}>
        <meshStandardMaterial color="#2a2a2a" metalness={0.85} roughness={0.2} side={THREE.DoubleSide} />
      </mesh>
      {/* Inner lining */}
      <mesh position={[0, -0.05 * scale, 0]}>
        <cylinderGeometry args={[0.08 * scale, 0.08 * scale, 0.05 * scale, 12]} />
        <meshStandardMaterial color="#333" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Exhaust flame */}
      {glowing && (
        <>
          <mesh ref={flameRef} position={[0, -0.55 * scale, 0]}>
            <coneGeometry args={[0.28 * scale, 0.7 * scale, 12, 1, true]} />
            <meshBasicMaterial color="#ff6600" transparent opacity={0.2} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh position={[0, -0.45 * scale, 0]}>
            <coneGeometry args={[0.15 * scale, 0.4 * scale, 12, 1, true]} />
            <meshBasicMaterial color="#ffaa00" transparent opacity={0.15} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
          </mesh>
          {/* Point light for glow */}
          <pointLight position={[0, -0.5 * scale, 0]} intensity={0.3} color="#ff6600" distance={2} />
        </>
      )}
    </group>
  );
}

/* ── Engine Cluster ───────────────────────────────────────────────── */
function EngineCluster({ count, y, stageRadius, scale = 1 }: {
  count: number; y: number; stageRadius: number; scale?: number;
}) {
  if (count === 1) return <EngineNozzle position={[0, y, 0]} scale={scale} glowing />;

  const engines: React.ReactElement[] = [];
  const r = count <= 4 ? stageRadius * 0.4 : stageRadius * 0.55;
  const s = count <= 4 ? scale * 0.7 : scale * 0.45;

  for (let i = 0; i < Math.min(count, count > 9 ? count - 1 : count); i++) {
    const angle = (i / (count > 9 ? count - 1 : count)) * Math.PI * 2;
    engines.push(<EngineNozzle key={i} position={[Math.cos(angle) * r, y, Math.sin(angle) * r]} scale={s} glowing />);
  }
  if (count > 9) engines.push(<EngineNozzle key="c" position={[0, y, 0]} scale={s} glowing />);

  return <>{engines}</>;
}

/* ── Animated Stage ───────────────────────────────────────────────── */
function AnimatedStage({ targetY, length, radius, color, variant, stage, stageIndex, showLabels, nextDiameter }: {
  targetY: number; length: number; radius: number; color: string;
  variant: 'white' | 'metal' | 'carbon'; stage: StageSpec; stageIndex: number;
  showLabels: boolean; nextDiameter?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const currentY = useRef(targetY);

  const tex = useMemo(() => createPanelTexture(color, variant), [color, variant]);
  const metalness = variant === 'metal' ? 0.6 : variant === 'carbon' ? 0.1 : 0.15;
  const roughness = variant === 'metal' ? 0.3 : variant === 'carbon' ? 0.6 : 0.4;

  useFrame(() => {
    currentY.current = lerp(currentY.current, targetY, 0.08);
    if (groupRef.current) groupRef.current.position.y = currentY.current;
  });

  return (
    <group ref={groupRef} position={[0, targetY, 0]}>
      {/* Main body */}
      <mesh position={[0, length / 2, 0]}>
        <cylinderGeometry args={[radius, radius, length, 24]} />
        <meshStandardMaterial map={tex} color={color} metalness={metalness} roughness={roughness} />
      </mesh>

      {/* Marking stripe */}
      {stageIndex === 0 && (
        <mesh position={[0, length * 0.85, 0]}>
          <cylinderGeometry args={[radius + 0.01, radius + 0.01, length * 0.03, 24]} />
          <meshStandardMaterial color="#0b3d91" metalness={0.1} roughness={0.5} />
        </mesh>
      )}

      {/* Interstage taper */}
      {nextDiameter && Math.abs(nextDiameter - stage.diameter) > 0.2 && (
        <mesh position={[0, length + 0.5, 0]}>
          <cylinderGeometry args={[nextDiameter / 2, radius, Math.min(1.5, length * 0.1), 24]} />
          <meshStandardMaterial color="#c0c0c0" metalness={0.5} roughness={0.3} />
        </mesh>
      )}

      {/* Separator ring */}
      {stageIndex > 0 && (
        <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[radius + 0.05, 0.03, 6, 32]} />
          <meshStandardMaterial color="#cc3333" metalness={0.6} roughness={0.3} />
        </mesh>
      )}

      {/* Engines */}
      <EngineCluster count={stage.engineCount} y={-0.1} stageRadius={radius} scale={stage.diameter / 3.5} />

      {/* Labels */}
      {showLabels && (
        <Billboard position={[radius + 1.8, length / 2, 0]}>
          <Text fontSize={0.9} color="#10b981" anchorX="left">{stage.name}</Text>
          <Text fontSize={0.6} color="#888" anchorX="left" position={[0, -0.85, 0]}>
            {stage.engineName} x{stage.engineCount} · {(stage.thrustVacuum * stage.engineCount / 1000).toFixed(1)} MN
          </Text>
        </Billboard>
      )}
    </group>
  );
}

/* ── Booster ──────────────────────────────────────────────────────── */
function Booster({ position, length, diameter, propellantType }: {
  position: [number, number, number]; length: number; diameter: number; propellantType: string;
}) {
  const r = diameter / 2;
  const isSolid = propellantType.toLowerCase().includes('solid');
  const color = isSolid ? '#e8dcc8' : '#f0f0f0';

  return (
    <group position={position}>
      <mesh position={[0, length / 2, 0]}>
        <cylinderGeometry args={[r, r, length, 16]} />
        <meshStandardMaterial color={color} metalness={isSolid ? 0.1 : 0.15} roughness={isSolid ? 0.6 : 0.4} />
      </mesh>
      <NoseCone y={length} radius={r} length={r * 2} color={color} />
      {/* Struts */}
      <mesh position={[r * 0.3, length * 0.3, 0]} rotation={[0, 0, Math.PI / 12]}>
        <boxGeometry args={[0.06, 0.5, 0.06]} />
        <meshStandardMaterial color="#555" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[r * 0.3, length * 0.7, 0]} rotation={[0, 0, Math.PI / 12]}>
        <boxGeometry args={[0.06, 0.5, 0.06]} />
        <meshStandardMaterial color="#555" metalness={0.7} roughness={0.3} />
      </mesh>
      <EngineNozzle position={[0, -0.1, 0]} scale={diameter / 3.5} glowing />
    </group>
  );
}

/* ── Full Rocket Assembly ─────────────────────────────────────────── */
function RocketAssembly({ rocket, exploded, showLabels }: {
  rocket: RocketSpec; exploded: boolean; showLabels: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => { if (groupRef.current) groupRef.current.rotation.y += delta * 0.12; });

  const sortedStages = useMemo(() => [...rocket.stages].sort((a, b) => a.stageNumber - b.stageNumber), [rocket.stages]);

  let currentY = 0;
  const stageData = sortedStages.map((stage, i) => {
    const y = currentY + (exploded ? i * 3 : 0);
    const item = { y, stage, index: i };
    currentY += stage.length;
    return item;
  });

  const centerOffset = -rocket.totalHeight / 2;

  const getVariant = (stage: StageSpec): 'white' | 'metal' | 'carbon' => {
    const p = stage.propellantType.toLowerCase();
    if (p.includes('solid')) return 'carbon';
    if (p.includes('lh2') || p.includes('cryo') || p.includes('lox')) return 'metal';
    return 'white';
  };

  const getColor = (stage: StageSpec, idx: number): string => {
    const p = stage.propellantType.toLowerCase();
    if (p.includes('solid')) return '#e8dcc8';
    if (p.includes('lh2') || p.includes('cryo')) return '#d8d8e0';
    return idx === 0 ? '#f2f2f2' : '#e8e8e8';
  };

  return (
    <group ref={groupRef} scale={SCALE}>
      <group position={[0, centerOffset, 0]}>
        {stageData.map((sd) => (
          <AnimatedStage
            key={sd.stage.stageNumber}
            targetY={sd.y}
            length={sd.stage.length}
            radius={sd.stage.diameter / 2}
            color={getColor(sd.stage, sd.index)}
            variant={getVariant(sd.stage)}
            stage={sd.stage}
            stageIndex={sd.index}
            showLabels={showLabels}
            nextDiameter={sd.index < stageData.length - 1 ? stageData[sd.index + 1].stage.diameter : undefined}
          />
        ))}

        {/* Fairing */}
        <group position={[0, stageData[stageData.length - 1].y + stageData[stageData.length - 1].stage.length + (exploded ? stageData.length * 3 : 0), 0]}>
          <NoseCone
            y={0}
            radius={(rocket.fairingDiameter || rocket.coreDiameter) / 2}
            length={rocket.fairingLength || rocket.totalHeight * 0.15}
          />
          <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[(rocket.fairingDiameter || rocket.coreDiameter) / 2 + 0.02, 0.015, 4, 32]} />
            <meshStandardMaterial color="#999" metalness={0.5} roughness={0.5} />
          </mesh>
          {showLabels && (
            <Billboard position={[(rocket.fairingDiameter || rocket.coreDiameter) / 2 + 1.8, (rocket.fairingLength || rocket.totalHeight * 0.15) / 2, 0]}>
              <Text fontSize={0.9} color="#10b981" anchorX="left">Payload Fairing</Text>
            </Billboard>
          )}
        </group>

        {/* Boosters */}
        {rocket.boosters && rocket.boosters.count > 0 && (() => {
          const offset = rocket.coreDiameter / 2 + rocket.boosters.diameter / 2 + 0.15;
          const els: React.ReactElement[] = [];
          for (let i = 0; i < rocket.boosters.count; i++) {
            const a = (i / rocket.boosters.count) * Math.PI * 2 - Math.PI / 2;
            els.push(
              <Booster key={`b${i}`}
                position={[Math.cos(a) * offset, 0, Math.sin(a) * offset]}
                length={rocket.boosters.length} diameter={rocket.boosters.diameter}
                propellantType={rocket.boosters.propellantType}
              />
            );
          }
          if (showLabels) {
            els.push(
              <Billboard key="bl" position={[offset + rocket.boosters.diameter / 2 + 1.8, rocket.boosters.length / 2, 0]}>
                <Text fontSize={0.9} color="#f0c040" anchorX="left">
                  {rocket.boosters.name} x{rocket.boosters.count}
                </Text>
              </Billboard>
            );
          }
          return <>{els}</>;
        })()}
      </group>
    </group>
  );
}

/* ── Engine Detail View ──────────────────────────────────────────── */
function EngineDetailView({ rocket }: { rocket: RocketSpec }) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => { if (groupRef.current) groupRef.current.rotation.y += delta * 0.2; });

  const stage1 = rocket.stages.find(s => s.stageNumber === 1);
  if (!stage1) return null;

  const s = Math.max(rocket.coreDiameter / 4, 0.5);

  return (
    <group ref={groupRef} scale={0.8}>
      {/* Main nozzle */}
      <EngineNozzle position={[0, 0.5, 0]} scale={s * 2} glowing />

      {/* Combustion chamber */}
      <mesh position={[0, 0.5 + s * 0.2, 0]}>
        <cylinderGeometry args={[s * 0.35, s * 0.4, s * 0.5, 20]} />
        <meshStandardMaterial color="#2a2a2a" metalness={0.85} roughness={0.2} />
      </mesh>

      {/* Turbopumps */}
      <mesh position={[s * 0.35, 0.5 + s * 0.45, 0]}>
        <cylinderGeometry args={[s * 0.12, s * 0.12, s * 0.3, 12]} />
        <meshStandardMaterial color="#444" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[-s * 0.35, 0.5 + s * 0.4, 0]}>
        <cylinderGeometry args={[s * 0.1, s * 0.1, s * 0.25, 12]} />
        <meshStandardMaterial color="#444" metalness={0.8} roughness={0.25} />
      </mesh>

      {/* Feed lines */}
      {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((angle, i) => (
        <mesh key={i} position={[Math.cos(angle) * s * 0.45, 0.5 + s * 0.1, Math.sin(angle) * s * 0.45]}>
          <cylinderGeometry args={[0.012, 0.012, s * 0.5, 4]} />
          <meshStandardMaterial color="#666" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}

      {/* Gimbal ring */}
      <mesh position={[0, 0.5 + s * 0.48, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[s * 0.38, 0.02, 6, 24]} />
        <meshStandardMaterial color="#555" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Injector plate */}
      <mesh position={[0, 0.5 + s * 0.45, 0]}>
        <cylinderGeometry args={[s * 0.33, s * 0.33, 0.015, 20]} />
        <meshStandardMaterial color="#8B4513" metalness={0.6} roughness={0.4} />
      </mesh>

      {/* Labels */}
      <Billboard position={[s * 0.9, 0.5 - s * 0.3, 0]}>
        <Text fontSize={0.1} color="#ff6600" anchorX="left">Nozzle Exit</Text>
      </Billboard>
      <Billboard position={[s * 0.9, 0.5 + s * 0.2, 0]}>
        <Text fontSize={0.1} color="#10b981" anchorX="left">Combustion Chamber</Text>
      </Billboard>
      <Billboard position={[s * 0.9, 0.5 + s * 0.45, 0]}>
        <Text fontSize={0.1} color="#3b82f6" anchorX="left">Turbopump + Injector</Text>
      </Billboard>
      <Billboard position={[s * 0.9, 0.5 + s * 0.55, 0]}>
        <Text fontSize={0.1} color="#8b5cf6" anchorX="left">Gimbal Mount</Text>
      </Billboard>

      {/* Title */}
      <Billboard position={[0, -0.7, 0]}>
        <Text fontSize={0.14} color="#fff">{stage1.engineName} Engine</Text>
        <Text fontSize={0.08} color="#888" position={[0, -0.16, 0]}>
          {stage1.thrustVacuum.toLocaleString()} kN · {stage1.propellantType}
        </Text>
      </Billboard>
    </group>
  );
}

/* ── Canvas Export ────────────────────────────────────────────────── */
export default function RocketViewer({ rocket, exploded = false, showLabels = true, viewMode = 'rocket' }: {
  rocket: RocketSpec; exploded: boolean; showLabels: boolean; viewMode?: 'rocket' | 'engine';
}) {
  const cam: [number, number, number] = viewMode === 'engine' ? [0, 0.5, 2] : [0, 0.5, 3.5];

  return (
    <Canvas
      camera={{ position: cam, fov: 40 }}
      style={{ background: 'radial-gradient(ellipse at center, #1a1a2e 0%, #0a0a18 100%)' }}
      gl={{ antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.2;
      }}
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[8, 12, 8]} intensity={1.2} />
      <directionalLight position={[-5, 5, -5]} intensity={0.4} color="#8888ff" />
      <pointLight position={[0, -3, 0]} intensity={0.5} color="#ff6600" distance={6} />
      <hemisphereLight args={['#aaccff', '#222244', 0.3]} />

      {/* Ground grid */}
      <gridHelper args={[20, 40, '#1a1a3a', '#0d0d20']} position={[0, -1.8, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.81, 0]}>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#080818" />
      </mesh>

      {viewMode === 'rocket' ? (
        <RocketAssembly rocket={rocket} exploded={exploded} showLabels={showLabels} />
      ) : (
        <EngineDetailView rocket={rocket} />
      )}

      <OrbitControls enablePan enableZoom enableRotate minDistance={0.5} maxDistance={12} maxPolarAngle={Math.PI * 0.85} />
    </Canvas>
  );
}
