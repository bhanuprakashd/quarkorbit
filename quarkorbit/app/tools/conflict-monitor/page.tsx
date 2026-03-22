'use client';

import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, AlertTriangle, Flame, Newspaper, Shield, Crosshair, Zap, Users, Flag, Megaphone } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// -- Types --------------------------------------------------------------------

interface ConflictEvent {
  event_date: string;
  event_type: string;
  sub_event_type: string;
  actor1: string;
  actor2: string;
  country: string;
  region: string;
  latitude: number;
  longitude: number;
  fatalities: number;
  notes: string;
}

interface ThermalHotspot {
  latitude: number;
  longitude: number;
  brightness: number;
  confidence: number;
  frp: number;
  acq_date: string;
  acq_time: string;
  satellite: string;
}

interface NewsItem {
  title: string;
  url: string;
  date: string;
  summary: string;
}

interface SourceMeta {
  name: string;
  color: string;
}

interface DashboardResponse {
  conflicts: ConflictEvent[];
  thermal_hotspots: ThermalHotspot[];
  conflict_count: number;
  hotspot_count: number;
  news: Record<string, NewsItem[]>;
  sources: Record<string, SourceMeta>;
  fetched_at: string;
  error?: string;
}

// -- Event type colors --------------------------------------------------------

const EVENT_TYPE_COLORS: Record<string, string> = {
  'Battles': '#dc2626',
  'Explosions/Remote violence': '#ea580c',
  'Violence against civilians': '#be185d',
  'Protests': '#ca8a04',
  'Riots': '#9333ea',
  'Strategic developments': '#2563eb',
};

const EVENT_TYPE_ICONS: Record<string, React.ReactNode> = {
  'Battles': <Crosshair size={12} />,
  'Explosions/Remote violence': <Zap size={12} />,
  'Violence against civilians': <Users size={12} />,
  'Protests': <Megaphone size={12} />,
  'Riots': <Flag size={12} />,
  'Strategic developments': <Shield size={12} />,
};

function getEventColor(eventType: string): string {
  return EVENT_TYPE_COLORS[eventType] ?? '#6b7280';
}

// -- News tab order -----------------------------------------------------------

const NEWS_TABS = ['bbc', 'un_peace', 'aljazeera', 'defensenews'] as const;

// -- Sort options --------------------------------------------------------------

type ConflictSort = 'date' | 'fatalities' | 'country' | 'type';

// -- Page ---------------------------------------------------------------------

