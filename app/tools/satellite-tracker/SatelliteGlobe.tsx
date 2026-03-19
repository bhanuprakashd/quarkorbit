// app/tools/satellite-tracker/SatelliteGlobe.tsx
'use client';

import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { Globe } from 'lucide-react';
import {
  TLESatellite, CATEGORY_COLORS, SatelliteRecord,
  initSatelliteRecords, satGeodetic,
  computeOrbitPath, computeGroundTrack, computeFootprintRing,
} from './satelliteUtils';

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
  positionsRef: React.MutableRefObject<Float32Array>;
  idsRef: React.MutableRefObject<Int32Array>;
  simRate: number;
  simTime: number;
}

function SatPoints({ tles, filterCategory, onSelectSat, onPositionsReady, onTick, positionsRef, idsRef, simRate, simTime }: SatPointsProps) {
  const pointsRef = useRef<THREE.Points>(null!);
  const colorAttrRef = useRef<THREE.BufferAttribute>(null!);
  const workerRef = useRef<Worker | null>(null);
  const lastTickRef = useRef<number>(Date.now());
  const simRateRef = useRef(simRate);
  const simTimeRef = useRef(simTime);
  useEffect(() => { simRateRef.current = simRate; }, [simRate]);
  useEffect(() => { simTimeRef.current = simTime; }, [simTime]);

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
          const currentRate = simRateRef.current;
          const initialIntervalMs = currentRate === 0 ? 999_999_999
            : currentRate <= 10 ? 2_000
            : currentRate === 60 ? 500
            : currentRate === 600 ? 200
            : 100;
          worker.postMessage({ type: 'SET_RATE', intervalMs: initialIntervalMs, simTime: simTimeRef.current, simRate: currentRate });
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
    if (!workerRef.current) return;
    const intervalMs = simRate === 0 ? 999_999_999
      : simRate <= 10 ? 2_000
      : simRate === 60 ? 500
      : simRate === 600 ? 200
      : 100;
    workerRef.current.postMessage({ type: 'SET_RATE', intervalMs, simTime: simTimeRef.current, simRate });
  }, [simRate]); // eslint-disable-line react-hooks/exhaustive-deps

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

// ── CameraFollow ─────────────────────────────────────────────────────

function CameraFollow({
  followMode,
  selectedId,
  positionsRef,
  idsRef,
  orbitControlsRef,
}: {
  followMode: boolean;
  selectedId: number | null;
  positionsRef: React.MutableRefObject<Float32Array>;
  idsRef: React.MutableRefObject<Int32Array>;
  orbitControlsRef: React.MutableRefObject<any>;
}) {
  useFrame(() => {
    if (!followMode || selectedId === null || !orbitControlsRef.current) return;
    const ids = idsRef.current;
    const pos = positionsRef.current;
    let idx = -1;
    for (let i = 0; i < ids.length; i++) {
      if (ids[i] === selectedId) { idx = i; break; }
    }
    if (idx < 0) return;
    orbitControlsRef.current.target.lerp(
      new THREE.Vector3(pos[idx * 3], pos[idx * 3 + 1], pos[idx * 3 + 2]),
      0.05,
    );
  });
  return null;
}

// ── OrbitOverlay ──────────────────────────────────────────────────────

interface OrbitOverlayProps {
  selectedRecord: SatelliteRecord | null;
}

