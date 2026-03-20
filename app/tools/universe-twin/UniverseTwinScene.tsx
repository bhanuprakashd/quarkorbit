'use client';

import { useRef, useMemo, useState, useCallback, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, Html } from '@react-three/drei';
import * as THREE from 'three';

// ── Types ────────────────────────────────────────────────────────────

interface Galaxy {
  name: string;
  x: number;
  y: number;
  z: number;
  ra: number;
  dec: number;
  redshift: number;
  distance_mpc: number;
  type: string;
  magnitude: number;
  group: string;
}

interface UniverseTwinSceneProps {
  galaxies: Galaxy[];
  activeGroup: string | null;
  onSelectGalaxy: (galaxy: Galaxy | null) => void;
  onZoomChange: (mpc: number) => void;
}

// ── Color by type ────────────────────────────────────────────────────

function getGalaxyColor(type: string): string {
  if (/^E\d?$/i.test(type) || /^E[0-7]$/i.test(type)) return '#ff6b6b';
  if (/^S[0abc]?$/i.test(type) || /^SB[abc]?$/i.test(type)) return '#4ecdc4';
  if (/^Irr$/i.test(type)) return '#ffe66d';
  if (/QSO|BL\s?Lac/i.test(type)) return '#ff00ff';
  if (/Peculiar/i.test(type)) return '#a78bfa';
  // Fallback: check first letter
  if (type.startsWith('E')) return '#ff6b6b';
  if (type.startsWith('S')) return '#4ecdc4';
  return '#888899';
}

// ── Scale factor: map Mpc to scene units ─────────────────────────────
// Use log scale to compress the vast distance range

const SCENE_SCALE = 0.05; // Mpc -> scene units multiplier

// ── Milky Way Origin Marker ──────────────────────────────────────────

function MilkyWayMarker() {
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.5;
    if (glowRef.current) {
      const s = 1 + Math.sin(Date.now() * 0.002) * 0.15;
      glowRef.current.scale.setScalar(s);
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Core */}
      <mesh ref={meshRef}>
        <sphereGeometry args={[0.3, 32, 32]} />
        <meshBasicMaterial color="#fffaf0" />
      </mesh>
      {/* Inner glow */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.6, 32, 32]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.12} />
      </mesh>
      {/* Outer glow */}
      <mesh>
        <sphereGeometry args={[1.0, 32, 32]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.04} />
      </mesh>
      <Html distanceFactor={15} style={{ pointerEvents: 'none' }}>
        <div style={{
          color: '#f59e0b', fontSize: '12px', fontWeight: 700,
          background: 'rgba(0,0,0,0.7)', padding: '4px 10px', borderRadius: '6px',
          whiteSpace: 'nowrap', border: '1px solid rgba(245,158,11,0.3)',
          textShadow: '0 0 8px rgba(245,158,11,0.5)',
        }}>
          Milky Way (You are here)
        </div>
      </Html>
    </group>
  );
}

// ── Galaxy Point Cloud ───────────────────────────────────────────────