export default function ConflictMonitorPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newsTab, setNewsTab] = useState<string>('bbc');
  const [conflictSort, setConflictSort] = useState<ConflictSort>('date');
  const [sortAsc, setSortAsc] = useState(false);

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/conflict-monitor');
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const json = await res.json();
      if (json.error) {
        setError(json.error);
      } else {
        setError(null);
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const timeSinceUpdate = data?.fetched_at
    ? Math.round((Date.now() - new Date(data.fetched_at).getTime()) / 60000)
    : null;

  const sortedConflicts = data?.conflicts ? [...data.conflicts].sort((a, b) => {
    const dir = sortAsc ? 1 : -1;
    switch (conflictSort) {
      case 'date': return dir * (a.event_date ?? '').localeCompare(b.event_date ?? '');
      case 'fatalities': return dir * ((a.fatalities ?? 0) - (b.fatalities ?? 0));
      case 'country': return dir * (a.country ?? '').localeCompare(b.country ?? '');
      case 'type': return dir * (a.event_type ?? '').localeCompare(b.event_type ?? '');
      default: return 0;
    }
  }) : [];

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <AlertTriangle size={40} style={{ opacity: 0.5, marginBottom: '12px' }} />
          <div>Loading conflict monitor data...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)' }}>
      {/* Header */}
      <div style={{
        padding: '12px 20px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: '8px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px',
            background: 'linear-gradient(135deg, #dc2626, #ea580c)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <AlertTriangle size={18} color="#fff" />
          </div>
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Conflict & Strike Monitor</h1>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>
              Live data from ACLED/GDELT, NASA FIRMS, and geopolitical news feeds
            </p>
          </div>
        </div>
        <button
          onClick={() => fetchData(true)}
          disabled={refreshing}
          style={{
            padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border-color)',
            background: 'transparent', color: 'var(--text-secondary)', fontSize: '12px',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
          }}
        >
          <RefreshCw size={12} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          Refresh
        </button>
      </div>

      {/* Stats bar */}
      <div style={{
        display: 'flex', gap: '12px', padding: '12px 20px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)', flexWrap: 'wrap',
      }}>
        <StatCard
          icon={<AlertTriangle size={14} />}
          label="Conflict Events"
          value={data?.conflict_count ?? 0}
          color="#dc2626"
        />
        <StatCard
          icon={<Flame size={14} />}
          label="Thermal Hotspots"
          value={data?.hotspot_count ?? 0}
          color="#ea580c"
        />
        <StatCard
          icon={<Newspaper size={14} />}
          label="News Sources"
          value={Object.keys(data?.sources ?? {}).length}
          color="#2563eb"
        />
        <div style={{
          marginLeft: 'auto', display: 'flex', alignItems: 'center',
          fontSize: '11px', color: 'var(--text-muted)',
        }}>
          {timeSinceUpdate !== null
            ? `Fetched ${timeSinceUpdate}m ago`
            : 'Loading...'}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div style={{
          padding: '10px 20px', background: 'rgba(220,38,38,0.08)',
          borderBottom: '1px solid rgba(220,38,38,0.2)',
          fontSize: '12px', color: '#dc2626',
          display: 'flex', alignItems: 'center', gap: '8px',
        }}>
          <AlertTriangle size={14} />
          {error}
        </div>
      )}

      {/* Main content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
        {/* Section 1: Conflict Events */}
        <SectionHeader title="Conflict Events" icon={<AlertTriangle size={16} />} color="#dc2626" />
        <ConflictSortBar
          sort={conflictSort}
          asc={sortAsc}
          onSortChange={(s) => {
            if (s === conflictSort) {
              setSortAsc(!sortAsc);
            } else {
              setConflictSort(s);
              setSortAsc(false);
            }
          }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '32px' }}>
          {sortedConflicts.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '20px 0' }}>
              No conflict events available. Try refreshing.
            </div>
          ) : (
            sortedConflicts.map((ev, i) => (
              <ConflictRow key={i} event={ev} isMobile={isMobile} />
            ))
          )}
        </div>

        {/* Section 2: Thermal Hotspots */}
        <SectionHeader title="Thermal Hotspots (NASA FIRMS)" icon={<Flame size={16} />} color="#ea580c" />
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(300px, 1fr))',
          gap: '10px', marginBottom: '32px',
        }}>
          {(data?.thermal_hotspots ?? []).length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '20px 0' }}>
              No thermal hotspots available. Try refreshing.
            </div>
          ) : (
            (data?.thermal_hotspots ?? []).slice(0, 20).map((hs, i) => (
              <HotspotCard key={i} hotspot={hs} />
            ))
          )}
        </div>

        {/* Section 3: Geopolitical News */}
        <SectionHeader title="Geopolitical News" icon={<Newspaper size={16} />} color="#2563eb" />
        <div style={{
          display: 'flex', gap: '4px', marginBottom: '16px',
          overflowX: 'auto', paddingBottom: '4px',
        }}>
          {NEWS_TABS.map(tab => {
            const src = data?.sources?.[tab];
            const isActive = newsTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setNewsTab(tab)}
                style={{
                  padding: '8px 14px', borderRadius: '8px', border: 'none',
                  background: isActive ? `${src?.color ?? '#333'}22` : 'var(--bg-card)',
                  color: isActive ? (src?.color ?? 'var(--text-primary)') : 'var(--text-muted)',
                  fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                  fontWeight: isActive ? 600 : 400,
                }}
              >
                {src?.name ?? tab}
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '32px' }}>
          {(data?.news?.[newsTab] ?? []).length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '20px 0' }}>
              No news available from this source. Try refreshing.
            </div>
          ) : (
            (data?.news?.[newsTab] ?? []).map((item, i) => {
              const src = data?.sources?.[newsTab];
              return (
                <a
                  key={i}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    background: 'var(--bg-card)',
                    padding: '16px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    borderLeft: `3px solid ${src?.color ?? '#333'}`,
                    textDecoration: 'none',
                    color: 'inherit',
                    transition: 'background 0.15s',
                  }}
                >
                  <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px', lineHeight: 1.4 }}>
                    {item.title}
                  </div>
                  {item.summary && (
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '6px' }}>
                      {item.summary}
                    </div>
                  )}
                  {item.date && (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{item.date}</div>
                  )}
                </a>
              );
            })
          )}
        </div>
      </div>

      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

