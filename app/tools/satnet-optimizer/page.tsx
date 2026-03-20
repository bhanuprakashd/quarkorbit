// app/tools/satnet-optimizer/page.tsx
'use client';

import { useState, useEffect, useCallback } from 'react';
import { Satellite, Radio, Globe, BarChart3, Signal, MapPin, AlertTriangle } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────────

interface ConstellationSummary {
  name: string;
  operator: string;
  color: string;
  total_satellites: number;
  altitude_km: number;
  frequency_ghz: number;
}

interface SummaryResponse {
  constellations: Record<string, ConstellationSummary>;
  cached_at: string;
}

interface CoverageGridCell {
  lat: number;
  lon: number;
  count: number;
}

interface GapRegion {
  lat: number;
  lon: number;
}

interface LinkBudgetEntry {
  elevation_deg: number;
  slant_range_km: number;
  free_space_path_loss_db: number;
}

interface CoverageResponse {
  constellation: {
    id: string;
    name: string;
    operator: string;
    color: string;
    altitude_km: number;
    frequency_ghz: number;
    min_elevation_deg: number;
  };
  total_satellites: number;
  orbital_stats: {
    avg_altitude_km: number;
    min_altitude_km: number;
    max_altitude_km: number;
    avg_inclination: number;
  };
  coverage: {
    grid: CoverageGridCell[];
    coverage_percent: number;
    gap_regions: GapRegion[];
    footprint_radius_km: number;
    total_satellites: number;
  };
  link_budget: LinkBudgetEntry[];
  cached_at: string;
}

const CONSTELLATION_IDS = ['starlink', 'oneweb', 'gps', 'galileo', 'glonass', 'iridium', 'beidou'] as const;
type ConstellationId = typeof CONSTELLATION_IDS[number];
type TabId = 'overview' | 'coverage' | 'link-budget';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

// ── Helpers ──────────────────────────────────────────────────────────────

function getCellColor(count: number, isGap: boolean): string {
  if (isGap) return 'rgba(239, 68, 68, 0.7)';
  if (count === 0) return 'rgba(15, 23, 42, 0.8)';
  if (count <= 2) return 'rgba(59, 130, 246, 0.6)';
  if (count <= 5) return 'rgba(34, 197, 94, 0.6)';
  return 'rgba(74, 222, 128, 0.9)';
}

function formatNumber(n: number, decimals = 1): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: decimals });
}

// ── Main Component ───────────────────────────────────────────────────────

