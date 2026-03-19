'use client';

import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Line, Html, Stars } from '@react-three/drei';
import * as THREE from 'three';

interface DebrisObject {
  id: string;
  name: string;
  diameter_m: number;
  velocity_km_s: number;
  distance_au: number;
  miss_distance_km: number;
  impact_probability: number;
  risk_score: number;
  close_approach_date: string;
  orbit_class: string;
  h_mag: number;
  trajectory: [number, number, number][];
}

const PLANET_SMA_AU: Record<string, number> = {
  mercury: 0.387, venus: 0.723, earth: 1.0, mars: 1.524,
  jupiter: 5.203, saturn: 9.537, uranus: 19.19, neptune: 30.07,
};

const PLANET_COLORS: Record<string, string> = {
  mercury: '#a5a5a5', venus: '#e6c87a', earth: '#4a90d9',
  mars: '#c1440e', jupiter: '#c88b3a', saturn: '#e8d5a3',
  uranus: '#7de8e8', neptune: '#4169e1',
};

function ec(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, z, y);
}

function OrbitRing({ radius, color, opacity = 0.3 }: { radius: number; color: string; opacity?: number }) {
  const points = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) {
      const theta = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(radius * Math.cos(theta), 0, radius * Math.sin(theta)));
    }
    return pts;
  }, [radius]);
  
  return <Line points={points} color={color} lineWidth={1} transparent opacity={opacity} />;
}

function DebrisTrajectory({ trajectory, color, isSelected }: { trajectory: [number, number, number][]; color: string; isSelected: boolean }) {
  const points = useMemo(() => {
    return trajectory.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  }, [trajectory]);

  if (points.length < 2) return null;

  return (
    <Line
      points={points}
      color={color}
      lineWidth={isSelected ? 2.5 : 1}
      transparent
      opacity={isSelected ? 1 : 0.4}
    />
  );
}