function OrbitOverlay({ selectedRecord }: OrbitOverlayProps) {
  const footprintFillRef = useRef<THREE.Mesh>(null!);
  const footprintOutlineRef = useRef<THREE.Line>(null!) as any;

  useEffect(() => {
    if (footprintFillRef.current) footprintFillRef.current.renderOrder = 2;
    if (footprintOutlineRef.current) footprintOutlineRef.current.renderOrder = 3;
  }, []);

  const overlays = useMemo(() => {
    if (!selectedRecord) return null;

    const now = new Date();
    const orbitPositions = computeOrbitPath(selectedRecord.satrec, now, 100, 30);
    const trackPositions = computeGroundTrack(selectedRecord.satrec, now, 100, 30);

    const geo = satGeodetic(selectedRecord.satrec, now);
    const footPositions = geo ? computeFootprintRing(geo, 64) : new Float32Array(0);

    // Fading colors: bright at current position, dim at end of orbit
    const n = orbitPositions.length / 3;
    const orbitColors = new Float32Array(n * 3);
    const hex = CATEGORY_COLORS[selectedRecord.category] ?? '#6b7280';
    const c = new THREE.Color(hex);
    for (let i = 0; i < n; i++) {
      const fade = 0.2 + (1 - i / Math.max(n - 1, 1)) * 0.8;
      orbitColors[i * 3]     = c.r * fade;
      orbitColors[i * 3 + 1] = c.g * fade;
      orbitColors[i * 3 + 2] = c.b * fade;
    }

    // Close footprint ring + compute filled disc triangles
    let closedFoot = footPositions;
    let fillTriangles = new Float32Array(0);
    if (footPositions.length > 0 && geo) {
      closedFoot = new Float32Array(footPositions.length + 3);
      closedFoot.set(footPositions);
      closedFoot[footPositions.length]     = footPositions[0];
      closedFoot[footPositions.length + 1] = footPositions[1];
      closedFoot[footPositions.length + 2] = footPositions[2];

      const latRad = (geo.lat * Math.PI) / 180;
      const lonRad = (geo.lon * Math.PI) / 180;
      const cx = Math.cos(latRad) * Math.cos(lonRad);
      const cy = Math.sin(latRad);
      const cz = -(Math.cos(latRad) * Math.sin(lonRad));
      const segments = Math.floor(footPositions.length / 3);
      fillTriangles = new Float32Array(segments * 9);
      for (let i = 0; i < segments; i++) {
        const j = (i + 1) % segments;
        const base = i * 9;
        fillTriangles[base]     = cx; fillTriangles[base + 1] = cy; fillTriangles[base + 2] = cz;
        fillTriangles[base + 3] = footPositions[i * 3];
        fillTriangles[base + 4] = footPositions[i * 3 + 1];
        fillTriangles[base + 5] = footPositions[i * 3 + 2];
        fillTriangles[base + 6] = footPositions[j * 3];
        fillTriangles[base + 7] = footPositions[j * 3 + 1];
        fillTriangles[base + 8] = footPositions[j * 3 + 2];
      }
    }

    return { orbitPositions, orbitColors, trackPositions, closedFoot, fillTriangles, hex };
  }, [selectedRecord]);

  if (!overlays || !selectedRecord) return null;

  const { orbitPositions, orbitColors, trackPositions, closedFoot, fillTriangles, hex } = overlays;

  return (
    <>
      {/* Orbit ribbon at altitude */}
      <line>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[orbitPositions, 3]} />
          <bufferAttribute attach="attributes-color"    args={[orbitColors, 3]} />
        </bufferGeometry>
        <lineBasicMaterial vertexColors linewidth={1} />
      </line>

      {/* Ground track on Earth surface */}
      {trackPositions.length > 0 && (
        <line>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[trackPositions, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#ffffff" transparent opacity={0.4} linewidth={1} />
        </line>
      )}

      {/* Coverage footprint ring (outline) */}
      {closedFoot.length > 0 && (
        <line ref={footprintOutlineRef as any}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[closedFoot, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color={hex} transparent opacity={0.6} linewidth={1} />
        </line>
      )}

      {/* Coverage footprint fill (15% opacity disc) */}
      {fillTriangles.length > 0 && (
        <mesh ref={footprintFillRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[fillTriangles, 3]} />
          </bufferGeometry>
          <meshBasicMaterial color={hex} transparent opacity={0.15} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}

// ── Main export ───────────────────────────────────────────────────────

interface SatelliteGlobeProps {
  tles: TLESatellite[];
  filterCategory: string;
  onSelectSat: (sat: TLESatellite | null, geodetic: ReturnType<typeof satGeodetic>) => void;
  onCountUpdate: (count: number) => void;
  onTickUpdate: (secondsAgo: number) => void;
  selectedRecord: SatelliteRecord | null;
  selectedId: number | null;
  followMode: boolean;
  simRate: number;
  simTime: number;
}

export default function SatelliteGlobe({
  tles, filterCategory, onSelectSat, onCountUpdate, onTickUpdate, selectedRecord, selectedId, followMode,
  simRate, simTime,
}: SatelliteGlobeProps) {
  const [webglOk] = useState(() => typeof window === 'undefined' || isWebGLAvailable());
  const recordsRef = useRef<SatelliteRecord[]>([]);
  const positionsRef = useRef<Float32Array>(new Float32Array(0));
  const idsRef = useRef<Int32Array>(new Int32Array(0));
  const orbitControlsRef = useRef<any>(null);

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
      <OrbitControls ref={orbitControlsRef} enablePan={false} enableZoom={true} enableRotate={true} minDistance={1.2} maxDistance={10} />
      <Earth />
      {tles.length > 0 && (
        <SatPoints
          tles={tles}
          filterCategory={filterCategory}
          onSelectSat={handleSelect}
          onPositionsReady={onCountUpdate}
          onTick={onTickUpdate}
          positionsRef={positionsRef}
          idsRef={idsRef}
          simRate={simRate}
          simTime={simTime}
        />
      )}
      <OrbitOverlay selectedRecord={selectedRecord} />
      <CameraFollow
        followMode={followMode}
        selectedId={selectedId}
        positionsRef={positionsRef}
        idsRef={idsRef}
        orbitControlsRef={orbitControlsRef}
      />
    </Canvas>
  );
}
