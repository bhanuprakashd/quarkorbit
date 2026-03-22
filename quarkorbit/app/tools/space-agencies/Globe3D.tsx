'use client';

import { useRef, useState, useMemo, useCallback, useEffect, Suspense, Component, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, useLoader } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';

// ── Error Boundary ──────────────────────────────────────────────────

interface ErrorBoundaryState { hasError: boolean }

class Globe3DErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: Error) { console.warn('[Globe3D] render error:', error.message); }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
}

// ── Location Data ────────────────────────────────────────────────────

interface LocationPoint {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  type: 'agency' | 'facility' | 'launchpad';
  color: string;
  emoji: string;
}

const LOCATIONS: LocationPoint[] = [
  // ── Space Agencies (HQ) ──
  { id: 'nasa', name: 'NASA HQ', country: 'United States', lat: 38.883, lng: -77.016, type: 'agency', color: '#e63946', emoji: '🚀' },
  { id: 'esa', name: 'ESA HQ', country: 'France', lat: 48.847, lng: 2.302, type: 'agency', color: '#457b9d', emoji: '🌍' },
  { id: 'isro', name: 'ISRO HQ', country: 'India', lat: 12.972, lng: 77.580, type: 'agency', color: '#f4a261', emoji: '🇮🇳' },
  { id: 'cnsa', name: 'CNSA HQ', country: 'China', lat: 39.917, lng: 116.397, type: 'agency', color: '#e76f51', emoji: '🇨🇳' },
  { id: 'jaxa', name: 'JAXA HQ', country: 'Japan', lat: 35.681, lng: 139.767, type: 'agency', color: '#2a9d8f', emoji: '🇯🇵' },
  { id: 'cnes', name: 'CNES HQ', country: 'France', lat: 43.428, lng: 1.498, type: 'agency', color: '#264653', emoji: '🇫🇷' },
  { id: 'roscosmos', name: 'Roscosmos HQ', country: 'Russia', lat: 55.764, lng: 37.556, type: 'agency', color: '#a8dadc', emoji: '🇷🇺' },

  // ── Major Launchpads ──
  { id: 'ksc', name: 'Kennedy Space Center', country: 'United States', lat: 28.573, lng: -80.649, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'baikonur', name: 'Baikonur Cosmodrome', country: 'Kazakhstan', lat: 45.965, lng: 63.305, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'vandenberg', name: 'Vandenberg SFB', country: 'United States', lat: 34.742, lng: -120.572, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'kourou', name: 'Guiana Space Centre', country: 'French Guiana', lat: 5.236, lng: -52.768, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'sriharikota', name: 'Satish Dhawan Space Centre', country: 'India', lat: 13.733, lng: 80.235, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'tanegashima', name: 'Tanegashima Space Center', country: 'Japan', lat: 30.400, lng: 131.000, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'wenchang', name: 'Wenchang Launch Site', country: 'China', lat: 19.614, lng: 110.951, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'jiuquan', name: 'Jiuquan Satellite Launch', country: 'China', lat: 40.958, lng: 100.291, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'vostochny', name: 'Vostochny Cosmodrome', country: 'Russia', lat: 51.884, lng: 128.334, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },
  { id: 'starbase', name: 'SpaceX Starbase', country: 'United States', lat: 25.997, lng: -97.157, type: 'launchpad', color: '#ff6b6b', emoji: '🛰️' },

  // ── Observatories & Research Facilities ──
  { id: 'cern', name: 'CERN', country: 'Switzerland', lat: 46.234, lng: 6.056, type: 'facility', color: '#1a5276', emoji: '⚙️' },
  { id: 'ligo_h', name: 'LIGO Hanford', country: 'United States', lat: 46.455, lng: -119.408, type: 'facility', color: '#6c3483', emoji: '🌊' },
  { id: 'ligo_l', name: 'LIGO Livingston', country: 'United States', lat: 30.563, lng: -90.774, type: 'facility', color: '#6c3483', emoji: '🌊' },
  { id: 'eso_paranal', name: 'ESO Paranal (VLT)', country: 'Chile', lat: -24.627, lng: -70.405, type: 'facility', color: '#1b4f72', emoji: '🔭' },
  { id: 'eso_lasilla', name: 'ESO La Silla', country: 'Chile', lat: -29.257, lng: -70.730, type: 'facility', color: '#1b4f72', emoji: '🔭' },
  { id: 'stsci', name: 'STScI (Hubble/Webb)', country: 'United States', lat: 39.329, lng: -76.623, type: 'facility', color: '#2e4057', emoji: '💫' },
  { id: 'nrao_vla', name: 'NRAO VLA', country: 'United States', lat: 34.079, lng: -107.618, type: 'facility', color: '#0d6efd', emoji: '📡' },
  { id: 'ska_sa', name: 'SKA South Africa', country: 'South Africa', lat: -30.721, lng: 21.411, type: 'facility', color: '#198754', emoji: '📡' },
  { id: 'ska_au', name: 'SKA Australia', country: 'Australia', lat: -26.697, lng: 116.637, type: 'facility', color: '#198754', emoji: '📡' },
  { id: 'keck', name: 'Keck Observatory', country: 'United States', lat: 19.826, lng: -155.474, type: 'facility', color: '#b7950b', emoji: '🔭' },
  { id: 'rubin', name: 'Vera C. Rubin Observatory', country: 'Chile', lat: -30.244, lng: -70.749, type: 'facility', color: '#5b2c6f', emoji: '🌌' },
  { id: 'arecibo', name: 'Arecibo (Legacy)', country: 'Puerto Rico', lat: 18.344, lng: -66.753, type: 'facility', color: '#666', emoji: '📡' },
  { id: 'icecube', name: 'IceCube Neutrino Observatory', country: 'Antarctica', lat: -89.99, lng: -63.453, type: 'facility', color: '#00b4d8', emoji: '🧊' },
];

