'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Globe, Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useIsMobile } from '../../hooks/useIsMobile';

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

interface GroupInfo {
  count: number;
  avg_z: number;
  avg_distance_mpc: number;
}

interface Cosmology {
  H0: number;
  c_km_s: number;
  max_redshift: number;
  max_distance_mpc: number;
}

interface UniverseData {
  galaxies: Galaxy[];
  total: number;
  groups: Record<string, GroupInfo>;
  cosmology: Cosmology;
}

// ── 3D Scene (loaded dynamically) ────────────────────────────────────

const UniverseTwinScene = dynamic(() => import('./UniverseTwinScene'), { ssr: false });

// ── Page Component ───────────────────────────────────────────────────

export default function UniverseTwinPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<UniverseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedGalaxy, setSelectedGalaxy] = useState<Galaxy | null>(null);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile);
  const [zoomMpc, setZoomMpc] = useState(0);

  useEffect(() => {
    fetch('/api/universe-twin')
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(d => {
        if (d.error) setError(d.error);
        else setData(d);
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setSidebarOpen(!isMobile);
  }, [isMobile]);

  const groupEntries = useMemo(() => {
    if (!data?.groups) return [];
    return Object.entries(data.groups).sort((a, b) => b[1].count - a[1].count);
  }, [data]);

  const handleGalaxySelect = useCallback((galaxy: Galaxy | null) => {
    setSelectedGalaxy(galaxy);
  }, []);

  const handleZoomChange = useCallback((mpc: number) => {
    setZoomMpc(mpc);
  }, []);

  // ── Loading / Error states ──────────────────────────────────────────

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--color-bg, #0a0a0f)', paddingTop: '100px',
      }}>
        <div style={{ textAlign: 'center', color: 'var(--color-text-secondary, #a0a0b0)' }}>
          <Loader2 size={40} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
          <p style={{ fontSize: '16px' }}>Loading universe data...</p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--color-bg, #0a0a0f)', paddingTop: '100px',
      }}>
        <div style={{
          textAlign: 'center', color: '#ff6b6b', maxWidth: '400px', padding: '24px',
          background: 'rgba(255,107,107,0.1)', borderRadius: '12px', border: '1px solid rgba(255,107,107,0.2)',
        }}>
          <p style={{ fontSize: '16px', fontWeight: 600 }}>Failed to load universe data</p>
          <p style={{ fontSize: '14px', marginTop: '8px', opacity: 0.8 }}>{error}</p>
        </div>
      </div>
    );
  }

  // ── Main Layout ─────────────────────────────────────────────────────

  return (
    <div style={{
      minHeight: '100vh', paddingTop: '100px', background: 'var(--color-bg, #0a0a0f)',
      display: 'flex', position: 'relative', overflow: 'hidden',
    }}>
      {/* Mobile sidebar toggle */}
      {isMobile && (
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          style={{
            position: 'absolute', top: '80px', left: sidebarOpen ? '290px' : '8px',
            zIndex: 20, background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)',
            borderRadius: '8px', padding: '8px', color: '#f59e0b', cursor: 'pointer',
            transition: 'left 0.3s ease',
          }}
        >
          {sidebarOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
        </button>
      )}

      {/* ── Left Sidebar ──────────────────────────────────────────────── */}
      <div style={{
        width: '300px', minWidth: '300px', height: 'calc(100vh - 72px)',
        background: 'var(--color-surface, #111118)', borderRight: '1px solid var(--color-border, #222233)',
        overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0',
        position: isMobile ? 'absolute' : 'relative', zIndex: 15,
        left: isMobile && !sidebarOpen ? '-310px' : '0',
        transition: 'left 0.3s ease',
      }}>
        {/* Header */}
        <div style={{ padding: '20px', borderBottom: '1px solid var(--color-border, #222233)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <Globe size={22} color="#f59e0b" />
            <h1 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--color-text, #e0e0f0)', margin: 0 }}>
              Universe Digital Twin
            </h1>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--color-text-secondary, #a0a0b0)', margin: 0, lineHeight: 1.4 }}>
            Real galaxy positions from astronomical surveys
          </p>
        </div>

        {/* Stats */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border, #222233)',
          display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px',
        }}>
          {[
            { label: 'Galaxies', value: data.total.toLocaleString() },
            { label: 'Max Dist', value: `${Math.round(data.cosmology.max_distance_mpc)} Mpc` },
            { label: 'Groups', value: Object.keys(data.groups).length },
          ].map(s => (
            <div key={s.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#f59e0b' }}>{s.value}</div>
              <div style={{ fontSize: '11px', color: 'var(--color-text-secondary, #a0a0b0)', marginTop: '2px' }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* Group Filter */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border, #222233)', flex: 1, overflowY: 'auto' }}>
          <h3 style={{
            fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary, #a0a0b0)',
            textTransform: 'uppercase', letterSpacing: '0.5px', margin: '0 0 10px 0',
          }}>
            Galaxy Groups
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <button
              onClick={() => setActiveGroup(null)}
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '8px 12px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                background: activeGroup === null ? 'rgba(245,158,11,0.15)' : 'transparent',
                color: activeGroup === null ? '#f59e0b' : 'var(--color-text-secondary, #a0a0b0)',
                fontSize: '13px', textAlign: 'left', transition: 'background 0.15s',
              }}
            >
              <span>All Groups</span>
              <span style={{
                fontSize: '11px', background: 'rgba(245,158,11,0.1)', padding: '2px 8px',
                borderRadius: '10px', color: '#f59e0b',
              }}>
                {data.total}
              </span>
            </button>
            {groupEntries.map(([name, info]) => (
              <button
                key={name}
                onClick={() => setActiveGroup(activeGroup === name ? null : name)}
                style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 12px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                  background: activeGroup === name ? 'rgba(245,158,11,0.15)' : 'transparent',
                  color: activeGroup === name ? '#f59e0b' : 'var(--color-text-secondary, #a0a0b0)',
                  fontSize: '13px', textAlign: 'left', transition: 'background 0.15s',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                  {name}
                </span>
                <span style={{
                  fontSize: '11px', background: activeGroup === name ? 'rgba(245,158,11,0.2)' : 'rgba(255,255,255,0.05)',
                  padding: '2px 8px', borderRadius: '10px', marginLeft: '8px', flexShrink: 0,
                }}>
                  {info.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Selected Galaxy Info */}
        {selectedGalaxy && (
          <div style={{
            padding: '16px 20px', borderTop: '1px solid var(--color-border, #222233)',
            background: 'rgba(245,158,11,0.03)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text, #e0e0f0)', margin: 0 }}>
                {selectedGalaxy.name}
              </h3>
              <button
                onClick={() => setSelectedGalaxy(null)}
                style={{
                  background: 'none', border: 'none', color: 'var(--color-text-secondary, #a0a0b0)',
                  cursor: 'pointer', fontSize: '18px', padding: '0 4px', lineHeight: 1,
                }}
              >
                x
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {[
                { label: 'Type', value: selectedGalaxy.type },
                { label: 'Redshift', value: selectedGalaxy.redshift.toFixed(4) },
                { label: 'Distance', value: `${selectedGalaxy.distance_mpc.toFixed(1)} Mpc` },
                { label: 'Group', value: selectedGalaxy.group },
                { label: 'Magnitude', value: selectedGalaxy.magnitude.toFixed(1) },
                { label: 'RA / Dec', value: `${selectedGalaxy.ra.toFixed(2)}° / ${selectedGalaxy.dec.toFixed(2)}°` },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span style={{ color: 'var(--color-text-secondary, #a0a0b0)' }}>{row.label}</span>
                  <span style={{ color: 'var(--color-text, #e0e0f0)', fontWeight: 500, fontFamily: 'monospace', fontSize: '12px' }}>
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── 3D Canvas Area ────────────────────────────────────────────── */}
      <div style={{ flex: 1, position: 'relative', height: 'calc(100vh - 72px)' }}>
        <UniverseTwinScene
          galaxies={data.galaxies}
          activeGroup={activeGroup}
          onSelectGalaxy={handleGalaxySelect}
          onZoomChange={handleZoomChange}
        />

        {/* Scale indicator */}
        <div style={{
          position: 'absolute', bottom: '20px', left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(0,0,0,0.6)', padding: '6px 16px', borderRadius: '12px',
          border: '1px solid rgba(245,158,11,0.2)', color: 'rgba(255,255,255,0.7)',
          fontSize: '12px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px',
          backdropFilter: 'blur(8px)',
        }}>
          <div style={{ width: '40px', height: '2px', background: '#f59e0b', borderRadius: '1px' }} />
          <span>{zoomMpc < 1 ? `${(zoomMpc * 1000).toFixed(0)} kpc` : `${zoomMpc.toFixed(1)} Mpc`}</span>
        </div>

        {/* Cosmology info */}
        <div style={{
          position: 'absolute', top: '12px', right: '12px',
          background: 'rgba(0,0,0,0.5)', padding: '8px 14px', borderRadius: '8px',
          border: '1px solid rgba(245,158,11,0.15)', color: 'rgba(255,255,255,0.5)',
          fontSize: '11px', backdropFilter: 'blur(8px)',
        }}>
          H₀ = {data.cosmology.H0} km/s/Mpc
        </div>
      </div>
    </div>
  );
}
