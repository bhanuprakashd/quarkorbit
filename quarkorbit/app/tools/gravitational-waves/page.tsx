'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Activity, Search, Filter, ChevronDown, ChevronUp, Waves, Clock, Zap, Star } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────────

interface GWEvent {
  name: string;
  type: string;
  catalog: string;
  gps_time: number | null;
  date_utc: string | null;
  mass_1: number | null;
  mass_2: number | null;
  total_mass: number | null;
  final_mass: number | null;
  chirp_mass: number | null;
  distance_mpc: number | null;
  redshift: number | null;
  chi_eff: number | null;
  snr: number | null;
  narrative: string;
  mass_1_upper: number | null;
  mass_1_lower: number | null;
  mass_2_upper: number | null;
  mass_2_lower: number | null;
  distance_upper: number | null;
  distance_lower: number | null;
}

interface Stats {
  total_events: number;
  by_type: Record<string, number>;
  mass_range: { min: number; max: number; median: number };
  distance_range: { min_mpc: number; max_mpc: number };
  catalogs: string[];
}

interface GWResponse {
  events: GWEvent[];
  stats: Stats;
  cached_at: string;
  error?: string;
}

type EventType = 'all' | 'BBH' | 'BNS' | 'NSBH';
type SortField = 'date' | 'mass' | 'distance' | 'snr';

const TYPE_COLORS: Record<string, string> = {
  BBH: '#7c3aed',
  BNS: '#06b6d4',
  NSBH: '#f59e0b',
  Unknown: '#6b7280',
};

const TYPE_LABELS: Record<string, string> = {
  BBH: 'Binary Black Hole',
  BNS: 'Binary Neutron Star',
  NSBH: 'Neutron Star + Black Hole',
  Unknown: 'Unknown',
};

// ── Main Component ───────────────────────────────────────────────────────

