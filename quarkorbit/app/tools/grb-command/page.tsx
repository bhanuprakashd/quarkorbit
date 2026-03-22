'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Zap, Search, ChevronDown, ChevronUp, Activity, Clock,
  Filter, AlertTriangle, Loader2, Star, Target, Crosshair,
  ArrowUpDown, Shield, Flame, MapPin, Sparkles, Radio
} from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────────

interface GRBurst {
  name: string;
  trigger_time: string;
  ra: number | null;
  dec: number | null;
  t90_s: number | null;
  t50_s: number | null;
  fluence_erg_cm2: number | null;
  fluence_display: string;
  peak_flux: number | null;
  type: string;
  progenitor_hint: string;
  galactic_lat: number | null;
  galactic_lon: number | null;
  galactic_context: string;
  error_radius: number | null;
  energy_estimate_erg: number | null;
  energy_display: string;
  ai_analysis: string | null;
}

interface GRBStats {
  total: number;
  filtered: number;
  short_count: number;
  long_count: number;
  ultra_long_count: number;
  unknown_count: number;
  brightest: { name: string; fluence_display: string } | null;
  most_recent: { name: string; trigger_time: string } | null;
  avg_t90_s: number | null;
}

interface GRBResponse {
  bursts: GRBurst[];
  stats: GRBStats;
  last_updated: string;
  error?: string;
}

type GRBType = 'all' | 'short' | 'long' | 'ultra-long';
type SortField = 'date' | 't90' | 'fluence';

// ── Constants ────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  short: '#00d4ff',
  long: '#f59e0b',
  'ultra-long': '#ef4444',
  unknown: '#6b7280',
};

const TYPE_LABELS: Record<string, string> = {
  short: 'Short',
  long: 'Long',
  'ultra-long': 'Ultra-Long',
  unknown: 'Unknown',
};

const TYPE_FILTERS: { key: GRBType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'short', label: 'Short (<2s)' },
  { key: 'long', label: 'Long (>2s)' },
  { key: 'ultra-long', label: 'Ultra-Long' },
];

const SORT_OPTIONS: { key: SortField; label: string }[] = [
  { key: 'date', label: 'By Date' },
  { key: 't90', label: 'By T90' },
  { key: 'fluence', label: 'By Fluence' },
];

// ── T90 Distribution Bins ────────────────────────────────────────────────

interface T90Bin {
  label: string;
  min: number;
  max: number;
  color: string;
  region: string;
}

const T90_BINS: T90Bin[] = [
  { label: '0.01-0.1s', min: 0.01, max: 0.1, color: '#06b6d4', region: 'Merger' },
  { label: '0.1-1s', min: 0.1, max: 1, color: '#22d3ee', region: 'Merger' },
  { label: '1-2s', min: 1, max: 2, color: '#67e8f9', region: 'Merger' },
  { label: '2-10s', min: 2, max: 10, color: '#fbbf24', region: 'Collapsar' },
  { label: '10-100s', min: 10, max: 100, color: '#f59e0b', region: 'Collapsar' },
  { label: '100-1000s', min: 100, max: 1000, color: '#f97316', region: 'Collapsar' },
  { label: '1000s+', min: 1000, max: Infinity, color: '#ef4444', region: 'Ultra-Long' },
];

// ── Stat Card ────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color }: {
  label: string; value: string; icon: React.ReactNode; color: string;
}) {
  return (
    <div style={{
      background: 'var(--bg-card)', border: '1px solid var(--border-color)',
      borderRadius: 14, padding: '14px 16px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          width: 28, height: 28, borderRadius: 8,
          background: `${color}18`, display: 'flex',
          alignItems: 'center', justifyContent: 'center', color,
        }}>
          {icon}
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
          {label}
        </span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>
        {value}
      </div>
    </div>
  );
}

// ── T90 Histogram ────────────────────────────────────────────────────────

