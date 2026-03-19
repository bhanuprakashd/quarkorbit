// app/tools/satellite-tracker/SatelliteGlobe.tsx
'use client';

import { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { Globe } from 'lucide-react';
import { TLESatellite, CATEGORY_COLORS, SatelliteRecord, initSatelliteRecords, satGeodetic } from './satelliteUtils';

// ── WebGL detection ──────────────────────────────────────────────────

function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

// ── Earth ────────────────────────────────────────────────────────────

function Earth() {
  const texture = useTexture('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg');
  return (
    <>
      <mesh>
        <sphereGeometry args={[1, 64, 64]} />
        <meshPhongMaterial map={texture} />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.02, 32, 32]} />
        <meshPhongMaterial
          color="#4477ff"
          transparent
          opacity={0.08}
          side={THREE.BackSide}
          emissive="#2244cc"
          emissiveIntensity={0.3}
        />
      </mesh>
    </>
  );
}

// ── Satellite Points ─────────────────────────────────────────────────

interface SatPointsProps {
  tles: TLESatellite[];
  filterCategory: string;
  onSelectSat: (noradId: number) => void;
  onPositionsReady: (count: number) => void;
  onTick: (secondsAgo: number) => void;
}

function SatPoints({ tles, filterCategory, onSelectSat, onPositionsReady, onTick }: SatPointsProps) {
  const pointsRef = useRef<THREE.Points>(null!);
  const colorAttrRef = useRef<THREE.BufferAttribute>(null!);
  const workerRef = useRef<Worker | null>(null);
  const positionsRef = useRef<Float32Array>(new Float32Array(0));
  const idsRef = useRef<Int32Array>(new Int32Array(0));
  const lastTickRef = useRef<number>(Date.now());

  const { colorsArray, count } = useMemo(() => {
    const n = tles.length;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const cat = tles[i].category;
      const hex = CATEGORY_COLORS[cat] ?? '#6b7280';
      const c = new THREE.Color(hex);
      colors[i * 3]     = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    return { colorsArray: colors, count: n };
  }, [tles]);

  useEffect(() => {
    if (tles.length === 0) return;
    positionsRef.current = new Float32Array(tles.length * 3);

    const workerSupported = typeof Worker !== 'undefined';

    if (workerSupported) {
      const worker = new Worker(new URL('./propagation.worker.ts', import.meta.url));
      workerRef.current = worker;

      worker.onmessage = (e) => {
        if (e.data.type === 'READY') {
          onPositionsReady(e.data.count);
        }
        if (e.data.type === 'POSITIONS') {
          positionsRef.current = e.data.positions;
          idsRef.current = e.data.ids;
          lastTickRef.current = Date.now();
          if (pointsRef.current) {
            const attr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
            attr.array = e.data.positions;
            (attr as unknown as { count: number }).count = e.data.positions.length / 3;
            attr.needsUpdate = true;
          }
        }
      };

      worker.postMessage({ type: 'INIT', satellites: tles });

      return () => {
        worker.postMessage({ type: 'STOP' });
        worker.terminate();
      };
    } else {
      // Fallback: main-thread propagation via dynamic import
      let intervalId: ReturnType<typeof setInterval> | null = null;
      let cancelled = false;

      import('./satelliteUtils').then(({ propagateAll, initSatelliteRecords: initRecs }) => {
        if (cancelled) return;
        const recs = initRecs(tles);
        onPositionsReady(recs.length);

        const runTick = () => {
          if (cancelled) return;
          const pos = propagateAll(recs, new Date());
          positionsRef.current = pos;
          idsRef.current = new Int32Array(recs.map(r => r.id));
          if (pointsRef.current) {
            const attr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
            attr.array = pos;
            (attr as unknown as { count: number }).count = pos.length / 3;
            attr.needsUpdate = true;
          }
          lastTickRef.current = Date.now();
        };

        runTick();
        intervalId = setInterval(runTick, 10_000);
      });

      return () => {
        cancelled = true;
        if (intervalId !== null) clearInterval(intervalId);
      };
    }
  }, [tles]);

  useFrame(() => {
    onTick(Math.round((Date.now() - lastTickRef.current) / 1000));
  });

  useEffect(() => {
    if (!colorAttrRef.current) return;
    const n = tles.length;
    const colors = colorAttrRef.current.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const cat = tles[i].category;
      const hex = CATEGORY_COLORS[cat] ?? '#6b7280';
      const c = new THREE.Color(hex);
      const dim = filterCategory !== 'all' && cat !== filterCategory;
      colors[i * 3]     = dim ? c.r * 0.2 : c.r;
      colors[i * 3 + 1] = dim ? c.g * 0.2 : c.g;
      colors[i * 3 + 2] = dim ? c.b * 0.2 : c.b;
    }
    colorAttrRef.current.needsUpdate = true;
  }, [filterCategory, tles]);

  const { raycaster: _raycaster } = useThree();

  const handleClick = useCallback((e: THREE.Event) => {
    if (!pointsRef.current || positionsRef.current.length === 0) return;
    // @ts-expect-error R3F event has ray
    const ray = e.ray as THREE.Ray;
    let bestDist = Infinity;
    let bestIdx = -1;
    const pos = positionsRef.current;
    const pt = new THREE.Vector3();
    const closest = new THREE.Vector3();
    for (let i = 0; i < pos.length / 3; i++) {
      pt.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      ray.closestPointToPoint(pt, closest);
      const d = pt.distanceTo(closest);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    if (bestIdx >= 0 && bestDist < 0.05 && idsRef.current[bestIdx] !== undefined) {
      onSelectSat(idsRef.current[bestIdx]);
    }
  }, [onSelectSat]);

  if (count === 0) return null;

  return (
    <points ref={pointsRef} onClick={handleClick}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positionsRef.current, 3] as [Float32Array, number]} />
        <bufferAttribute ref={colorAttrRef} attach="attributes-color" args={[colorsArray, 3] as [Float32Array, number]} />
      </bufferGeometry>
      <pointsMaterial size={0.008} vertexColors sizeAttenuation transparent opacity={0.9} />
    </points>
  );
}

