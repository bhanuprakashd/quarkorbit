'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Radio, Search, ChevronDown, ChevronUp, Activity, Clock,
  Zap, Filter, AlertTriangle, Loader2, Star, Target, Gauge,
  ArrowUpDown, Crosshair, Shield, Waves
} from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────────

interface Pulsar {
  name: string;
  jname: string;
  period_s: number | null;
  period_derivative: number | null;
  dm: number | null;
  flux_1400_mjy: number | null;
  age_yr: number | null;
  age_display: string;
  b_field_gauss: number | null;
  b_field_display: string;
  spin_down_luminosity_erg_s: number | null;
  spin_down_display: string;
  frequency_hz: number | null;
  distance_kpc: number | null;
  type: string;
  is_millisecond: boolean;
  is_magnetar: boolean;
  above_death_line: boolean | null;
  gw_strain_estimate: number | null;
}

interface PulsarStats {
  total: number;
  filtered: number;
  by_type: Record<string, number>;
  fastest_period_ms: number | null;
  fastest_name: string | null;
  strongest_field: { name: string; b_field_display: string } | null;
  youngest: { name: string; age_display: string } | null;
  closest: { name: string; distance_kpc: number } | null;
}

interface PulsarResponse {
  pulsars: Pulsar[];
  stats: PulsarStats;
  last_updated: string;
  error?: string;
}

type PulsarType = 'all' | 'millisecond' | 'normal' | 'magnetar' | 'binary';
type SortField = 'period' | 'age' | 'bfield' | 'distance';

// ── Constants ────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  millisecond: '#00d4ff',
  normal: '#8b8b9e',
  magnetar: '#ef4444',
  binary: '#10b981',
};

const TYPE_LABELS: Record<string, string> = {
  millisecond: 'Millisecond',
  normal: 'Normal',
  magnetar: 'Magnetar',
  binary: 'Binary',
};

const TYPE_FILTERS: { key: PulsarType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'millisecond', label: 'Millisecond' },
  { key: 'normal', label: 'Normal' },
  { key: 'magnetar', label: 'Magnetar' },
  { key: 'binary', label: 'Binary' },
];