export default function GravitationalWavesPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<GWResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<EventType>('all');
  const [sort, setSort] = useState<SortField>('date');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<string | null>(null);
  const [showScatter, setShowScatter] = useState(true);

  useEffect(() => {
    fetch('/api/gravitational-waves')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: GWResponse) => {
        setData(json);
        setError(json.error || null);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    if (!data?.events) return [];
    let events = data.events;
    if (filter !== 'all') events = events.filter(e => e.type === filter);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      events = events.filter(e => e.name.toLowerCase().includes(q) || e.catalog.toLowerCase().includes(q));
    }
    events = [...events].sort((a, b) => {
      switch (sort) {
        case 'mass': return (b.total_mass || 0) - (a.total_mass || 0);
        case 'distance': return (b.distance_mpc || 0) - (a.distance_mpc || 0);
        case 'snr': return (b.snr || 0) - (a.snr || 0);
        default: return (b.gps_time || 0) - (a.gps_time || 0);
      }
    });
    return events;
  }, [data, filter, sort, searchQuery]);

  const selected = useMemo(() =>
    filtered.find(e => e.name === selectedEvent) || null,
  [filtered, selectedEvent]);

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <Activity size={40} style={{ opacity: 0.4, marginBottom: 12 }} />
          <div>Listening to the cosmos...</div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', paddingTop: '100px' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: isMobile ? '16px' : '28px 24px' }}>
        {/* Header */}
        <header style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12,
              background: 'linear-gradient(135deg, #7c3aed, #2563eb)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Waves size={24} color="#fff" />
            </div>
            <div>
              <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>
                Gravitational Wave Explorer
              </h1>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                {data?.stats.total_events || 0} detected mergers from LIGO/Virgo/KAGRA
              </p>
            </div>
          </div>
        </header>

        {error && (
          <div style={{
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: 12, padding: '12px 16px', marginBottom: 20,
            color: '#f87171', fontSize: 13,
          }}>
            {error}
          </div>
        )}

        {data && (
          <>
            {/* Stats Row */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
              gap: 10, marginBottom: 20,
            }}>
              <StatCard label="Total Events" value={data.stats.total_events.toString()} icon={<Activity size={16} />} color="#7c3aed" />
              <StatCard label="BBH Mergers" value={(data.stats.by_type.BBH || 0).toString()} icon={<Star size={16} />} color={TYPE_COLORS.BBH} />
              <StatCard label="BNS Mergers" value={(data.stats.by_type.BNS || 0).toString()} icon={<Zap size={16} />} color={TYPE_COLORS.BNS} />
              <StatCard label="NSBH Mergers" value={(data.stats.by_type.NSBH || 0).toString()} icon={<Waves size={16} />} color={TYPE_COLORS.NSBH} />
              <StatCard label="Max Distance" value={`${(data.stats.distance_range.max_mpc || 0).toLocaleString()} Mpc`} icon={<Clock size={16} />} color="#22c55e" />
            </div>

            {/* Mass Scatter Plot */}
            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-color)',
              borderRadius: 16, marginBottom: 20, overflow: 'hidden',
            }}>
              <button
                onClick={() => setShowScatter(!showScatter)}
                style={{
                  width: '100%', padding: '14px 20px', border: 'none',
                  background: 'transparent', color: 'var(--text-primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  cursor: 'pointer', fontSize: 14, fontWeight: 600,
                }}
              >
                <span>Component Mass Plot ({filtered.filter(e => e.mass_1 && e.mass_2).length} events)</span>
                {showScatter ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showScatter && (
                <div style={{ padding: '0 20px 20px' }}>
                  <MassScatterPlot events={filtered} isMobile={isMobile} onSelect={setSelectedEvent} selectedName={selectedEvent} />
                </div>
              )}
            </div>

            {/* Filter & Search Bar */}
            <div style={{
              display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center',
            }}>
              {/* Type filter */}
              {(['all', 'BBH', 'BNS', 'NSBH'] as EventType[]).map(t => (
                <button
                  key={t}
                  onClick={() => setFilter(t)}
                  style={{
                    padding: '6px 14px', borderRadius: 8, border: 'none',
                    background: filter === t ? (t === 'all' ? 'rgba(124,58,237,0.15)' : `${TYPE_COLORS[t]}22`) : 'var(--bg-card)',
                    color: filter === t ? (t === 'all' ? '#7c3aed' : TYPE_COLORS[t]) : 'var(--text-muted)',
                    fontSize: 12, fontWeight: filter === t ? 600 : 400, cursor: 'pointer',
                  }}
                >
                  {t === 'all' ? 'All' : t}
                  {t !== 'all' && data.stats.by_type[t] ? ` (${data.stats.by_type[t]})` : ''}
                </button>
              ))}

              <div style={{ flex: 1 }} />

              {/* Search */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                borderRadius: 8, padding: '6px 12px', minWidth: 180,
              }}>
                <Search size={14} color="var(--text-muted)" />
                <input
                  placeholder="Search events..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{
                    border: 'none', background: 'transparent',
                    color: 'var(--text-primary)', fontSize: 12, outline: 'none', width: '100%',
                  }}
                />
              </div>

              {/* Sort */}
              <select
                value={sort}
                onChange={e => setSort(e.target.value as SortField)}
                style={{
                  padding: '6px 10px', borderRadius: 8,
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-card)', color: 'var(--text-primary)',
                  fontSize: 12, cursor: 'pointer',
                }}
              >
                <option value="date">Newest First</option>
                <option value="mass">Heaviest First</option>
                <option value="distance">Farthest First</option>
                <option value="snr">Loudest First</option>
              </select>
            </div>

            {/* Event List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filtered.length === 0 && (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  No events match your filters.
                </div>
              )}
              {filtered.slice(0, 50).map(ev => (
                <EventCard
                  key={ev.name}
                  event={ev}
                  isSelected={selectedEvent === ev.name}
                  onSelect={() => setSelectedEvent(selectedEvent === ev.name ? null : ev.name)}
                  isMobile={isMobile}
                />
              ))}
              {filtered.length > 50 && (
                <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                  Showing 50 of {filtered.length} events. Use search or filters to narrow down.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Stat Card ────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color }: { label: string; value: string; icon: React.ReactNode; color: string }) {
  return (
    <div style={{
      background: 'var(--bg-card)', border: '1px solid var(--border-color)',
      borderRadius: 12, padding: '14px 16px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color, marginBottom: 6 }}>
        {icon}
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

// ── Mass Scatter Plot ────────────────────────────────────────────────────

function MassScatterPlot({ events, isMobile, onSelect, selectedName }: {
  events: GWEvent[];
  isMobile: boolean;
  onSelect: (name: string) => void;
  selectedName: string | null;
}) {
  const W = isMobile ? 340 : 800;
  const H = isMobile ? 240 : 350;
  const PAD = { top: 20, right: 20, bottom: 40, left: 50 };

  const plotEvents = events.filter(e => e.mass_1 != null && e.mass_2 != null);
  const maxMass = Math.max(10, ...plotEvents.map(e => Math.max(e.mass_1!, e.mass_2!))) * 1.1;

  const xScale = (v: number) => PAD.left + (v / maxMass) * (W - PAD.left - PAD.right);
  const yScale = (v: number) => H - PAD.bottom - (v / maxMass) * (H - PAD.top - PAD.bottom);

  // Grid lines
  const ticks = [0, 20, 40, 60, 80, 100, 150].filter(t => t <= maxMass);

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={W} height={H} style={{ display: 'block', margin: '0 auto' }}>
        {/* Grid */}
        {ticks.map(t => (
          <g key={t}>
            <line x1={xScale(t)} y1={PAD.top} x2={xScale(t)} y2={H - PAD.bottom} stroke="var(--border-color)" strokeWidth={0.5} />
            <line x1={PAD.left} y1={yScale(t)} x2={W - PAD.right} y2={yScale(t)} stroke="var(--border-color)" strokeWidth={0.5} />
            <text x={xScale(t)} y={H - PAD.bottom + 14} textAnchor="middle" fill="var(--text-muted)" fontSize={9}>{t}</text>
            <text x={PAD.left - 6} y={yScale(t) + 3} textAnchor="end" fill="var(--text-muted)" fontSize={9}>{t}</text>
          </g>
        ))}

        {/* Equal mass line */}
        <line x1={xScale(0)} y1={yScale(0)} x2={xScale(maxMass)} y2={yScale(maxMass)} stroke="var(--text-muted)" strokeWidth={0.5} strokeDasharray="4,4" opacity={0.4} />

        {/* NS threshold lines */}
        <line x1={xScale(3)} y1={PAD.top} x2={xScale(3)} y2={H - PAD.bottom} stroke="#06b6d4" strokeWidth={0.5} strokeDasharray="3,3" opacity={0.3} />
        <line x1={PAD.left} y1={yScale(3)} x2={W - PAD.right} y2={yScale(3)} stroke="#06b6d4" strokeWidth={0.5} strokeDasharray="3,3" opacity={0.3} />

        {/* Data points */}
        {plotEvents.map(ev => {
          const cx = xScale(ev.mass_1!);
          const cy = yScale(ev.mass_2!);
          const color = TYPE_COLORS[ev.type] || TYPE_COLORS.Unknown;
          const isSelected = ev.name === selectedName;
          const r = isSelected ? 6 : ev.snr && ev.snr > 20 ? 4.5 : 3.5;
          return (
            <g key={ev.name} onClick={() => onSelect(ev.name)} style={{ cursor: 'pointer' }}>
              {isSelected && <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke={color} strokeWidth={1.5} opacity={0.5} />}
              <circle
                cx={cx} cy={cy} r={r}
                fill={color}
                opacity={isSelected ? 1 : 0.7}
                stroke={isSelected ? '#fff' : 'none'}
                strokeWidth={1}
              />
              <title>{ev.name}: {ev.mass_1} + {ev.mass_2} M☉</title>
            </g>
          );
        })}

        {/* Axis labels */}
        <text x={W / 2} y={H - 4} textAnchor="middle" fill="var(--text-muted)" fontSize={11}>
          Primary Mass (M☉)
        </text>
        <text x={14} y={H / 2} textAnchor="middle" fill="var(--text-muted)" fontSize={11} transform={`rotate(-90, 14, ${H / 2})`}>
          Secondary Mass (M☉)
        </text>
      </svg>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 8, fontSize: 11 }}>
        {Object.entries(TYPE_COLORS).filter(([k]) => k !== 'Unknown').map(([type, color]) => (
          <span key={type} style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
            {type}
          </span>
        ))}
        <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 16, borderTop: '1px dashed #06b6d4', display: 'inline-block' }} />
          NS limit (3 M☉)
        </span>
      </div>
    </div>
  );
}