// -- Stat card ----------------------------------------------------------------

function StatCard({ icon, label, value, color }: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '8px',
      padding: '8px 14px', borderRadius: '10px',
      background: `${color}10`, border: `1px solid ${color}22`,
    }}>
      <div style={{ color }}>{icon}</div>
      <div>
        <div style={{ fontSize: '16px', fontWeight: 700, color }}>{value}</div>
        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{label}</div>
      </div>
    </div>
  );
}

// -- Section header -----------------------------------------------------------

function SectionHeader({ title, icon, color }: {
  title: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '8px',
      marginBottom: '12px', paddingBottom: '8px',
      borderBottom: `2px solid ${color}33`,
    }}>
      <div style={{ color }}>{icon}</div>
      <h2 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color }}>{title}</h2>
    </div>
  );
}

// -- Conflict sort bar --------------------------------------------------------

function ConflictSortBar({ sort, asc, onSortChange }: {
  sort: ConflictSort;
  asc: boolean;
  onSortChange: (s: ConflictSort) => void;
}) {
  const opts: { id: ConflictSort; label: string }[] = [
    { id: 'date', label: 'Date' },
    { id: 'type', label: 'Type' },
    { id: 'country', label: 'Country' },
    { id: 'fatalities', label: 'Fatalities' },
  ];
  return (
    <div style={{
      display: 'flex', gap: '4px', marginBottom: '12px', flexWrap: 'wrap',
    }}>
      <span style={{ fontSize: '11px', color: 'var(--text-muted)', alignSelf: 'center', marginRight: '4px' }}>
        Sort:
      </span>
      {opts.map(o => (
        <button
          key={o.id}
          onClick={() => onSortChange(o.id)}
          style={{
            padding: '4px 10px', borderRadius: '6px', border: 'none',
            background: sort === o.id ? 'var(--bg-card)' : 'transparent',
            color: sort === o.id ? 'var(--text-primary)' : 'var(--text-muted)',
            fontSize: '11px', cursor: 'pointer',
            fontWeight: sort === o.id ? 600 : 400,
          }}
        >
          {o.label} {sort === o.id ? (asc ? '\u2191' : '\u2193') : ''}
        </button>
      ))}
    </div>
  );
}

// -- Conflict row -------------------------------------------------------------