export default function SatNetOptimizerPage() {
  const isMobile = useIsMobile();

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [coverageData, setCoverageData] = useState<CoverageResponse | null>(null);
  const [selectedConstellation, setSelectedConstellation] = useState<ConstellationId | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [loading, setLoading] = useState(true);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch all constellations summary
  useEffect(() => {
    setLoading(true);
    fetch(`${API_BASE}/api/satnet`)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: SummaryResponse) => {
        setSummary(data);
        setError(null);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Fetch specific constellation coverage
  const fetchCoverage = useCallback(async (id: ConstellationId) => {
    setCoverageLoading(true);
    setCoverageData(null);
    try {
      const res = await fetch(`${API_BASE}/api/satnet?constellation=${id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: CoverageResponse = await res.json();
      setCoverageData(data);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load coverage data');
    } finally {
      setCoverageLoading(false);
    }
  }, []);

  const handleSelectConstellation = useCallback((id: ConstellationId) => {
    setSelectedConstellation(id);
    setActiveTab('overview');
    fetchCoverage(id);
  }, [fetchCoverage]);

  const handleBack = useCallback(() => {
    setSelectedConstellation(null);
    setCoverageData(null);
    setActiveTab('overview');
  }, []);

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-primary)',
      color: 'var(--text-primary)',
      paddingTop: '72px',
    }}>
      <div style={{
        maxWidth: 1200,
        margin: '0 auto',
        padding: isMobile ? '16px' : '32px 24px',
      }}>
        {/* Header */}
        <header style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <div style={{
              width: 44, height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #7c3aed, #a78bfa)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Satellite size={24} color="#fff" />
            </div>
            <div>
              <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>
                SatNet Optimizer
              </h1>
              <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: 0 }}>
                Real-time constellation coverage analysis
              </p>
            </div>
          </div>
        </header>

        {/* Error */}
        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: 12, padding: '12px 16px',
            marginBottom: 24, display: 'flex', alignItems: 'center', gap: 8,
            color: '#f87171', fontSize: 14,
          }}>
            <AlertTriangle size={16} />
            {error}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div style={{
            display: 'flex', justifyContent: 'center', alignItems: 'center',
            padding: 80, color: 'var(--text-muted)',
          }}>
            <div style={{
              width: 32, height: 32, borderRadius: '50%',
              border: '3px solid var(--border-color)',
              borderTopColor: '#7c3aed',
              animation: 'spin 1s linear infinite',
            }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {!loading && summary && (
          <>
            {/* Constellation Selector */}
            <div style={{
              display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 28,
            }}>
              {selectedConstellation && (
                <button
                  onClick={handleBack}
                  style={{
                    padding: '8px 16px', borderRadius: 10,
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-muted)', cursor: 'pointer',
                    fontSize: 13, fontWeight: 500,
                    transition: 'all 0.2s',
                  }}
                >
                  All
                </button>
              )}
              {CONSTELLATION_IDS.map(id => {
                const info = summary.constellations[id];
                if (!info) return null;
                const isActive = selectedConstellation === id;
                return (
                  <button
                    key={id}
                    onClick={() => handleSelectConstellation(id)}
                    style={{
                      padding: '8px 16px', borderRadius: 10,
                      border: `1px solid ${isActive ? info.color : 'var(--border-color)'}`,
                      background: isActive ? `${info.color}20` : 'var(--bg-card)',
                      color: isActive ? info.color : 'var(--text-primary)',
                      cursor: 'pointer', fontSize: 13, fontWeight: 500,
                      transition: 'all 0.2s',
                      display: 'flex', alignItems: 'center', gap: 6,
                    }}
                  >
                    <span style={{
                      width: 8, height: 8, borderRadius: '50%',
                      background: info.color, flexShrink: 0,
                    }} />
                    {info.name}
                    <span style={{
                      fontSize: 11, color: 'var(--text-muted)',
                      fontWeight: 400,
                    }}>
                      {info.total_satellites}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* No constellation selected: overview cards */}
            {!selectedConstellation && (
              <AllConstellationsOverview summary={summary} isMobile={isMobile} />
            )}

            {/* Constellation selected: tabs */}
            {selectedConstellation && (
              <>
                {/* Tab bar */}
                <div style={{
                  display: 'flex', gap: 4,
                  borderBottom: '1px solid var(--border-color)',
                  marginBottom: 24,
                }}>
                  {([
                    { id: 'overview' as TabId, label: 'Overview', icon: <Globe size={15} /> },
                    { id: 'coverage' as TabId, label: 'Coverage Map', icon: <MapPin size={15} /> },
                    { id: 'link-budget' as TabId, label: 'Link Budget', icon: <Signal size={15} /> },
                  ]).map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      style={{
                        padding: '10px 18px',
                        border: 'none',
                        borderBottom: activeTab === tab.id ? '2px solid #7c3aed' : '2px solid transparent',
                        background: 'transparent',
                        color: activeTab === tab.id ? '#7c3aed' : 'var(--text-muted)',
                        cursor: 'pointer', fontSize: 13, fontWeight: 500,
                        display: 'flex', alignItems: 'center', gap: 6,
                        transition: 'all 0.2s',
                      }}
                    >
                      {tab.icon}
                      {tab.label}
                    </button>
                  ))}
                </div>

                {coverageLoading && (
                  <div style={{
                    display: 'flex', justifyContent: 'center', padding: 60,
                  }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: '50%',
                      border: '3px solid var(--border-color)',
                      borderTopColor: '#7c3aed',
                      animation: 'spin 1s linear infinite',
                    }} />
                  </div>
                )}

                {!coverageLoading && coverageData && (
                  <>
                    {activeTab === 'overview' && (
                      <OverviewTab data={coverageData} isMobile={isMobile} />
                    )}
                    {activeTab === 'coverage' && (
                      <CoverageMapTab data={coverageData} isMobile={isMobile} />
                    )}
                    {activeTab === 'link-budget' && (
                      <LinkBudgetTab data={coverageData} isMobile={isMobile} />
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── All Constellations Overview ──────────────────────────────────────────

function AllConstellationsOverview({
  summary,
  isMobile,
}: {
  summary: SummaryResponse;
  isMobile: boolean;
}) {
  const entries = Object.entries(summary.constellations);

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(280px, 1fr))',
      gap: 16,
    }}>
      {entries.map(([id, info]) => (
        <div
          key={id}
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 12,
            padding: 20,
            borderLeft: `3px solid ${info.color}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: `${info.color}18`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Satellite size={18} color={info.color} />
            </div>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>{info.name}</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>{info.operator}</p>
            </div>
          </div>
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12,
          }}>
            <StatMini label="Satellites" value={info.total_satellites.toLocaleString()} />
            <StatMini label="Altitude" value={`${formatNumber(info.altitude_km, 0)} km`} />
            <StatMini label="Frequency" value={`${info.frequency_ghz} GHz`} />
            <StatMini label="ID" value={id} />
          </div>
        </div>
      ))}
    </div>
  );
}