function T90Histogram({ bursts, isMobile }: { bursts: GRBurst[]; isMobile: boolean }) {
  const binCounts = useMemo(() => {
    return T90_BINS.map(bin => {
      const count = bursts.filter(b =>
        b.t90_s !== null && b.t90_s >= bin.min && b.t90_s < bin.max
      ).length;
      return { ...bin, count };
    });
  }, [bursts]);

  const maxCount = Math.max(...binCounts.map(b => b.count), 1);
  const barMaxWidth = isMobile ? 180 : 400;

  return (
    <div style={{ padding: '4px 0' }}>
      {/* Merger / Collapsar boundary label */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', marginBottom: 12,
        paddingLeft: isMobile ? 80 : 100,
      }}>
        <div style={{
          flex: 1, textAlign: 'center', fontSize: 11, fontWeight: 600,
          color: '#06b6d4', borderBottom: '2px solid #06b6d4', paddingBottom: 4,
        }}>
          Merger (NS-NS / NS-BH)
        </div>
        <div style={{
          width: 1, background: 'var(--text-muted)', margin: '0 2px',
        }} />
        <div style={{
          flex: 1.5, textAlign: 'center', fontSize: 11, fontWeight: 600,
          color: '#f59e0b', borderBottom: '2px solid #f59e0b', paddingBottom: 4,
        }}>
          Collapsar (Massive Star)
        </div>
      </div>

      {binCounts.map((bin, i) => (
        <div key={bin.label} style={{
          display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6,
        }}>
          <span style={{
            width: isMobile ? 75 : 95, fontSize: 11, color: 'var(--text-secondary)',
            textAlign: 'right', flexShrink: 0, fontFamily: 'monospace',
          }}>
            {bin.label}
          </span>
          <div style={{
            flex: 1, position: 'relative', height: 22,
          }}>
            <div style={{
              position: 'absolute', top: 0, left: 0,
              width: `${(bin.count / maxCount) * 100}%`,
              height: '100%', borderRadius: 4,
              background: `linear-gradient(90deg, ${bin.color}88, ${bin.color})`,
              minWidth: bin.count > 0 ? 4 : 0,
              transition: 'width 0.5s ease',
            }} />
            {bin.count > 0 && (
              <span style={{
                position: 'absolute', left: `${Math.min((bin.count / maxCount) * 100, 95)}%`,
                top: '50%', transform: 'translateY(-50%)',
                marginLeft: 6, fontSize: 11, fontWeight: 600,
                color: 'var(--text-primary)',
              }}>
                {bin.count}
              </span>
            )}
          </div>
          {/* T90=2s boundary marker */}
          {i === 2 && (
            <div style={{
              position: 'absolute', right: 0, fontSize: 9,
              color: 'var(--text-muted)',
            }} />
          )}
        </div>
      ))}

      {/* T90 = 2s divider annotation */}
      <div style={{
        marginTop: 8, paddingLeft: isMobile ? 80 : 100,
        fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic',
      }}>
        T90 = 2s divides short (merger) from long (collapsar) GRBs
      </div>
    </div>
  );
}

// ── Format Helpers ───────────────────────────────────────────────────────

function formatT90(t90: number | null): string {
  if (t90 === null) return 'Unknown';
  if (t90 < 0.001) return `${(t90 * 1000).toFixed(3)} ms`;
  if (t90 < 1) return `${(t90 * 1000).toFixed(1)} ms`;
  if (t90 < 60) return `${t90.toFixed(2)} s`;
  if (t90 < 3600) return `${(t90 / 60).toFixed(1)} min`;
  return `${(t90 / 3600).toFixed(1)} hr`;
}

function formatCoord(val: number | null, suffix: string): string {
  if (val === null) return 'N/A';
  return `${val.toFixed(3)}${suffix}`;
}

// ── Main Component ───────────────────────────────────────────────────────