// ── Main export ───────────────────────────────────────────────────────

interface SatelliteGlobeProps {
  tles: TLESatellite[];
  filterCategory: string;
  onSelectSat: (sat: TLESatellite | null, geodetic: ReturnType<typeof satGeodetic>) => void;
  onCountUpdate: (count: number) => void;
  onTickUpdate: (secondsAgo: number) => void;
}

export default function SatelliteGlobe({
  tles, filterCategory, onSelectSat, onCountUpdate, onTickUpdate,
}: SatelliteGlobeProps) {
  const [webglOk] = useState(() => typeof window === 'undefined' || isWebGLAvailable());
  const recordsRef = useRef<SatelliteRecord[]>([]);

  useEffect(() => {
    recordsRef.current = initSatelliteRecords(tles);
  }, [tles]);

  const handleSelect = useCallback((noradId: number) => {
    const sat = tles.find(t => t.id === noradId);
    const rec = recordsRef.current.find(r => r.id === noradId);
    if (!sat || !rec) { onSelectSat(null, null); return; }
    onSelectSat(sat, satGeodetic(rec.satrec, new Date()));
  }, [tles, onSelectSat]);

  if (!webglOk) {
    return (
      <div style={{
        height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', gap: '12px', color: 'var(--text-muted)',
      }}>
        <Globe size={40} style={{ opacity: 0.4 }} />
        <span style={{ fontSize: '14px' }}>WebGL required to display the satellite globe.</span>
        <span style={{ fontSize: '12px', opacity: 0.6 }}>Enable hardware acceleration in your browser settings.</span>
      </div>
    );
  }

  return (
    <Canvas camera={{ position: [0, 0, 3.5], fov: 45 }} style={{ background: '#050510' }}>
      <ambientLight intensity={0.3} />
      <directionalLight position={[5, 3, 5]} intensity={1.2} />
      <Stars radius={100} depth={50} count={2000} factor={4} />
      <OrbitControls enablePan={false} enableZoom={true} enableRotate={true} minDistance={1.2} maxDistance={10} />
      <Earth />
      {tles.length > 0 && (
        <SatPoints
          tles={tles}
          filterCategory={filterCategory}
          onSelectSat={handleSelect}
          onPositionsReady={onCountUpdate}
          onTick={onTickUpdate}
        />
      )}
    </Canvas>
  );
}