// ── Helpers ───────────────────────────────────────────────────────────

function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

// ── Realistic Earth Sphere ──────────────────────────────────────────

function EarthSphere() {
  const meshRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);

  // Load NASA Blue Marble texture
  const earthTexture = useLoader(THREE.TextureLoader, 'https://unpkg.com/three-globe@2.41.12/example/img/earth-blue-marble.jpg');
  const bumpTexture = useLoader(THREE.TextureLoader, 'https://unpkg.com/three-globe@2.41.12/example/img/earth-topology.png');

  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.04;
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.06;
    }
  });

  return (
    <group ref={meshRef}>
      {/* Earth surface */}
      <mesh>
        <sphereGeometry args={[2, 64, 64]} />
        <meshPhongMaterial
          map={earthTexture}
          bumpMap={bumpTexture}
          bumpScale={0.03}
          specular={new THREE.Color('#333333')}
          shininess={15}
        />
      </mesh>

      {/* Cloud layer */}
      <mesh ref={cloudsRef}>
        <sphereGeometry args={[2.015, 48, 48]} />
        <meshPhongMaterial
          color="#ffffff"
          transparent
          opacity={0.08}
          depthWrite={false}
        />
      </mesh>

      {/* Atmosphere glow (inner) */}
      <mesh>
        <sphereGeometry args={[2.06, 64, 64]} />
        <meshBasicMaterial
          color="#4a90d9"
          transparent
          opacity={0.07}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Atmosphere glow (outer) */}
      <mesh>
        <sphereGeometry args={[2.15, 64, 64]} />
        <meshBasicMaterial
          color="#00b4ff"
          transparent
          opacity={0.03}
          side={THREE.BackSide}
        />
      </mesh>
    </group>
  );
}

// ── Glow Dot ─────────────────────────────────────────────────────────