export default function GRBCommandPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<GRBResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<GRBType>('all');
  const [sort, setSort] = useState<SortField>('date');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedBurst, setExpandedBurst] = useState<string | null>(null);
  const [showHistogram, setShowHistogram] = useState(true);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (searchQuery) params.set('search', searchQuery);
    if (filter !== 'all') params.set('type', filter);
    const qs = params.toString();

    fetch(`/api/grb-command${qs ? '?' + qs : ''}`)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: GRBResponse) => {
        setData(json);
        setError(json.error || null);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [searchQuery, filter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const sorted = useMemo(() => {
    if (!data?.bursts) return [];
    const bursts = [...data.bursts];
    bursts.sort((a, b) => {
      switch (sort) {
        case 'date':
          return (b.trigger_time || '').localeCompare(a.trigger_time || '');
        case 't90':
          return (b.t90_s ?? 0) - (a.t90_s ?? 0);
        case 'fluence':
          return (b.fluence_erg_cm2 ?? 0) - (a.fluence_erg_cm2 ?? 0);
        default:
          return 0;
      }
    });
    return bursts;
  }, [data, sort]);

  const toggleExpand = useCallback((name: string) => {
    setExpandedBurst(prev => prev === name ? null : name);
  }, []);

  // ── Loading State ──────────────────────────────────────────────────────

  if (loading && !data) {
    return (
      <div style={{
        paddingTop: '100px', height: '100vh', display: 'flex',
        alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)',
      }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={40} style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
          <div>Scanning gamma-ray sky...</div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', paddingTop: '100px' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: isMobile ? '16px' : '28px 24px' }}>

        {/* ── Header ──────────────────────────────────────────────────── */}
        <header style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12,
              background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Zap size={24} color="#fff" />
            </div>
            <div>
              <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>
                Gamma Ray Burst Command
              </h1>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                Real-time GRB catalog with AI progenitor classification
              </p>
            </div>
          </div>
        </header>

        {/* ── Error ───────────────────────────────────────────────────── */}
        {error && (
          <div style={{
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: 12, padding: '12px 16px', marginBottom: 20,
            color: '#f87171', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <AlertTriangle size={16} />
            {error}
          </div>
        )}

        {data && (
          <>
            {/* ── Stats Row ──────────────────────────────────────────── */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
              gap: 10, marginBottom: 20,
            }}>
              <StatCard
                label="Total Bursts"
                value={data.stats.total.toString()}
                icon={<Activity size={14} />}
                color="#f59e0b"
              />
              <StatCard
                label="Short GRBs"
                value={data.stats.short_count.toString()}
                icon={<Zap size={14} />}
                color="#00d4ff"
              />
              <StatCard
                label="Long GRBs"
                value={data.stats.long_count.toString()}
                icon={<Flame size={14} />}
                color="#f59e0b"
              />
              <StatCard
                label="Ultra-Long"
                value={data.stats.ultra_long_count.toString()}
                icon={<Star size={14} />}
                color="#ef4444"
              />
              <StatCard
                label="Brightest"
                value={data.stats.brightest?.name || 'N/A'}
                icon={<Sparkles size={14} />}
                color="#dc2626"
              />
            </div>

            {/* ── Filter & Search Row ────────────────────────────────── */}
            <div style={{
              display: 'flex', flexDirection: isMobile ? 'column' : 'row',
              gap: 12, marginBottom: 20, alignItems: isMobile ? 'stretch' : 'center',
            }}>
              {/* Type filters */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {TYPE_FILTERS.map(tf => {
                  const pillColor = tf.key === 'all' ? '#f59e0b' : TYPE_COLORS[tf.key] || '#f59e0b';
                  return (
                    <button
                      key={tf.key}
                      onClick={() => setFilter(tf.key)}
                      style={{
                        padding: '6px 14px', borderRadius: 20, border: '1px solid',
                        borderColor: filter === tf.key ? pillColor : 'var(--border-color)',
                        background: filter === tf.key ? `${pillColor}18` : 'transparent',
                        color: filter === tf.key ? pillColor : 'var(--text-secondary)',
                        fontSize: 12, fontWeight: 500, cursor: 'pointer',
                        transition: 'all 0.2s',
                      }}
                    >
                      {tf.label}
                    </button>
                  );
                })}
              </div>

              {/* Search */}
              <div style={{
                flex: 1, position: 'relative', maxWidth: isMobile ? '100%' : 280,
              }}>
                <Search size={14} style={{
                  position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }} />
                <input
                  type="text"
                  placeholder="Search GRBs..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%', padding: '8px 12px 8px 34px', borderRadius: 10,
                    border: '1px solid var(--border-color)', background: 'var(--bg-card)',
                    color: 'var(--text-primary)', fontSize: 13, outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Sort */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {SORT_OPTIONS.map(so => (
                  <button
                    key={so.key}
                    onClick={() => setSort(so.key)}
                    style={{
                      padding: '6px 12px', borderRadius: 8,
                      border: '1px solid',
                      borderColor: sort === so.key ? '#f59e0b' : 'var(--border-color)',
                      background: sort === so.key ? 'rgba(245,158,11,0.1)' : 'transparent',
                      color: sort === so.key ? '#f59e0b' : 'var(--text-muted)',
                      fontSize: 11, cursor: 'pointer', transition: 'all 0.2s',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                  >
                    <ArrowUpDown size={10} />
                    {so.label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── T90 Distribution ───────────────────────────────────── */}
            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-color)',
              borderRadius: 16, marginBottom: 20, overflow: 'hidden',
            }}>
              <button
                onClick={() => setShowHistogram(!showHistogram)}
                style={{
                  width: '100%', padding: '14px 20px', border: 'none',
                  background: 'transparent', color: 'var(--text-primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  cursor: 'pointer', fontSize: 14, fontWeight: 600,
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Activity size={16} color="#f59e0b" />
                  T90 Duration Distribution ({sorted.filter(b => b.t90_s !== null).length} bursts)
                </span>
                {showHistogram ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showHistogram && (
                <div style={{ padding: '0 20px 20px' }}>
                  <T90Histogram bursts={data.bursts} isMobile={isMobile} />
                </div>
              )}
            </div>

            {/* ── Avg T90 Info Bar ────────────────────────────────────── */}
            {data.stats.avg_t90_s !== null && (
              <div style={{
                background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)',
                borderRadius: 12, padding: '10px 16px', marginBottom: 20,
                display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
              }}>
                <Clock size={14} color="#f59e0b" />
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Average T90: <span style={{ color: '#f59e0b', fontWeight: 600 }}>{formatT90(data.stats.avg_t90_s)}</span>
                </span>
                {data.stats.most_recent && (
                  <>
                    <span style={{ color: 'var(--border-color)' }}>|</span>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Most recent: <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{data.stats.most_recent.name}</span>
                    </span>
                  </>
                )}
              </div>
            )}

            {/* ── GRB Cards ──────────────────────────────────────────── */}
            <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--text-muted)' }}>
              Showing {sorted.length} bursts
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {sorted.map(burst => {
                const isExpanded = expandedBurst === burst.name;
                const typeColor = TYPE_COLORS[burst.type] || '#6b7280';

                return (
                  <div
                    key={burst.name}
                    style={{
                      background: 'var(--bg-card)',
                      border: `1px solid ${isExpanded ? typeColor + '40' : 'var(--border-color)'}`,
                      borderRadius: 14, overflow: 'hidden',
                      transition: 'border-color 0.2s',
                    }}
                  >
                    {/* Card Header */}
                    <button
                      onClick={() => toggleExpand(burst.name)}
                      style={{
                        width: '100%', padding: '16px 20px', border: 'none',
                        background: 'transparent', color: 'var(--text-primary)',
                        cursor: 'pointer', textAlign: 'left',
                      }}
                    >
                      <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        marginBottom: 10,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {/* Type badge */}
                          <span style={{
                            fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                            padding: '3px 8px', borderRadius: 6,
                            background: `${typeColor}18`, color: typeColor,
                            letterSpacing: 0.5,
                          }}>
                            {TYPE_LABELS[burst.type] || burst.type}
                          </span>
                          <span style={{ fontSize: 16, fontWeight: 700 }}>
                            {burst.name}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {burst.trigger_time && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {burst.trigger_time}
                            </span>
                          )}
                          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                      </div>

                      {/* T90 display */}
                      <div style={{
                        fontSize: 24, fontWeight: 700, color: typeColor,
                        marginBottom: 10, fontFamily: 'monospace',
                      }}>
                        T90 = {formatT90(burst.t90_s)}
                      </div>

                      {/* Metrics row */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                        gap: 8,
                      }}>
                        <MetricCell label="Fluence" value={burst.fluence_display} icon={<Flame size={12} />} />
                        <MetricCell label="Peak Flux" value={burst.peak_flux !== null ? `${burst.peak_flux.toFixed(1)} ph/cm\u00B2/s` : 'Unknown'} icon={<Zap size={12} />} />
                        <MetricCell label="Energy" value={burst.energy_display} icon={<Star size={12} />} />
                        <MetricCell label="Location" value={burst.galactic_context} icon={<MapPin size={12} />} />
                      </div>

                      {/* Progenitor hint */}
                      <div style={{
                        marginTop: 10, fontSize: 12, color: 'var(--text-secondary)',
                        fontStyle: 'italic', lineHeight: 1.5,
                      }}>
                        {burst.progenitor_hint}
                      </div>
                    </button>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div style={{
                        padding: '0 20px 20px', borderTop: '1px solid var(--border-color)',
                      }}>
                        <div style={{
                          marginTop: 16,
                          display: 'grid',
                          gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
                          gap: 12,
                        }}>
                          {/* Coordinates & Timing */}
                          <div style={{
                            background: 'var(--bg-secondary)', borderRadius: 12,
                            padding: 16,
                          }}>
                            <h4 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 600, color: '#f59e0b' }}>
                              Position & Timing
                            </h4>
                            <DetailRow label="Right Ascension" value={formatCoord(burst.ra, '\u00B0')} />
                            <DetailRow label="Declination" value={formatCoord(burst.dec, '\u00B0')} />
                            <DetailRow label="Galactic Latitude" value={formatCoord(burst.galactic_lat, '\u00B0')} />
                            <DetailRow label="Galactic Longitude" value={formatCoord(burst.galactic_lon, '\u00B0')} />
                            <DetailRow label="Trigger Time" value={burst.trigger_time || 'Unknown'} />
                            {burst.error_radius !== null && (
                              <DetailRow label="Error Radius" value={`${burst.error_radius.toFixed(2)}\u00B0`} />
                            )}
                          </div>

                          {/* Burst Physics */}
                          <div style={{
                            background: 'var(--bg-secondary)', borderRadius: 12,
                            padding: 16,
                          }}>
                            <h4 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 600, color: '#ef4444' }}>
                              Burst Physics
                            </h4>
                            <DetailRow label="T90 Duration" value={formatT90(burst.t90_s)} />
                            {burst.t50_s !== null && (
                              <DetailRow label="T50 Duration" value={formatT90(burst.t50_s)} />
                            )}
                            <DetailRow label="Fluence" value={burst.fluence_display} />
                            <DetailRow label="Peak Flux" value={burst.peak_flux !== null ? `${burst.peak_flux.toFixed(1)} ph/cm\u00B2/s` : 'Unknown'} />
                            <DetailRow label="Isotropic Energy" value={burst.energy_display} />
                            <DetailRow label="Type" value={TYPE_LABELS[burst.type] || burst.type} />
                            <DetailRow label="Galactic Context" value={burst.galactic_context} />
                          </div>
                        </div>

                        {/* Progenitor Analysis */}
                        <div style={{
                          marginTop: 12, background: 'rgba(245,158,11,0.06)',
                          border: '1px solid rgba(245,158,11,0.15)',
                          borderRadius: 12, padding: 16,
                        }}>
                          <h4 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: '#f59e0b' }}>
                            Progenitor Classification
                          </h4>
                          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
                            {burst.progenitor_hint}
                            {burst.type === 'short' && (
                              <span style={{ display: 'block', marginTop: 6, color: 'var(--text-muted)' }}>
                                Short GRBs (T90 &lt; 2s) are associated with compact binary mergers, confirmed
                                by GW170817/GRB 170817A — the first multi-messenger detection of a neutron star merger.
                              </span>
                            )}
                            {burst.type === 'long' && (
                              <span style={{ display: 'block', marginTop: 6, color: 'var(--text-muted)' }}>
                                Long GRBs result from the core collapse of massive Wolf-Rayet stars, producing
                                relativistic jets that break through the stellar envelope.
                              </span>
                            )}
                            {burst.type === 'ultra-long' && (
                              <span style={{ display: 'block', marginTop: 6, color: 'var(--text-muted)' }}>
                                Ultra-long GRBs (&gt;10,000s) may originate from tidal disruption of stars by
                                intermediate-mass black holes, or from unusually extended blue supergiant progenitors.
                              </span>
                            )}
                          </p>
                        </div>

                        {/* AI Analysis */}
                        {burst.ai_analysis && (
                          <div style={{
                            marginTop: 12, background: 'rgba(124,58,237,0.08)',
                            border: '1px solid rgba(124,58,237,0.2)',
                            borderRadius: 12, padding: 16,
                          }}>
                            <h4 style={{
                              margin: '0 0 8px', fontSize: 13, fontWeight: 600,
                              color: '#7c3aed', display: 'flex', alignItems: 'center', gap: 6,
                            }}>
                              <Sparkles size={14} />
                              AI Analysis
                            </h4>
                            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.7 }}>
                              {burst.ai_analysis}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {sorted.length === 0 && (
              <div style={{
                textAlign: 'center', padding: 60, color: 'var(--text-muted)',
              }}>
                <Zap size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
                <div style={{ fontSize: 15 }}>No bursts match your filters</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>Try adjusting search or type filter</div>
              </div>
            )}

            {/* ── Footer ─────────────────────────────────────────────── */}
            <div style={{
              marginTop: 32, padding: '16px 0',
              borderTop: '1px solid var(--border-color)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              flexWrap: 'wrap', gap: 8,
            }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Data: NASA HEASARC Fermi GBM Burst Catalog
              </span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Updated: {data.last_updated ? new Date(data.last_updated).toLocaleString() : 'Unknown'}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Metric Cell ──────────────────────────────────────────────────────────

function MetricCell({ label, value, icon }: {
  label: string; value: string; icon: React.ReactNode;
}) {
  return (
    <div style={{
      background: 'var(--bg-secondary)', borderRadius: 8, padding: '8px 10px',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 4,
        fontSize: 10, color: 'var(--text-muted)', marginBottom: 3,
        textTransform: 'uppercase', letterSpacing: 0.3,
      }}>
        {icon}
        {label}
      </div>
      <div style={{
        fontSize: 12, fontWeight: 600, color: 'var(--text-primary)',
        fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}>
        {value}
      </div>
    </div>
  );
}

// ── Detail Row ───────────────────────────────────────────────────────────

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '5px 0', borderBottom: '1px solid rgba(255,255,255,0.04)',
    }}>
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ fontSize: 12, color: 'var(--text-primary)', fontFamily: 'monospace', fontWeight: 500 }}>
        {value}
      </span>
    </div>
  );
}