function StatMini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 600 }}>{value}</div>
    </div>
  );
}

// ── Overview Tab ─────────────────────────────────────────────────────────

function OverviewTab({ data, isMobile }: { data: CoverageResponse; isMobile: boolean }) {
  const { constellation, total_satellites, orbital_stats, coverage } = data;

  const stats = [
    { label: 'Total Satellites', value: total_satellites.toLocaleString(), icon: <Satellite size={18} /> },
    { label: 'Avg Altitude', value: `${formatNumber(orbital_stats.avg_altitude_km)} km`, icon: <Globe size={18} /> },
    { label: 'Avg Inclination', value: `${formatNumber(orbital_stats.avg_inclination)}°`, icon: <Radio size={18} /> },
    { label: 'Coverage', value: `${formatNumber(coverage.coverage_percent)}%`, icon: <MapPin size={18} /> },
    { label: 'Footprint Radius', value: `${formatNumber(coverage.footprint_radius_km)} km`, icon: <Signal size={18} /> },
    { label: 'Frequency', value: `${constellation.frequency_ghz} GHz`, icon: <BarChart3 size={18} /> },
  ];

  return (
    <div>
      {/* Stats cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)',
        gap: 14, marginBottom: 28,
      }}>
        {stats.map(s => (
          <div key={s.label} style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 12, padding: 18,
          }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              marginBottom: 8, color: '#7c3aed',
            }}>
              {s.icon}
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.label}</span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Orbital stats grid */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 12, padding: 20,
      }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, margin: '0 0 16px 0' }}>
          Orbital Parameters
        </h3>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr',
          gap: 16,
        }}>
          <OrbitalStat
            label="Min Altitude"
            value={`${formatNumber(orbital_stats.min_altitude_km)} km`}
          />
          <OrbitalStat
            label="Max Altitude"
            value={`${formatNumber(orbital_stats.max_altitude_km)} km`}
          />
          <OrbitalStat
            label="Altitude Range"
            value={`${formatNumber(orbital_stats.max_altitude_km - orbital_stats.min_altitude_km)} km`}
          />
          <OrbitalStat
            label="Min Elevation"
            value={`${data.constellation.min_elevation_deg}°`}
          />
          <OrbitalStat
            label="Operator"
            value={constellation.operator}
          />
          <OrbitalStat
            label="Gap Regions"
            value={coverage.gap_regions.length.toString()}
          />
        </div>
      </div>
    </div>
  );
}

function OrbitalStat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{
      background: 'var(--bg-secondary)',
      borderRadius: 8, padding: '12px 14px',
    }}>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 600 }}>{value}</div>
    </div>
  );
}

// ── Coverage Map Tab ─────────────────────────────────────────────────────