function GlowDot({ location, onHover, onUnhover, isHovered }: {
  location: LocationPoint;
  onHover: (loc: LocationPoint) => void;
  onUnhover: () => void;
  isHovered: boolean;
}) {
  const pos = useMemo(() => latLngToVector3(location.lat, location.lng, 2.03), [location.lat, location.lng]);
  const meshRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const pillarRef = useRef<THREE.Mesh>(null);

  const baseSize = location.type === 'agency' ? 0.05 : location.type === 'launchpad' ? 0.04 : 0.045;
  const dotColor = location.type === 'agency' ? '#00d4ff' : location.type === 'launchpad' ? '#ff6b6b' : '#a855f7';

  // Pillar direction (outward from center)
  const normal = useMemo(() => pos.clone().normalize(), [pos]);
  const pillarEnd = useMemo(() => pos.clone().add(normal.clone().multiplyScalar(isHovered ? 0.25 : 0.08)), [pos, normal, isHovered]);

  useFrame((state) => {
    if (meshRef.current) {
      const scale = isHovered ? 2.5 : 1 + Math.sin(state.clock.elapsedTime * 2 + pos.x * 10) * 0.2;
      meshRef.current.scale.setScalar(scale);
    }
    if (ringRef.current) {
      const pulse = Math.sin(state.clock.elapsedTime * 3 + pos.x * 5) * 0.5 + 0.5;
      ringRef.current.scale.setScalar(isHovered ? 3.5 : 1.5 + pulse * 0.5);
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity = isHovered ? 0.6 : 0.2 + pulse * 0.1;
    }
  });

  // Orient ring to face outward
  const lookAtMatrix = useMemo(() => {
    const m = new THREE.Matrix4();
    m.lookAt(new THREE.Vector3(0, 0, 0), pos, new THREE.Vector3(0, 1, 0));
    return new THREE.Euler().setFromRotationMatrix(m);
  }, [pos]);

  return (
    <group>
      {/* Pillar beam from surface */}
      {isHovered && (
        <mesh position={pos.clone().add(normal.clone().multiplyScalar(0.12))}>
          <cylinderGeometry args={[0.003, 0.003, 0.25, 4]} />
          <meshBasicMaterial color={dotColor} transparent opacity={0.5} />
        </mesh>
      )}

      {/* Core dot */}
      <mesh
        ref={meshRef}
        position={pos}
        onPointerOver={(e) => { e.stopPropagation(); onHover(location); }}
        onPointerOut={(e) => { e.stopPropagation(); onUnhover(); }}
      >
        <sphereGeometry args={[baseSize, 12, 12]} />
        <meshBasicMaterial color={dotColor} />
      </mesh>

      {/* Glow ring */}
      <mesh ref={ringRef} position={pos} rotation={lookAtMatrix}>
        <ringGeometry args={[baseSize * 1.2, baseSize * 2.5, 24]} />
        <meshBasicMaterial color={dotColor} transparent opacity={0.25} side={THREE.DoubleSide} />
      </mesh>

      {/* Tooltip */}
      {isHovered && (
        <Html position={pillarEnd} distanceFactor={8} style={{ pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(10, 15, 30, 0.95)',
            border: `1px solid ${dotColor}`,
            borderRadius: '10px',
            padding: '10px 14px',
            whiteSpace: 'nowrap',
            backdropFilter: 'blur(12px)',
            transform: 'translateY(-24px)',
            boxShadow: `0 0 20px ${dotColor}30`,
          }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fff' }}>
              {location.emoji} {location.name}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '3px' }}>
              {location.country} · {location.type === 'agency' ? 'Agency HQ' : location.type === 'launchpad' ? 'Launch Site' : 'Observatory / Lab'}
            </div>
            <div style={{ fontSize: '9px', color: '#475569', marginTop: '3px' }}>
              {location.lat.toFixed(2)}°, {location.lng.toFixed(2)}°
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

// ── Location Dots Group ──────────────────────────────────────────────

function LocationDots({ filter }: { filter: string }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const { gl } = useThree();

  const handleHover = useCallback((loc: LocationPoint) => {
    setHovered(loc.id);
    gl.domElement.style.cursor = 'pointer';
  }, [gl]);

  const handleUnhover = useCallback(() => {
    setHovered(null);
    gl.domElement.style.cursor = 'grab';
  }, [gl]);

  const filtered = useMemo(() => {
    if (filter === 'all') return LOCATIONS;
    return LOCATIONS.filter(l => l.type === filter);
  }, [filter]);

  return (
    <>
      {filtered.map(loc => (
        <GlowDot
          key={loc.id}
          location={loc}
          onHover={handleHover}
          onUnhover={handleUnhover}
          isHovered={hovered === loc.id}
        />
      ))}
    </>
  );
}

// ── Main Globe Component ─────────────────────────────────────────────

export default function Globe3D({ isMobile }: { isMobile: boolean }) {
  const [filter, setFilter] = useState<string>('all');

  const filters = [
    { id: 'all', label: 'All', count: LOCATIONS.length },
    { id: 'agency', label: 'Agencies', count: LOCATIONS.filter(l => l.type === 'agency').length },
    { id: 'launchpad', label: 'Launchpads', count: LOCATIONS.filter(l => l.type === 'launchpad').length },
    { id: 'facility', label: 'Observatories', count: LOCATIONS.filter(l => l.type === 'facility').length },
  ];

  return (
    <div style={{
      background: 'var(--bg-card)',
      borderRadius: '16px',
      border: '1px solid var(--border-color)',
      overflow: 'hidden',
      marginBottom: '24px',
    }}>
      {/* Header */}
      <div style={{
        padding: '14px 20px',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '8px',
      }}>
        <div>
          <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>
            Global Space Infrastructure
          </h3>
          <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 0' }}>
            {LOCATIONS.length} locations worldwide · drag to rotate · hover for details
          </p>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          {filters.map(f => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                border: 'none',
                background: filter === f.id
                  ? f.id === 'agency' ? 'rgba(0,212,255,0.15)'
                    : f.id === 'launchpad' ? 'rgba(255,107,107,0.15)'
                    : f.id === 'facility' ? 'rgba(168,85,247,0.15)'
                    : 'rgba(255,255,255,0.08)'
                  : 'transparent',
                color: filter === f.id
                  ? f.id === 'agency' ? '#00d4ff'
                    : f.id === 'launchpad' ? '#ff6b6b'
                    : f.id === 'facility' ? '#a855f7'
                    : 'var(--text-primary)'
                  : 'var(--text-muted)',
                fontSize: '11px',
                cursor: 'pointer',
                fontWeight: filter === f.id ? 600 : 400,
              }}
            >
              {f.label} ({f.count})
            </button>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div style={{
        padding: '8px 20px',
        display: 'flex',
        gap: '16px',
        fontSize: '10px',
        color: 'var(--text-muted)',
        borderBottom: '1px solid var(--border-color)',
      }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#00d4ff', display: 'inline-block' }} />
          Agency HQ
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ff6b6b', display: 'inline-block' }} />
          Launch Site
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#a855f7', display: 'inline-block' }} />
          Observatory
        </span>
      </div>

      {/* 3D Canvas */}
      <div style={{ height: isMobile ? '350px' : '500px', cursor: 'grab' }}>
        <Globe3DErrorBoundary fallback={
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(ellipse at center, #050a18 0%, #010208 100%)', color: '#94a3b8', fontSize: '13px' }}>
            3D Globe could not be loaded.
          </div>
        }>
          <Canvas
            camera={{ position: [0, 0, 5.5], fov: 45 }}
            style={{ background: 'radial-gradient(ellipse at center, #050a18 0%, #010208 100%)' }}
          >
            <ambientLight intensity={0.6} />
            <directionalLight position={[5, 3, 5]} intensity={1.2} color="#ffffff" />
            <directionalLight position={[-3, -2, -4]} intensity={0.3} color="#4a90d9" />
            <pointLight position={[0, 0, 6]} intensity={0.4} color="#ffffff" />

            <Suspense fallback={null}>
              <EarthSphere />
            </Suspense>
            <LocationDots filter={filter} />

            <OrbitControls
              enableZoom={true}
              enablePan={false}
              minDistance={3.5}
              maxDistance={8}
              rotateSpeed={0.5}
              autoRotate
              autoRotateSpeed={0.3}
            />
          </Canvas>
        </Globe3DErrorBoundary>
      </div>
    </div>
  );
}