// ── Event Card ───────────────────────────────────────────────────────────

function EventCard({ event, isSelected, onSelect, isMobile }: {
  event: GWEvent;
  isSelected: boolean;
  onSelect: () => void;
  isMobile: boolean;
}) {
  const color = TYPE_COLORS[event.type] || TYPE_COLORS.Unknown;

  return (
    <div
      onClick={onSelect}
      style={{
        background: 'var(--bg-card)',
        border: isSelected ? `2px solid ${color}` : '1px solid var(--border-color)',
        borderRadius: 14,
        cursor: 'pointer',
        transition: 'all 0.15s',
        overflow: 'hidden',
      }}
    >
      {/* Summary row */}
      <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {/* Type badge */}
        <span style={{
          padding: '3px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600,
          background: `${color}18`, color,
        }}>
          {event.type}
        </span>

        {/* Name */}
        <span style={{ fontSize: 15, fontWeight: 600, minWidth: 120 }}>{event.name}</span>

        {/* Key stats inline */}
        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
          {event.mass_1 != null && event.mass_2 != null && (
            <span>{event.mass_1} + {event.mass_2} M☉</span>
          )}
          {event.distance_mpc != null && (
            <span>{event.distance_mpc.toLocaleString()} Mpc</span>
          )}
          {event.snr != null && (
            <span>SNR {event.snr}</span>
          )}
          {event.date_utc && (
            <span>{event.date_utc.split(' ')[0]}</span>
          )}
        </div>

        <div style={{ flex: 1 }} />
        {isSelected ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
      </div>

      {/* Expanded detail */}
      {isSelected && (
        <div style={{ borderTop: '1px solid var(--border-color)', padding: '18px 20px' }}>
          {/* Narrative */}
          <div style={{
            background: `${color}08`, borderLeft: `3px solid ${color}`,
            borderRadius: '0 10px 10px 0', padding: '14px 16px',
            fontSize: 13, lineHeight: 1.7, color: 'var(--text-secondary)',
            marginBottom: 18,
          }}>
            {event.narrative}
          </div>

          {/* Detail grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
            gap: 10,
          }}>
            <DetailCell label="Primary Mass" value={event.mass_1 != null ? `${event.mass_1} M☉` : '—'} sub={event.mass_1_upper != null ? `+${event.mass_1_upper} / ${event.mass_1_lower}` : undefined} />
            <DetailCell label="Secondary Mass" value={event.mass_2 != null ? `${event.mass_2} M☉` : '—'} sub={event.mass_2_upper != null ? `+${event.mass_2_upper} / ${event.mass_2_lower}` : undefined} />
            <DetailCell label="Final Mass" value={event.final_mass != null ? `${event.final_mass} M☉` : '—'} />
            <DetailCell label="Chirp Mass" value={event.chirp_mass != null ? `${event.chirp_mass} M☉` : '—'} />
            <DetailCell label="Distance" value={event.distance_mpc != null ? `${event.distance_mpc.toLocaleString()} Mpc` : '—'} sub={event.distance_mpc ? `${(event.distance_mpc * 3.26).toFixed(1)}M ly` : undefined} />
            <DetailCell label="Redshift" value={event.redshift != null ? `z = ${event.redshift}` : '—'} />
            <DetailCell label="Effective Spin" value={event.chi_eff != null ? event.chi_eff.toString() : '—'} />
            <DetailCell label="Network SNR" value={event.snr != null ? event.snr.toString() : '—'} />
            <DetailCell label="Detection Date" value={event.date_utc || '—'} />
            <DetailCell label="Catalog" value={event.catalog || '—'} />
            <DetailCell label="Merger Type" value={TYPE_LABELS[event.type] || event.type} />
            {event.mass_1 != null && event.mass_2 != null && event.final_mass != null && (
              <DetailCell
                label="Energy Radiated"
                value={`${(event.mass_1 + event.mass_2 - event.final_mass).toFixed(1)} M☉`}
                sub="as gravitational waves"
              />
            )}
          </div>

          {/* Mass visualization bar */}
          {event.mass_1 != null && event.mass_2 != null && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>Mass Ratio</div>
              <div style={{ display: 'flex', height: 20, borderRadius: 6, overflow: 'hidden', gap: 2 }}>
                <div style={{
                  flex: event.mass_1,
                  background: color,
                  borderRadius: '6px 0 0 6px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10, color: '#fff', fontWeight: 600,
                }}>
                  {event.mass_1} M☉
                </div>
                <div style={{
                  flex: event.mass_2,
                  background: `${color}88`,
                  borderRadius: '0 6px 6px 0',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10, color: '#fff', fontWeight: 600,
                }}>
                  {event.mass_2} M☉
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DetailCell({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{
      background: 'var(--bg-secondary)', borderRadius: 8, padding: '10px 12px',
    }}>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 600 }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
    </div>
  );
}