function DebrisObject3D({ debris, isSelected, onClick }: { debris: DebrisObject; isSelected: boolean; onClick?: () => void }) {
  const trajectory = useMemo(() => {
    return debris.trajectory.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  }, [debris.trajectory]);

  const position = useMemo(() => {
    if (trajectory.length > 0) {
      return trajectory[Math.floor(trajectory.length * 0.5)];
    }
    return new THREE.Vector3(0, 0, 0);
  }, [trajectory]);

  const size = Math.max(0.08, Math.min(0.3, debris.diameter_m / 1000));
  const color = isSelected ? '#ef4444' : '#ff8844';

  return (
    <group>
      <DebrisTrajectory trajectory={debris.trajectory as [number, number, number][]} color={color} isSelected={isSelected} />
      
      <mesh position={position} onClick={onClick}>
        <sphereGeometry args={[size, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isSelected ? 2 : 0.8} />
      </mesh>
      
      {isSelected && (
        <Html position={[position.x, position.y + size * 3, position.z]} center>
          <div style={{
            background: 'rgba(0,0,0,0.85)', padding: '8px 12px', borderRadius: '8px',
            border: '1px solid #ef4444', whiteSpace: 'nowrap', fontSize: '11px',
          }}>
            <div style={{ fontWeight: 700, color: '#ef4444' }}>{debris.name}</div>
            <div style={{ color: '#aaa', marginTop: '4px' }}>
              ⌀ {debris.diameter_m}m • {debris.velocity_km_s} km/s
            </div>
            <div style={{ color: '#aaa' }}>
              Risk: <span style={{ color: debris.risk_score > 50 ? '#ef4444' : debris.risk_score > 30 ? '#f59e0b' : '#22c55e' }}>
                {debris.risk_score}
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function Sun() {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.15, 24, 24]} />
        <meshStandardMaterial color="#FFD700" emissive="#FFAA00" emissiveIntensity={3} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={2} color="#FFF5E0" />
    </group>
  );
}

function Earth() {
  const position = useMemo(() => ec(1, 0, 0), []);
  return (
    <group>
      <mesh position={position}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshStandardMaterial color="#4a90d9" emissive="#4a90d9" emissiveIntensity={0.5} />
      </mesh>
      <Html position={[position.x + 0.1, position.y, position.z]} center>
        <span style={{ color: '#4a90d9', fontSize: '10px', fontWeight: 600 }}>Earth</span>
      </Html>
    </group>
  );
}

function Scene({ debris, allDebris }: { debris: DebrisObject; allDebris: DebrisObject[] }) {
  const otherDebris = allDebris.filter(d => d.id !== debris.id);

  return (
    <>
      <Sun />
      <Earth />
      <Stars radius={200} depth={50} count={3000} factor={4} saturation={0} />
      
      {/* Earth orbit */}
      <OrbitRing radius={1} color="#4a90d9" opacity={0.4} />
      
      {/* Other planets */}
      <OrbitRing radius={1.52} color="#c1440e" opacity={0.15} />
      <OrbitRing radius={5.2} color="#c88b3a" opacity={0.15} />
      <OrbitRing radius={9.5} color="#e8d5a3" opacity={0.1} />
      
      {/* Selected debris trajectory */}
      <DebrisObject3D debris={debris} isSelected={true} />
      
      {/* Other high-risk debris */}
      {otherDebris.slice(0, 5).map(d => (
        <DebrisObject3D key={d.id} debris={d} isSelected={false} />
      ))}
      
      <OrbitControls enablePan={true} enableZoom={true} enableRotate={true} minDistance={1} maxDistance={50} />
    </>
  );
}

export default function DebrisViewer({ debris, allDebris }: { debris: DebrisObject; allDebris: DebrisObject[] }) {
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {/* Mode badge */}
      <div style={{
        position: 'absolute', top: '12px', right: '12px', zIndex: 10,
        padding: '6px 12px', borderRadius: '20px',
        background: 'rgba(0,0,0,0.7)', border: '1px solid #333',
        fontSize: '11px', color: '#ef4444', fontWeight: 600,
      }}>
        ☄️ Debris Tracking
      </div>

      {/* Info panel */}
      <div style={{
        position: 'absolute', bottom: '20px', left: '20px', zIndex: 10,
        background: 'rgba(0,0,0,0.85)', padding: '16px', borderRadius: '12px',
        border: '1px solid #333', maxWidth: '280px',
      }}>
        <div style={{ fontSize: '14px', fontWeight: 700, color: '#ef4444', marginBottom: '8px' }}>
          {debris.name}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
          <div><span style={{ color: '#666' }}>Diameter:</span> {debris.diameter_m}m</div>
          <div><span style={{ color: '#666' }}>Velocity:</span> {debris.velocity_km_s} km/s</div>
          <div><span style={{ color: '#666' }}>Approach:</span> {debris.close_approach_date}</div>
          <div><span style={{ color: '#666' }}>Class:</span> {debris.orbit_class}</div>
          <div><span style={{ color: '#666' }}>Miss Distance:</span> {debris.miss_distance_km.toLocaleString()} km</div>
          <div><span style={{ color: '#666' }}>Impact Prob:</span> {(debris.impact_probability * 100).toFixed(6)}%</div>
        </div>
        <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #333', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '12px', color: '#666' }}>Risk Score:</span>
          <span style={{
            fontSize: '18px', fontWeight: 700, color: debris.risk_score > 50 ? '#ef4444' : debris.risk_score > 30 ? '#f59e0b' : '#22c55e',
          }}>
            {debris.risk_score}
          </span>
        </div>
      </div>

      <Canvas camera={{ position: [3, 4, 5], fov: 50 }} style={{ background: '#020208' }}>
        <ambientLight intensity={0.15} />
        <Scene debris={debris} allDebris={allDebris} />
      </Canvas>
    </div>
  );
}