function ConflictRow({ event, isMobile }: { event: ConflictEvent; isMobile: boolean }) {
  const eventType = event.event_type ?? 'Unknown';
  const color = getEventColor(eventType);
  const icon = EVENT_TYPE_ICONS[eventType] ?? <AlertTriangle size={12} />;

  return (
    <div style={{
      background: 'var(--bg-card)',
      padding: isMobile ? '12px' : '12px 16px',
      borderRadius: '10px',
      border: '1px solid var(--border-color)',
      borderLeft: `3px solid ${color}`,
      display: isMobile ? 'block' : 'flex',
      alignItems: 'center',
      gap: '12px',
    }}>
      {/* Date */}
      <div style={{
        fontSize: '11px', color: 'var(--text-muted)',
        minWidth: '80px', flexShrink: 0,
        marginBottom: isMobile ? '6px' : 0,
      }}>
        {event.event_date ?? ''}
      </div>

      {/* Event type badge */}
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: '4px',
        padding: '2px 8px', borderRadius: '10px',
        background: `${color}15`, color,
        fontSize: '10px', fontWeight: 600,
        flexShrink: 0, whiteSpace: 'nowrap',
        marginBottom: isMobile ? '6px' : 0,
      }}>
        {icon} {eventType}
      </div>

      {/* Country */}
      <div style={{
        fontSize: '12px', fontWeight: 600, minWidth: '100px', flexShrink: 0,
        marginBottom: isMobile ? '4px' : 0,
      }}>
        {event.country ?? ''}
      </div>

      {/* Actors / Notes */}
      <div style={{
        fontSize: '12px', color: 'var(--text-secondary)',
        flex: 1, overflow: 'hidden', textOverflow: 'ellipsis',
        whiteSpace: isMobile ? 'normal' : 'nowrap',
        marginBottom: isMobile ? '4px' : 0,
      }}>
        {event.actor1 ? `${event.actor1}${event.actor2 ? ` vs ${event.actor2}` : ''}` : (event.notes ?? '')}
      </div>

      {/* Fatalities */}
      {(event.fatalities ?? 0) > 0 && (
        <div style={{
          fontSize: '11px', fontWeight: 700,
          color: '#dc2626',
          padding: '2px 8px', borderRadius: '8px',
          background: 'rgba(220,38,38,0.1)',
          flexShrink: 0,
        }}>
          {event.fatalities} fatal
        </div>
      )}
    </div>
  );
}

// -- Hotspot card -------------------------------------------------------------

function HotspotCard({ hotspot }: { hotspot: ThermalHotspot }) {
  const frp = hotspot.frp ?? 0;
  const brightness = hotspot.brightness ?? 0;
  const lat = hotspot.latitude ?? 0;
  const lon = hotspot.longitude ?? 0;
  const confidence = hotspot.confidence ?? 0;
  const intensity = Math.min(frp / 100, 1);
  const barColor = intensity > 0.6 ? '#dc2626' : intensity > 0.3 ? '#ea580c' : '#ca8a04';

  return (
    <div style={{
      background: 'var(--bg-card)',
      padding: '14px',
      borderRadius: '12px',
      border: '1px solid var(--border-color)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Flame size={14} style={{ color: barColor }} />
          <span style={{ fontSize: '12px', fontWeight: 600 }}>
            {lat.toFixed(2)}, {lon.toFixed(2)}
          </span>
        </div>
        <span style={{
          fontSize: '10px', padding: '2px 8px', borderRadius: '10px',
          background: confidence >= 90 ? 'rgba(220,38,38,0.1)' : 'rgba(234,88,12,0.1)',
          color: confidence >= 90 ? '#dc2626' : '#ea580c',
          fontWeight: 600,
        }}>
          {confidence}% conf
        </span>
      </div>

      <div style={{ display: 'flex', gap: '16px', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
        <span>Brightness: {brightness.toFixed(1)}</span>
        <span>FRP: {frp.toFixed(1)} MW</span>
        <span>{hotspot.satellite ?? ''}</span>
      </div>

      <div style={{ display: 'flex', gap: '8px', fontSize: '10px', color: 'var(--text-muted)' }}>
        <span>{hotspot.acq_date ?? ''}</span>
        <span>{hotspot.acq_time ? `${hotspot.acq_time.slice(0, 2)}:${hotspot.acq_time.slice(2)}` : ''} UTC</span>
      </div>

      {/* FRP intensity bar */}
      <div style={{ height: '4px', background: 'var(--bg-tertiary)', borderRadius: '2px', marginTop: '8px', overflow: 'hidden' }}>
        <div style={{
          height: '100%', borderRadius: '2px',
          background: barColor,
          width: `${Math.max(intensity * 100, 5)}%`,
          transition: 'width 0.3s',
        }} />
      </div>
    </div>
  );
}