function CoverageMapTab({ data, isMobile }: { data: CoverageResponse; isMobile: boolean }) {
  const { coverage, constellation } = data;

  // Build 36x18 grid (lon x lat at 10deg resolution)
  // lat: -90 to 80 (18 rows), lon: -180 to 170 (36 cols)
  const gridMap = new Map<string, number>();
  coverage.grid.forEach(cell => {
    const latBin = Math.floor((cell.lat + 90) / 10);
    const lonBin = Math.floor((cell.lon + 180) / 10);
    const key = `${latBin},${lonBin}`;
    gridMap.set(key, (gridMap.get(key) || 0) + cell.count);
  });

  const gapSet = new Set<string>();
  coverage.gap_regions.forEach(g => {
    const latBin = Math.floor((g.lat + 90) / 10);
    const lonBin = Math.floor((g.lon + 180) / 10);
    gapSet.add(`${latBin},${lonBin}`);
  });

  const maxCount = Math.max(1, ...Array.from(gridMap.values()));
  const rows = 18; // lat bins
  const cols = 36; // lon bins
  const cellSize = isMobile ? 7 : 12;

  return (
    <div>
      {/* Legend */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16,
        flexWrap: 'wrap',
      }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>
          Coverage: {formatNumber(coverage.coverage_percent)}%
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12 }}>
          <LegendItem color="rgba(15, 23, 42, 0.8)" label="0 sats" />
          <LegendItem color="rgba(59, 130, 246, 0.6)" label="1-2" />
          <LegendItem color="rgba(34, 197, 94, 0.6)" label="3-5" />
          <LegendItem color="rgba(74, 222, 128, 0.9)" label="6+" />
          <LegendItem color="rgba(239, 68, 68, 0.7)" label="Gap" />
        </div>
      </div>

      {/* Grid */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 12, padding: 16,
        overflowX: 'auto',
      }}>
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 1,
          width: 'fit-content', margin: '0 auto',
        }}>
          {/* Lat labels (top) */}
          <div style={{ display: 'flex', gap: 1, marginLeft: 30 }}>
            {Array.from({ length: cols }, (_, c) => {
              const lon = c * 10 - 180;
              return c % 6 === 0 ? (
                <div key={c} style={{
                  width: cellSize, fontSize: 8, color: 'var(--text-muted)',
                  textAlign: 'center', minWidth: cellSize,
                }}>
                  {lon}
                </div>
              ) : (
                <div key={c} style={{ width: cellSize, minWidth: cellSize }} />
              );
            })}
          </div>

          {Array.from({ length: rows }, (_, r) => {
            const latBin = rows - 1 - r; // top = 80, bottom = -90
            const lat = latBin * 10 - 90;
            return (
              <div key={r} style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <div style={{
                  width: 28, fontSize: 8, color: 'var(--text-muted)',
                  textAlign: 'right', paddingRight: 2, flexShrink: 0,
                }}>
                  {r % 3 === 0 ? `${lat}°` : ''}
                </div>
                {Array.from({ length: cols }, (_, c) => {
                  const key = `${latBin},${c}`;
                  const count = gridMap.get(key) || 0;
                  const isGap = gapSet.has(key);
                  return (
                    <div
                      key={c}
                      title={`Lat ${lat}° Lon ${c * 10 - 180}°: ${count} satellites${isGap ? ' (GAP)' : ''}`}
                      style={{
                        width: cellSize, height: cellSize,
                        minWidth: cellSize,
                        background: getCellColor(count, isGap),
                        borderRadius: 1,
                        transition: 'background 0.15s',
                      }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Summary under map */}
        <div style={{
          display: 'flex', gap: 20, marginTop: 16,
          justifyContent: 'center', fontSize: 13,
          color: 'var(--text-muted)', flexWrap: 'wrap',
        }}>
          <span>Footprint radius: <strong style={{ color: 'var(--text-primary)' }}>{formatNumber(coverage.footprint_radius_km)} km</strong></span>
          <span>Gap regions: <strong style={{ color: coverage.gap_regions.length > 0 ? '#f87171' : 'var(--text-primary)' }}>{coverage.gap_regions.length}</strong></span>
          <span>Active satellites: <strong style={{ color: 'var(--text-primary)' }}>{coverage.total_satellites}</strong></span>
        </div>
      </div>
    </div>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <div style={{ width: 12, height: 12, borderRadius: 2, background: color }} />
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
    </div>
  );
}

// ── Link Budget Tab ──────────────────────────────────────────────────────

function LinkBudgetTab({ data, isMobile }: { data: CoverageResponse; isMobile: boolean }) {
  const { link_budget, constellation } = data;

  if (!link_budget || link_budget.length === 0) {
    return (
      <div style={{
        background: 'var(--bg-card)', border: '1px solid var(--border-color)',
        borderRadius: 12, padding: 40, textAlign: 'center',
        color: 'var(--text-muted)', fontSize: 14,
      }}>
        No link budget data available for {constellation.name}.
      </div>
    );
  }

  const maxPathLoss = Math.max(...link_budget.map(e => e.free_space_path_loss_db));
  const minPathLoss = Math.min(...link_budget.map(e => e.free_space_path_loss_db));
  const sorted = [...link_budget].sort((a, b) => a.elevation_deg - b.elevation_deg);

  return (
    <div>
      {/* Bar chart visualization */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 12, padding: 20, marginBottom: 20,
      }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, margin: '0 0 4px 0' }}>
          Signal Strength by Elevation
        </h3>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 20px 0' }}>
          Lower path loss = stronger signal. Higher elevation angles provide better link quality.
        </p>
        <div style={{
          display: 'flex', alignItems: 'flex-end', gap: isMobile ? 4 : 8,
          height: 160, padding: '0 8px',
        }}>
          {sorted.map((entry, i) => {
            // Invert: lower path loss = taller bar (better signal)
            const strength = maxPathLoss - entry.free_space_path_loss_db;
            const range = maxPathLoss - minPathLoss || 1;
            const heightPct = ((strength / range) * 80) + 15; // min 15%
            const hue = (heightPct / 100) * 120; // red to green
            return (
              <div key={i} style={{
                flex: 1, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'flex-end', height: '100%',
              }}>
                <div
                  title={`${entry.elevation_deg}° | ${formatNumber(entry.slant_range_km)} km | ${formatNumber(entry.free_space_path_loss_db)} dB`}
                  style={{
                    width: '100%', maxWidth: 40,
                    height: `${heightPct}%`,
                    background: `linear-gradient(180deg, hsl(${hue}, 70%, 55%), hsl(${hue}, 70%, 35%))`,
                    borderRadius: '4px 4px 0 0',
                    transition: 'height 0.3s',
                    cursor: 'pointer',
                    position: 'relative',
                  }}
                >
                  {!isMobile && (
                    <div style={{
                      position: 'absolute', top: -20, left: '50%',
                      transform: 'translateX(-50%)',
                      fontSize: 9, color: 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                    }}>
                      {formatNumber(entry.free_space_path_loss_db, 0)} dB
                    </div>
                  )}
                </div>
                <div style={{
                  fontSize: 10, color: 'var(--text-muted)',
                  marginTop: 4, textAlign: 'center',
                }}>
                  {entry.elevation_deg}°
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 12, overflow: 'hidden',
      }}>
        <div style={{
          overflowX: 'auto',
        }}>
          <table style={{
            width: '100%', borderCollapse: 'collapse', fontSize: 13,
          }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <th style={thStyle}>Elevation (°)</th>
                <th style={thStyle}>Slant Range (km)</th>
                <th style={thStyle}>Free Space Path Loss (dB)</th>
                <th style={thStyle}>Signal Quality</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry, i) => {
                const strength = maxPathLoss - entry.free_space_path_loss_db;
                const range = maxPathLoss - minPathLoss || 1;
                const quality = strength / range;
                const qualityLabel = quality > 0.7 ? 'Excellent' : quality > 0.4 ? 'Good' : quality > 0.15 ? 'Fair' : 'Poor';
                const qualityColor = quality > 0.7 ? '#4ade80' : quality > 0.4 ? '#facc15' : quality > 0.15 ? '#fb923c' : '#f87171';

                return (
                  <tr key={i} style={{
                    borderBottom: '1px solid var(--border-color)',
                    background: i % 2 === 0 ? 'transparent' : 'var(--bg-secondary)',
                  }}>
                    <td style={tdStyle}>{entry.elevation_deg}°</td>
                    <td style={tdStyle}>{formatNumber(entry.slant_range_km)}</td>
                    <td style={tdStyle}>{formatNumber(entry.free_space_path_loss_db)}</td>
                    <td style={tdStyle}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{
                          width: 60, height: 6, borderRadius: 3,
                          background: 'var(--bg-primary)', overflow: 'hidden',
                        }}>
                          <div style={{
                            width: `${quality * 100}%`, height: '100%',
                            background: qualityColor, borderRadius: 3,
                            transition: 'width 0.3s',
                          }} />
                        </div>
                        <span style={{ color: qualityColor, fontSize: 12, fontWeight: 500 }}>
                          {qualityLabel}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: '12px 16px',
  textAlign: 'left',
  fontWeight: 600,
  fontSize: 12,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
};

const tdStyle: React.CSSProperties = {
  padding: '10px 16px',
};