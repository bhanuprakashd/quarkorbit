'use client';

import { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import dynamic from 'next/dynamic';
import {
  Loader2, Rocket, ChevronRight, Search, X, Flame, Weight, Ruler,
  Layers, Gauge, Calendar, Globe, Zap, ArrowUpDown, Eye, EyeOff, Maximize2,
} from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import type { RocketSpec } from './RocketModel';

/* ── Dynamic import for 3D viewer (no SSR) ────────────────────────── */

const RocketViewer = dynamic(() => import('./RocketModel'), {
  ssr: false,
  loading: () => (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
    </div>
  ),
});

/* ── Types ────────────────────────────────────────────────────────── */

interface Agency {
  id: string;
  name: string;
  country: string;
  rockets: RocketSpec[];
}

interface RocketData {
  meta: { description: string; version: string; lastUpdated: string };
  agencies: Agency[];
}

/* ── Constants ────────────────────────────────────────────────────── */

const ACCENT = '#3b82f6';

const STATUS_COLORS: Record<string, string> = {
  active: '#22c55e',
  retired: '#6b7280',
  development: '#f59e0b',
  testing: '#8b5cf6',
};

const AGENCY_COLORS: Record<string, string> = {
  isro: '#ff6f00',
  nasa: '#0b3d91',
  spacex: '#1a1a2e',
  ula: '#0e4d92',
  blue_origin: '#0055a4',
  rocket_lab: '#1a1a1a',
  relativity: '#6366f1',
  firefly: '#ef4444',
  esa: '#003da5',
  roscosmos: '#d32f2f',
  cnsa: '#de2910',
  jaxa: '#1a237e',
  kari: '#003478',
  iai: '#0038b8',
};

/* ── Helpers ──────────────────────────────────────────────────────── */

function formatMass(kg: number | null): string {
  if (!kg) return 'N/A';
  if (kg >= 1_000_000) return `${(kg / 1_000_000).toFixed(1)}M kg`;
  if (kg >= 1000) return `${(kg / 1000).toFixed(0)}t`;
  return `${kg} kg`;
}

function formatThrust(kn: number): string {
  if (kn >= 1000) return `${(kn / 1000).toFixed(1)} MN`;
  return `${kn} kN`;
}

/* ── Main Page ────────────────────────────────────────────────────── */

export default function SpacecraftStudioPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<RocketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRocket, setSelectedRocket] = useState<RocketSpec | null>(null);
  const [selectedAgency, setSelectedAgency] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [exploded, setExploded] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [viewMode, setViewMode] = useState<'rocket' | 'engine'>('rocket');
  const [sortBy, setSortBy] = useState<'name' | 'height' | 'payload' | 'year'>('name');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    fetch('/data/rockets.json')
      .then(r => {
        if (!r.ok) throw new Error(`Failed to load rocket data (${r.status})`);
        return r.json();
      })
      .then((d: RocketData) => {
        setData(d);
        // Auto-select first rocket
        if (d.agencies.length > 0 && d.agencies[0].rockets.length > 0) {
          setSelectedRocket(d.agencies[0].rockets[0]);
        }
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  // Flatten all rockets with agency info
  const allRockets = useMemo(() => {
    if (!data) return [];
    const rockets: { rocket: RocketSpec; agencyId: string; agencyName: string; country: string }[] = [];
    for (const agency of data.agencies) {
      for (const rocket of agency.rockets) {
        rockets.push({ rocket, agencyId: agency.id, agencyName: agency.name, country: agency.country });
      }
    }
    return rockets;
  }, [data]);

  // Filter and sort
  const filteredRockets = useMemo(() => {
    let result = allRockets;

    if (selectedAgency !== 'all') {
      result = result.filter(r => r.agencyId === selectedAgency);
    }

    if (statusFilter !== 'all') {
      result = result.filter(r => r.rocket.status === statusFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(r =>
        r.rocket.name.toLowerCase().includes(q) ||
        r.agencyName.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => {
      switch (sortBy) {
        case 'height': return (b.rocket.totalHeight || 0) - (a.rocket.totalHeight || 0);
        case 'payload': return (b.rocket.payloadLEO || 0) - (a.rocket.payloadLEO || 0);
        case 'year': return (b.rocket.firstFlight || 0) - (a.rocket.firstFlight || 0);
        default: return a.rocket.name.localeCompare(b.rocket.name);
      }
    });

    return result;
  }, [allRockets, selectedAgency, statusFilter, searchQuery, sortBy]);

  const agencies = useMemo(() => data?.agencies || [], [data]);

  const selectedAgencyInfo = useMemo(() => {
    if (!selectedRocket) return null;
    return allRockets.find(r => r.rocket.id === selectedRocket.id);
  }, [selectedRocket, allRockets]);

  // Total thrust calculation
  const totalThrust = useMemo(() => {
    if (!selectedRocket) return 0;
    let thrust = 0;
    // Stage 1 thrust
    const s1 = selectedRocket.stages.find(s => s.stageNumber === 1);
    if (s1) thrust += s1.thrustVacuum * s1.engineCount;
    // Booster thrust
    if (selectedRocket.boosters) {
      thrust += selectedRocket.boosters.thrustVacuum * selectedRocket.boosters.count;
    }
    return thrust;
  }, [selectedRocket]);

  /* ── Loading / Error ─────────────────────────────────────────── */

  if (loading) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#0a0a1a', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: '#888', fontSize: 14 }}>Loading spacecraft data...</p>
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a1a', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ paddingTop: 100, minHeight: '100vh', background: '#0a0a1a', color: '#e0e0e0' }}>
      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      `}</style>

      <div style={{ display: 'flex', height: 'calc(100vh - 72px)', overflow: 'hidden' }}>
        {/* ── Left Panel: Rocket List ──────────────────────────────── */}
        <div style={{
          width: isMobile ? '100%' : 340,
          borderRight: '1px solid #1e1e2e',
          display: selectedRocket && isMobile ? 'none' : 'flex',
          flexDirection: 'column',
          background: '#0f0f1a',
        }}>
          {/* Header */}
          <div style={{ padding: '16px', borderBottom: '1px solid #1e1e2e' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div style={{
                width: 36, height: 36, borderRadius: 10,
                background: `${ACCENT}20`, border: `1px solid ${ACCENT}40`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Rocket size={18} color={ACCENT} />
              </div>
              <div>
                <h1 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#fff' }}>Spacecraft Studio</h1>
                <p style={{ fontSize: 11, color: '#666', margin: 0 }}>{allRockets.length} launch vehicles</p>
              </div>
            </div>

            {/* Search */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: '#1a1a2e', borderRadius: 8, padding: '0 10px',
              border: '1px solid #2a2a3e',
            }}>
              <Search size={14} color="#666" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search rockets..."
                style={{
                  flex: 1, border: 'none', background: 'transparent', outline: 'none',
                  color: '#e0e0e0', fontSize: 12, padding: '8px 0',
                }}
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#666', padding: 2 }}>
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Filters */}
          <div style={{ padding: '8px 16px', borderBottom: '1px solid #1e1e2e', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {/* Agency filter */}
            <select
              value={selectedAgency}
              onChange={e => setSelectedAgency(e.target.value)}
              style={{
                background: '#1a1a2e', color: '#e0e0e0', border: '1px solid #2a2a3e',
                borderRadius: 6, fontSize: 11, padding: '4px 8px', cursor: 'pointer',
              }}
            >
              <option value="all">All Agencies</option>
              {agencies.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>

            {/* Status filter */}
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              style={{
                background: '#1a1a2e', color: '#e0e0e0', border: '1px solid #2a2a3e',
                borderRadius: 6, fontSize: 11, padding: '4px 8px', cursor: 'pointer',
              }}
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="retired">Retired</option>
              <option value="development">In Development</option>
            </select>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as typeof sortBy)}
              style={{
                background: '#1a1a2e', color: '#e0e0e0', border: '1px solid #2a2a3e',
                borderRadius: 6, fontSize: 11, padding: '4px 8px', cursor: 'pointer',
              }}
            >
              <option value="name">Sort: Name</option>
              <option value="height">Sort: Height</option>
              <option value="payload">Sort: Payload</option>
              <option value="year">Sort: Year</option>
            </select>
          </div>

          {/* Rocket List */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {filteredRockets.map(({ rocket, agencyId, agencyName }) => (
              <button
                key={rocket.id}
                onClick={() => setSelectedRocket(rocket)}
                style={{
                  width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer',
                  padding: '12px 16px',
                  background: selectedRocket?.id === rocket.id ? `${ACCENT}15` : 'transparent',
                  borderBottom: '1px solid #1a1a2e',
                  borderLeft: selectedRocket?.id === rocket.id ? `3px solid ${ACCENT}` : '3px solid transparent',
                  display: 'flex', alignItems: 'center', gap: 10,
                  transition: 'all 0.15s',
                }}
              >
                <div style={{
                  width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                  background: `${AGENCY_COLORS[agencyId] || '#333'}25`,
                  border: `1px solid ${AGENCY_COLORS[agencyId] || '#333'}40`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Rocket size={14} color={AGENCY_COLORS[agencyId] || '#666'} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {rocket.name}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2 }}>
                    <span style={{ fontSize: 10, color: '#888' }}>{agencyName.split(' ')[0]}</span>
                    <span style={{
                      fontSize: 9, padding: '1px 5px', borderRadius: 4,
                      background: `${STATUS_COLORS[rocket.status] || '#666'}20`,
                      color: STATUS_COLORS[rocket.status] || '#666',
                      fontWeight: 600,
                    }}>
                      {rocket.status}
                    </span>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{rocket.totalHeight}m</div>
                  <div style={{ fontSize: 9, color: '#666' }}>
                    {rocket.payloadLEO ? `${formatMass(rocket.payloadLEO)} LEO` : ''}
                  </div>
                </div>
                <ChevronRight size={14} color="#444" />
              </button>
            ))}

            {filteredRockets.length === 0 && (
              <div style={{ padding: 40, textAlign: 'center', color: '#666' }}>
                <Rocket size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
                <p style={{ fontSize: 13 }}>No rockets found</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Right Panel: 3D Viewer + Details ────────────────────── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {selectedRocket ? (
            <>
              {/* 3D Viewer */}
              <div style={{ flex: 1, position: 'relative', minHeight: 300 }}>
                {/* Back button (mobile) */}
                {isMobile && (
                  <button
                    onClick={() => setSelectedRocket(null)}
                    style={{
                      position: 'absolute', top: 12, left: 12, zIndex: 10,
                      background: '#1a1a2e', border: '1px solid #2a2a3e', borderRadius: 8,
                      color: '#e0e0e0', padding: '6px 12px', fontSize: 12, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                  >
                    ← Back
                  </button>
                )}

                {/* View mode toggle */}
                <div style={{
                  position: 'absolute', top: 12, left: isMobile ? 'auto' : 12, right: isMobile ? 12 : 'auto',
                  zIndex: 10, display: 'flex', gap: 2,
                  background: '#1a1a2e', borderRadius: 10, padding: 3,
                  border: '1px solid #2a2a3e',
                }}>
                  <button
                    onClick={() => setViewMode('rocket')}
                    style={{
                      background: viewMode === 'rocket' ? ACCENT : 'transparent',
                      border: 'none', borderRadius: 7, color: '#fff', padding: '6px 12px',
                      fontSize: 11, fontWeight: 600, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                  >
                    <Rocket size={12} /> Rocket
                  </button>
                  <button
                    onClick={() => setViewMode('engine')}
                    style={{
                      background: viewMode === 'engine' ? '#ef4444' : 'transparent',
                      border: 'none', borderRadius: 7, color: '#fff', padding: '6px 12px',
                      fontSize: 11, fontWeight: 600, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                  >
                    <Flame size={12} /> Engine
                  </button>
                </div>

                {/* Controls overlay */}
                <div style={{
                  position: 'absolute', top: 12, right: 12, zIndex: 10,
                  display: 'flex', gap: 6,
                }}>
                  {viewMode === 'rocket' && (
                    <button
                      onClick={() => setExploded(!exploded)}
                      style={{
                        background: exploded ? ACCENT : '#1a1a2e',
                        border: `1px solid ${exploded ? ACCENT : '#2a2a3e'}`,
                        borderRadius: 8, color: '#fff', padding: '6px 12px',
                        fontSize: 11, fontWeight: 600, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 4,
                      }}
                    >
                      <Layers size={12} /> Explode
                    </button>
                  )}
                  <button
                    onClick={() => setShowLabels(!showLabels)}
                    style={{
                      background: '#1a1a2e', border: '1px solid #2a2a3e',
                      borderRadius: 8, color: '#fff', padding: '6px 10px',
                      fontSize: 11, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                  >
                    {showLabels ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>
                </div>

                {/* Rocket name overlay */}
                <div style={{
                  position: 'absolute', bottom: 16, left: 16, zIndex: 10,
                }}>
                  <h2 style={{ fontSize: 22, fontWeight: 800, color: '#fff', margin: 0, textShadow: '0 2px 8px rgba(0,0,0,0.8)' }}>
                    {selectedRocket.name}
                  </h2>
                  <p style={{ fontSize: 12, color: '#aaa', margin: '2px 0 0' }}>
                    {selectedAgencyInfo?.agencyName} • {selectedAgencyInfo?.country}
                  </p>
                </div>

                <Suspense fallback={
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
                  </div>
                }>
                  <RocketViewer rocket={selectedRocket} exploded={exploded} showLabels={showLabels} viewMode={viewMode} />
                </Suspense>
              </div>

              {/* Specs Panel */}
              <div style={{
                borderTop: '1px solid #1e1e2e',
                background: '#0f0f1a',
                padding: isMobile ? '12px 16px' : '16px 24px',
                overflowY: 'auto',
                maxHeight: isMobile ? '40vh' : '35vh',
              }}>
                {/* Quick stats */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                  gap: 10, marginBottom: 16,
                }}>
                  {[
                    { icon: <Ruler size={14} />, label: 'Height', value: `${selectedRocket.totalHeight} m`, color: '#3b82f6' },
                    { icon: <Weight size={14} />, label: 'Liftoff Mass', value: formatMass(selectedRocket.liftoffMass), color: '#8b5cf6' },
                    { icon: <Flame size={14} />, label: 'Total Thrust', value: formatThrust(totalThrust), color: '#ef4444' },
                    { icon: <Zap size={14} />, label: 'LEO Payload', value: formatMass(selectedRocket.payloadLEO), color: '#22c55e' },
                  ].map(s => (
                    <div key={s.label} style={{
                      background: '#1a1a2e', borderRadius: 10, padding: '10px 12px',
                      border: '1px solid #2a2a3e',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <span style={{ color: s.color }}>{s.icon}</span>
                        <span style={{ fontSize: 10, color: '#666', textTransform: 'uppercase', letterSpacing: 0.5 }}>{s.label}</span>
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 700, color: '#fff' }}>{s.value}</div>
                    </div>
                  ))}
                </div>

                {/* Additional specs */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                  gap: 8, marginBottom: 16,
                }}>
                  <div style={{ fontSize: 11 }}>
                    <span style={{ color: '#666' }}>Diameter: </span>
                    <span style={{ color: '#fff', fontWeight: 600 }}>{selectedRocket.coreDiameter} m</span>
                  </div>
                  <div style={{ fontSize: 11 }}>
                    <span style={{ color: '#666' }}>Stages: </span>
                    <span style={{ color: '#fff', fontWeight: 600 }}>{selectedRocket.numStages}</span>
                  </div>
                  <div style={{ fontSize: 11 }}>
                    <span style={{ color: '#666' }}>First Flight: </span>
                    <span style={{ color: '#fff', fontWeight: 600 }}>{selectedRocket.firstFlight}</span>
                  </div>
                  <div style={{ fontSize: 11 }}>
                    <span style={{ color: '#666' }}>Status: </span>
                    <span style={{ color: STATUS_COLORS[selectedRocket.status] || '#fff', fontWeight: 600, textTransform: 'capitalize' }}>
                      {selectedRocket.status}
                    </span>
                  </div>
                  {selectedRocket.payloadGTO && (
                    <div style={{ fontSize: 11 }}>
                      <span style={{ color: '#666' }}>GTO Payload: </span>
                      <span style={{ color: '#fff', fontWeight: 600 }}>{formatMass(selectedRocket.payloadGTO)}</span>
                    </div>
                  )}
                  {selectedRocket.fairingDiameter && (
                    <div style={{ fontSize: 11 }}>
                      <span style={{ color: '#666' }}>Fairing: </span>
                      <span style={{ color: '#fff', fontWeight: 600 }}>{selectedRocket.fairingDiameter}m x {selectedRocket.fairingLength}m</span>
                    </div>
                  )}
                </div>

                {/* Stage Details */}
                <div style={{ fontSize: 11, fontWeight: 700, color: ACCENT, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                  Stage Details
                </div>
                <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8 }}>
                  {selectedRocket.stages.sort((a, b) => a.stageNumber - b.stageNumber).map(stage => (
                    <div key={stage.stageNumber} style={{
                      minWidth: 180, background: '#1a1a2e', borderRadius: 10,
                      padding: '10px 12px', border: '1px solid #2a2a3e', flexShrink: 0,
                    }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', marginBottom: 6 }}>
                        {stage.name}
                      </div>
                      <div style={{ fontSize: 10, color: '#888', lineHeight: 1.7 }}>
                        <div>Engine: <span style={{ color: '#ccc' }}>{stage.engineName} x{stage.engineCount}</span></div>
                        <div>Thrust: <span style={{ color: '#ccc' }}>{formatThrust(stage.thrustVacuum)}</span></div>
                        <div>Propellant: <span style={{ color: '#ccc' }}>{stage.propellantType}</span></div>
                        <div>Size: <span style={{ color: '#ccc' }}>{stage.length}m x {stage.diameter}m</span></div>
                        {stage.burnTime && <div>Burn: <span style={{ color: '#ccc' }}>{stage.burnTime}s</span></div>}
                      </div>
                    </div>
                  ))}

                  {/* Booster card */}
                  {selectedRocket.boosters && selectedRocket.boosters.count > 0 && (
                    <div style={{
                      minWidth: 180, background: '#2a1a00', borderRadius: 10,
                      padding: '10px 12px', border: '1px solid #4a3000', flexShrink: 0,
                    }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#f0c040', marginBottom: 6 }}>
                        {selectedRocket.boosters.name} x{selectedRocket.boosters.count}
                      </div>
                      <div style={{ fontSize: 10, color: '#888', lineHeight: 1.7 }}>
                        <div>Engine: <span style={{ color: '#ccc' }}>{selectedRocket.boosters.engineName}</span></div>
                        <div>Thrust: <span style={{ color: '#ccc' }}>{formatThrust(selectedRocket.boosters.thrustVacuum)} each</span></div>
                        <div>Propellant: <span style={{ color: '#ccc' }}>{selectedRocket.boosters.propellantType}</span></div>
                        <div>Size: <span style={{ color: '#ccc' }}>{selectedRocket.boosters.length}m x {selectedRocket.boosters.diameter}m</span></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', color: '#666',
            }}>
              <Rocket size={64} style={{ opacity: 0.15, marginBottom: 16 }} />
              <p style={{ fontSize: 16, fontWeight: 600 }}>Select a rocket to explore</p>
              <p style={{ fontSize: 12 }}>{allRockets.length} launch vehicles from {agencies.length} agencies</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