function GalaxyCloud({
  galaxies,
  activeGroup,
  onHover,
  onClick,
}: {
  galaxies: Galaxy[];
  activeGroup: string | null;
  onHover: (idx: number | null) => void;
  onClick: (idx: number) => void;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const { camera, raycaster, pointer } = useThree();

  const { positions, colors, sizes, baseColors } = useMemo(() => {
    const count = galaxies.length;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const baseCols = new Float32Array(count * 3);
    const sz = new Float32Array(count);

    galaxies.forEach((g, i) => {
      pos[i * 3] = g.x * SCENE_SCALE;
      pos[i * 3 + 1] = g.y * SCENE_SCALE;
      pos[i * 3 + 2] = g.z * SCENE_SCALE;

      const c = new THREE.Color(getGalaxyColor(g.type));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      baseCols[i * 3] = c.r;
      baseCols[i * 3 + 1] = c.g;
      baseCols[i * 3 + 2] = c.b;

      // Brighter magnitude = lower number = larger point
      const magNorm = Math.max(0.3, 1.0 - (g.magnitude + 5) / 30);
      sz[i] = magNorm * 3.0;
    });

    return { positions: pos, colors: col, sizes: sz, baseColors: baseCols };
  }, [galaxies]);

  // Update colors when activeGroup changes
  useEffect(() => {
    if (!pointsRef.current) return;
    const colorAttr = pointsRef.current.geometry.attributes.color;
    const arr = colorAttr.array as Float32Array;

    for (let i = 0; i < galaxies.length; i++) {
      if (activeGroup === null) {
        arr[i * 3] = baseColors[i * 3];
        arr[i * 3 + 1] = baseColors[i * 3 + 1];
        arr[i * 3 + 2] = baseColors[i * 3 + 2];
      } else if (galaxies[i].group === activeGroup) {
        // Highlighted: full brightness
        arr[i * 3] = baseColors[i * 3];
        arr[i * 3 + 1] = baseColors[i * 3 + 1];
        arr[i * 3 + 2] = baseColors[i * 3 + 2];
      } else {
        // Dimmed
        arr[i * 3] = baseColors[i * 3] * 0.15;
        arr[i * 3 + 1] = baseColors[i * 3 + 1] * 0.15;
        arr[i * 3 + 2] = baseColors[i * 3 + 2] * 0.15;
      }
    }
    colorAttr.needsUpdate = true;
  }, [activeGroup, galaxies, baseColors]);

  // Raycast on pointer move for hover detection
  const lastHover = useRef<number | null>(null);

  useFrame(() => {
    if (!pointsRef.current) return;
    raycaster.setFromCamera(pointer, camera);
    raycaster.params.Points = { threshold: 0.5 };
    const intersects = raycaster.intersectObject(pointsRef.current);

    if (intersects.length > 0) {
      const idx = intersects[0].index ?? null;
      if (idx !== lastHover.current) {
        lastHover.current = idx;
        onHover(idx);
      }
    } else if (lastHover.current !== null) {
      lastHover.current = null;
      onHover(null);
    }
  });

  const handleClick = useCallback(() => {
    if (lastHover.current !== null) {
      onClick(lastHover.current);
    }
  }, [onClick]);

  return (
    <points ref={pointsRef} onClick={handleClick}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={2.5}
        vertexColors
        sizeAttenuation
        transparent
        opacity={0.9}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

// ── Hover Label ──────────────────────────────────────────────────────

function HoverLabel({ galaxy }: { galaxy: Galaxy }) {
  return (
    <Html
      position={[
        galaxy.x * SCENE_SCALE,
        galaxy.y * SCENE_SCALE + 0.8,
        galaxy.z * SCENE_SCALE,
      ]}
      style={{ pointerEvents: 'none' }}
    >
      <div style={{
        color: '#ffffff', fontSize: '12px', fontWeight: 600,
        background: 'rgba(0,0,0,0.85)', padding: '6px 12px', borderRadius: '6px',
        whiteSpace: 'nowrap', border: `1px solid ${getGalaxyColor(galaxy.type)}44`,
        boxShadow: `0 0 12px ${getGalaxyColor(galaxy.type)}22`,
      }}>
        <div>{galaxy.name}</div>
        <div style={{ fontSize: '10px', fontWeight: 400, color: 'rgba(255,255,255,0.6)', marginTop: '2px' }}>
          {galaxy.type} &middot; {galaxy.distance_mpc.toFixed(1)} Mpc &middot; z={galaxy.redshift.toFixed(4)}
        </div>
      </div>
    </Html>
  );
}

// ── Zoom Tracker ─────────────────────────────────────────────────────

function ZoomTracker({ onZoomChange }: { onZoomChange: (mpc: number) => void }) {
  const { camera } = useThree();

  useFrame(() => {
    const dist = camera.position.length();
    // Convert scene units back to Mpc
    const mpc = dist / SCENE_SCALE;
    // Approximate scale bar: ~1/10 of visible width
    const scaleBarMpc = mpc * 0.1;
    onZoomChange(scaleBarMpc);
  });

  return null;
}

// ── Scene Content ────────────────────────────────────────────────────

function SceneContent({
  galaxies,
  activeGroup,
  onSelectGalaxy,
  onZoomChange,
}: UniverseTwinSceneProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const handleHover = useCallback((idx: number | null) => {
    setHoveredIdx(idx);
  }, []);

  const handleClick = useCallback((idx: number) => {
    onSelectGalaxy(galaxies[idx] || null);
  }, [galaxies, onSelectGalaxy]);

  return (
    <>
      <ambientLight intensity={0.1} />
      <Stars radius={500} depth={200} count={30000} factor={4} fade speed={0.3} />

      <MilkyWayMarker />

      <GalaxyCloud
        galaxies={galaxies}
        activeGroup={activeGroup}
        onHover={handleHover}
        onClick={handleClick}
      />

      {hoveredIdx !== null && galaxies[hoveredIdx] && (
        <HoverLabel galaxy={galaxies[hoveredIdx]} />
      )}

      <OrbitControls
        enablePan
        enableZoom
        enableRotate
        minDistance={0.5}
        maxDistance={500}
        zoomSpeed={0.8}
      />

      <ZoomTracker onZoomChange={onZoomChange} />
    </>
  );
}

// ── Exported Scene Wrapper ───────────────────────────────────────────

export default function UniverseTwinScene(props: UniverseTwinSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 30, 50], fov: 55 }}
      style={{ background: '#010106', width: '100%', height: '100%' }}
      gl={{ logarithmicDepthBuffer: true, antialias: true }}
    >
      <SceneContent {...props} />
    </Canvas>
  );
}