const SORT_OPTIONS: { key: SortField; label: string }[] = [
  { key: 'period', label: 'By Period' },
  { key: 'age', label: 'By Age' },
  { key: 'bfield', label: 'By B-Field' },
  { key: 'distance', label: 'By Distance' },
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

// ── Death Line Status Badge ──────────────────────────────────────────────

function DeathLineBadge({ aboveDeathLine, bField, period }: {
  aboveDeathLine: boolean | null; bField: number | null; period: number | null;
}) {
  if (aboveDeathLine === null) {
    return (
      <span style={{
        fontSize: 11, padding: '3px 8px', borderRadius: 6,
        background: 'rgba(107,114,128,0.15)', color: '#9ca3af',
      }}>Unknown</span>
    );
  }

  // Check proximity to death line
  let status = 'Active';
  let bg = 'rgba(16,185,129,0.15)';
  let color = '#10b981';

  if (!aboveDeathLine) {
    status = 'Below death line';
    bg = 'rgba(239,68,68,0.15)';
    color = '#ef4444';
  } else if (bField !== null && period !== null && period > 0) {
    const ratio = bField / (period * period);
    if (ratio < 1e12) {
      status = 'Near death line';
      bg = 'rgba(245,158,11,0.15)';
      color = '#f59e0b';
    }
  }

  return (
    <span style={{
      fontSize: 11, padding: '3px 8px', borderRadius: 6,
      background: bg, color, fontWeight: 600,
    }}>
      {status}
    </span>
  );
}

// ── P-Pdot Diagram ───────────────────────────────────────────────────────

function PPdotDiagram({ pulsars, isMobile }: { pulsars: Pulsar[]; isMobile: boolean }) {
  const plottable = pulsars.filter(
    p => p.period_s !== null && p.period_s > 0 &&
         p.period_derivative !== null && p.period_derivative > 0
  );

  if (plottable.length === 0) {
    return (
      <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
        No pulsars with valid P-Pdot data available
      </div>
    );
  }

  const W = isMobile ? 320 : 600;
  const H = isMobile ? 240 : 360;
  const pad = { top: 20, right: 20, bottom: 40, left: 55 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  // Log ranges for P (seconds) and Pdot (s/s)
  const logPs = plottable.map(p => Math.log10(p.period_s!));
  const logPdots = plottable.map(p => Math.log10(p.period_derivative!));

  const minLogP = Math.floor(Math.min(...logPs)) - 0.5;
  const maxLogP = Math.ceil(Math.max(...logPs)) + 0.5;
  const minLogPdot = Math.floor(Math.min(...logPdots)) - 1;
  const maxLogPdot = Math.ceil(Math.max(...logPdots)) + 1;

  const scaleX = (logP: number) => pad.left + ((logP - minLogP) / (maxLogP - minLogP)) * plotW;
  const scaleY = (logPdot: number) => pad.top + ((maxLogPdot - logPdot) / (maxLogPdot - minLogPdot)) * plotH;

  // Death line: B/P^2 = 1.7e11 => B = 3.2e19 * sqrt(P*Pdot) => Pdot = (1.7e11)^2 * P^3 / (3.2e19)^2
  // log(Pdot) = 2*log(1.7e11) + 3*log(P) - 2*log(3.2e19)
  const deathLineLogPdot = (logP: number) => {
    return 2 * Math.log10(1.7e11) + 3 * logP - 2 * Math.log10(3.2e19);
  };

  const dlX1 = minLogP;
  const dlX2 = maxLogP;
  const dlY1 = deathLineLogPdot(dlX1);
  const dlY2 = deathLineLogPdot(dlX2);

  // Grid lines
  const xTicks: number[] = [];
  for (let i = Math.ceil(minLogP); i <= Math.floor(maxLogP); i++) xTicks.push(i);
  const yTicks: number[] = [];
  for (let i = Math.ceil(minLogPdot); i <= Math.floor(maxLogPdot); i += 2) yTicks.push(i);

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', margin: '0 auto' }}>
        {/* Grid */}
        {xTicks.map(t => (
          <g key={`xg-${t}`}>
            <line x1={scaleX(t)} y1={pad.top} x2={scaleX(t)} y2={pad.top + plotH}
              stroke="var(--border-color)" strokeWidth={0.5} />
            <text x={scaleX(t)} y={H - 8} fill="var(--text-muted)" fontSize={10} textAnchor="middle">
              10^{t}
            </text>
          </g>
        ))}
        {yTicks.map(t => (
          <g key={`yg-${t}`}>
            <line x1={pad.left} y1={scaleY(t)} x2={pad.left + plotW} y2={scaleY(t)}
              stroke="var(--border-color)" strokeWidth={0.5} />
            <text x={pad.left - 6} y={scaleY(t) + 4} fill="var(--text-muted)" fontSize={9} textAnchor="end">
              10^{t}
            </text>
          </g>
        ))}

        {/* Death line */}
        <line
          x1={scaleX(dlX1)} y1={scaleY(dlY1)}
          x2={scaleX(dlX2)} y2={scaleY(dlY2)}
          stroke="#ef4444" strokeWidth={1.5} strokeDasharray="6,3" opacity={0.6}
        />
        <text x={scaleX(dlX2) - 60} y={scaleY(dlY2) - 6} fill="#ef4444" fontSize={9} opacity={0.8}>
          Death Line
        </text>

        {/* Axes labels */}
        <text x={W / 2} y={H - 0} fill="var(--text-secondary)" fontSize={11} textAnchor="middle">
          Period (s)
        </text>
        <text x={12} y={H / 2} fill="var(--text-secondary)" fontSize={11}
          textAnchor="middle" transform={`rotate(-90, 12, ${H / 2})`}>
          dP/dt (s/s)
        </text>

        {/* Data points */}
        {plottable.map((p, i) => {
          const cx = scaleX(Math.log10(p.period_s!));
          const cy = scaleY(Math.log10(p.period_derivative!));
          const fill = TYPE_COLORS[p.type] || '#8b8b9e';
          if (cx < pad.left || cx > W - pad.right || cy < pad.top || cy > pad.top + plotH) return null;
          return (
            <circle key={i} cx={cx} cy={cy} r={isMobile ? 3 : 4}
              fill={fill} opacity={0.85} stroke={fill} strokeWidth={0.5}>
              <title>{p.jname} (P={p.period_s?.toExponential(2)}s, Pdot={p.period_derivative?.toExponential(2)})</title>
            </circle>
          );
        })}
      </svg>

      {/* Legend */}
      <div style={{
        display: 'flex', gap: 16, justifyContent: 'center', marginTop: 8,
        flexWrap: 'wrap',
      }}>
        {Object.entries(TYPE_COLORS).map(([type, color]) => (
          <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
            {TYPE_LABELS[type] || type}
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#ef4444' }}>
          <div style={{ width: 16, height: 2, background: '#ef4444', borderRadius: 1 }} />
          Death Line
        </div>
      </div>
    </div>
  );
}

// ── Format Period ────────────────────────────────────────────────────────

function formatPeriod(period_s: number | null): string {
  if (period_s === null) return 'Unknown';
  if (period_s < 0.001) return `${(period_s * 1e6).toFixed(1)} \u00b5s`;
  if (period_s < 1) return `${(period_s * 1000).toFixed(3)} ms`;
  return `${period_s.toFixed(4)} s`;
}

function formatFrequency(freq: number | null): string {
  if (freq === null) return 'Unknown';
  if (freq > 1000) return `${(freq / 1000).toFixed(1)} kHz`;
  return `${freq.toFixed(2)} Hz`;
}

function formatScientific(val: number | null): string {
  if (val === null) return 'Unknown';
  return val.toExponential(2);
}

// ── Main Component ───────────────────────────────────────────────────────

export default function PulsarLabPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<PulsarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PulsarType>('all');
  const [sort, setSort] = useState<SortField>('period');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedPulsar, setExpandedPulsar] = useState<string | null>(null);
  const [showDiagram, setShowDiagram] = useState(true);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (searchQuery) params.set('search', searchQuery);
    if (filter !== 'all') params.set('type', filter);
    const qs = params.toString();

    fetch(`/api/pulsar-lab${qs ? '?' + qs : ''}`)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: PulsarResponse) => {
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
    if (!data?.pulsars) return [];
    const pulsars = [...data.pulsars];
    pulsars.sort((a, b) => {
      switch (sort) {
        case 'period':
          return (a.period_s ?? Infinity) - (b.period_s ?? Infinity);
        case 'age':
          return (a.age_yr ?? Infinity) - (b.age_yr ?? Infinity);
        case 'bfield':
          return (b.b_field_gauss ?? 0) - (a.b_field_gauss ?? 0);
        case 'distance':
          return (a.distance_kpc ?? Infinity) - (b.distance_kpc ?? Infinity);
        default:
          return 0;
      }
    });
    return pulsars;
  }, [data, sort]);

  const toggleExpand = useCallback((jname: string) => {
    setExpandedPulsar(prev => prev === jname ? null : jname);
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
          <div>Scanning the radio sky...</div>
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
              background: 'linear-gradient(135deg, #00d4ff, #3b82f6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Radio size={24} color="#fff" />
            </div>
            <div>
              <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>
                Pulsar Timing Lab
              </h1>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                Real pulsar data with spin-down physics and death line analysis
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
                label="Total Pulsars"
                value={data.stats.total.toString()}
                icon={<Activity size={14} />}
                color="#00d4ff"
              />
              <StatCard
                label="Millisecond"
                value={(data.stats.by_type.millisecond || 0).toString()}
                icon={<Zap size={14} />}
                color="#00d4ff"
              />
              <StatCard
                label="Normal"
                value={(data.stats.by_type.normal || 0).toString()}
                icon={<Radio size={14} />}
                color="#8b8b9e"
              />
              <StatCard
                label="Magnetars"
                value={(data.stats.by_type.magnetar || 0).toString()}
                icon={<Star size={14} />}
                color="#ef4444"
              />
              <StatCard
                label="Fastest Period"
                value={data.stats.fastest_period_ms ? `${data.stats.fastest_period_ms} ms` : 'N/A'}
                icon={<Gauge size={14} />}
                color="#3b82f6"
              />
            </div>

            {/* ── Filter & Search Row ────────────────────────────────── */}
            <div style={{
              display: 'flex', flexDirection: isMobile ? 'column' : 'row',
              gap: 12, marginBottom: 20, alignItems: isMobile ? 'stretch' : 'center',
            }}>
              {/* Type filters */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {TYPE_FILTERS.map(tf => (
                  <button
                    key={tf.key}
                    onClick={() => setFilter(tf.key)}
                    style={{
                      padding: '6px 14px', borderRadius: 20, border: '1px solid',
                      borderColor: filter === tf.key
                        ? (tf.key === 'all' ? '#00d4ff' : TYPE_COLORS[tf.key] || '#00d4ff')
                        : 'var(--border-color)',
                      background: filter === tf.key
                        ? `${tf.key === 'all' ? '#00d4ff' : TYPE_COLORS[tf.key] || '#00d4ff'}18`
                        : 'transparent',
                      color: filter === tf.key
                        ? (tf.key === 'all' ? '#00d4ff' : TYPE_COLORS[tf.key] || '#00d4ff')
                        : 'var(--text-secondary)',
                      fontSize: 12, fontWeight: 500, cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {tf.label}
                  </button>
                ))}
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
                  placeholder="Search pulsars..."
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
                      borderColor: sort === so.key ? '#3b82f6' : 'var(--border-color)',
                      background: sort === so.key ? 'rgba(59,130,246,0.1)' : 'transparent',
                      color: sort === so.key ? '#3b82f6' : 'var(--text-muted)',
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

            {/* ── P-Pdot Diagram ─────────────────────────────────────── */}
            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-color)',
              borderRadius: 16, marginBottom: 20, overflow: 'hidden',
            }}>
              <button
                onClick={() => setShowDiagram(!showDiagram)}
                style={{
                  width: '100%', padding: '14px 20px', border: 'none',
                  background: 'transparent', color: 'var(--text-primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  cursor: 'pointer', fontSize: 14, fontWeight: 600,
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Target size={16} color="#00d4ff" />
                  P-Pdot Diagram ({sorted.filter(p => p.period_s && p.period_derivative).length} pulsars)
                </span>
                {showDiagram ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showDiagram && (
                <div style={{ padding: '0 20px 20px' }}>
                  <PPdotDiagram pulsars={sorted} isMobile={isMobile} />
                </div>
              )}
            </div>

            {/* ── Pulsar Cards ────────────────────────────────────────── */}
            <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--text-muted)' }}>
              Showing {sorted.length} pulsars
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {sorted.map(pulsar => {
                const isExpanded = expandedPulsar === pulsar.jname;
                const typeColor = TYPE_COLORS[pulsar.type] || '#8b8b9e';

                return (
                  <div
                    key={pulsar.jname}
                    style={{
                      background: 'var(--bg-card)',
                      border: `1px solid ${isExpanded ? typeColor + '40' : 'var(--border-color)'}`,
                      borderRadius: 14, overflow: 'hidden',
                      transition: 'border-color 0.2s',
                    }}
                  >
                    {/* Card Header */}
                    <button
                      onClick={() => toggleExpand(pulsar.jname)}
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
                            {TYPE_LABELS[pulsar.type] || pulsar.type}
                          </span>
                          <span style={{ fontSize: 16, fontWeight: 700 }}>
                            {pulsar.jname || pulsar.name}
                          </span>
                          {pulsar.name && pulsar.name !== pulsar.jname && (
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              ({pulsar.name})
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <DeathLineBadge
                            aboveDeathLine={pulsar.above_death_line}
                            bField={pulsar.b_field_gauss}
                            period={pulsar.period_s}
                          />
                          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                      </div>

                      {/* Period display */}
                      <div style={{
                        fontSize: 22, fontWeight: 700, color: typeColor,
                        marginBottom: 12, fontFamily: 'monospace',
                      }}>
                        P = {formatPeriod(pulsar.period_s)}
                      </div>

                      {/* Key metrics row */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                        gap: 8,
                      }}>
                        <MetricCell label="Age" value={pulsar.age_display} icon={<Clock size={12} />} />
                        <MetricCell label="B-field" value={pulsar.b_field_display} icon={<Waves size={12} />} />
                        <MetricCell label="Distance" value={pulsar.distance_kpc !== null ? `${pulsar.distance_kpc} kpc` : 'Unknown'} icon={<Crosshair size={12} />} />
                        <MetricCell label="Spin-down" value={pulsar.spin_down_display} icon={<Zap size={12} />} />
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
                          {/* Physics Details */}
                          <div style={{
                            background: 'var(--bg-secondary)', borderRadius: 12,
                            padding: 16,
                          }}>
                            <h4 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 600, color: '#00d4ff' }}>
                              Spin Parameters
                            </h4>
                            <DetailRow label="Period (P)" value={formatPeriod(pulsar.period_s)} />
                            <DetailRow label="Period Derivative (dP/dt)" value={formatScientific(pulsar.period_derivative) + ' s/s'} />
                            <DetailRow label="Spin Frequency" value={formatFrequency(pulsar.frequency_hz)} />
                            <DetailRow label="Dispersion Measure" value={pulsar.dm !== null ? `${pulsar.dm} cm\u207B\u00B3 pc` : 'Unknown'} />
                            <DetailRow label="Flux (1400 MHz)" value={pulsar.flux_1400_mjy !== null ? `${pulsar.flux_1400_mjy} mJy` : 'Unknown'} />
                          </div>

                          <div style={{
                            background: 'var(--bg-secondary)', borderRadius: 12,
                            padding: 16,
                          }}>
                            <h4 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 600, color: '#3b82f6' }}>
                              Derived Physics
                            </h4>
                            <DetailRow label="Characteristic Age" value={pulsar.age_display} />
                            <DetailRow label="Surface B-field" value={pulsar.b_field_display} />
                            <DetailRow label="Spin-down Luminosity" value={pulsar.spin_down_display} />
                            <DetailRow label="Distance" value={pulsar.distance_kpc !== null ? `${pulsar.distance_kpc} kpc` : 'Unknown'} />
                            <DetailRow label="Type" value={TYPE_LABELS[pulsar.type] || pulsar.type} />
                          </div>
                        </div>

                        {/* Death line analysis */}
                        <div style={{
                          marginTop: 12, background: 'var(--bg-secondary)',
                          borderRadius: 12, padding: 16,
                        }}>
                          <h4 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: '#f59e0b' }}>
                            Death Line Analysis
                          </h4>
                          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
                            A pulsar &quot;dies&quot; when B/P&sup2; &lt; 1.7&times;10&sup1;&sup1; G/s&sup2;. Below this threshold, the electric
                            field above the polar cap is insufficient to sustain pair production and
                            coherent radio emission ceases.
                            {pulsar.b_field_gauss !== null && pulsar.period_s !== null && pulsar.period_s > 0 && (
                              <span style={{ display: 'block', marginTop: 6, color: 'var(--text-primary)' }}>
                                B/P&sup2; = {formatScientific(pulsar.b_field_gauss / (pulsar.period_s * pulsar.period_s))} G/s&sup2;
                                {pulsar.above_death_line === true ? ' (above death line - active emitter)' : ' (near or below death line)'}
                              </span>
                            )}
                          </p>
                        </div>

                        {/* GW strain for MSPs */}
                        {pulsar.is_millisecond && pulsar.gw_strain_estimate !== null && (
                          <div style={{
                            marginTop: 12, background: 'rgba(124,58,237,0.08)',
                            border: '1px solid rgba(124,58,237,0.2)',
                            borderRadius: 12, padding: 16,
                          }}>
                            <h4 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: '#7c3aed' }}>
                              Gravitational Wave Strain Estimate
                            </h4>
                            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
                              Assuming ellipticity &epsilon; ~ 10&sup{'{-6}'}, the continuous GW strain is estimated at{' '}
                              <span style={{ color: '#7c3aed', fontWeight: 600, fontFamily: 'monospace' }}>
                                h ~ {pulsar.gw_strain_estimate.toExponential(2)}
                              </span>.
                              Current LIGO sensitivity floor is ~10&sup{'{-24}'} for continuous wave searches.
                              {pulsar.gw_strain_estimate > 1e-26
                                ? ' This pulsar may be detectable by next-generation GW detectors.'
                                : ' This is below current detector sensitivity.'}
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
                <Radio size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
                <div style={{ fontSize: 15 }}>No pulsars match your filters</div>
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
                Data: ATNF Pulsar Catalogue (Manchester et al. 2005)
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
