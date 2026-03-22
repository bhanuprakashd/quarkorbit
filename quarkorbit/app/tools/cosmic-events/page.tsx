'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Loader2, ExternalLink, RefreshCw, Zap, Sun, Orbit, Radio, AlertTriangle, Star } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface CosmicEvent {
  id: string;
  category: string;
  title: string;
  date: string;
  url: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  details: Record<string, unknown>;
  source: string;
}

interface CosmicEventsResponse {
  events: CosmicEvent[];
  total: number;
  sources: Record<string, number>;
  severity_summary: Record<string, number>;
  category_summary: Record<string, number>;
  cached_at: string;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#eab308',
  low: '#22c55e',
};

const CATEGORY_FILTERS: { label: string; value: string; icon: React.ReactNode }[] = [
  { label: 'All', value: 'all', icon: <Star size={14} /> },
  { label: 'Gravitational Waves', value: 'gravitational_wave', icon: <Radio size={14} /> },
  { label: 'Solar', value: 'solar', icon: <Sun size={14} /> },
  { label: 'NEO', value: 'neo', icon: <Orbit size={14} /> },
  { label: 'Transients', value: 'transients', icon: <Zap size={14} /> },
];

const SOLAR_CATEGORIES = new Set(['solar_flare', 'cme', 'geomagnetic_storm']);
const NEO_CATEGORIES = new Set(['neo_approach']);
const TRANSIENT_CATEGORIES = new Set(['supernova', 'fast_radio_burst', 'gamma_ray_burst', 'nova', 'tidal_disruption', 'transient']);

function getCategoryIcon(category: string) {
  if (category === 'gravitational_wave') return <Radio size={12} />;
  if (SOLAR_CATEGORIES.has(category)) return <Sun size={12} />;
  if (NEO_CATEGORIES.has(category)) return <Orbit size={12} />;
  if (TRANSIENT_CATEGORIES.has(category)) return <Zap size={12} />;
  return <Star size={12} />;
}

function getCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    gravitational_wave: 'Gravitational Wave',
    solar_flare: 'Solar Flare',
    cme: 'CME',
    geomagnetic_storm: 'Geomagnetic Storm',
    neo_approach: 'NEO Approach',
    supernova: 'Supernova',
    fast_radio_burst: 'Fast Radio Burst',
    gamma_ray_burst: 'Gamma-Ray Burst',
    nova: 'Nova',
    tidal_disruption: 'Tidal Disruption',
    transient: 'Transient',
  };
  return labels[category] ?? category.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return dateStr;
  }
}

function renderDetails(event: CosmicEvent) {
  const { category, details } = event;
  if (!details || Object.keys(details).length === 0) return null;

  const items: { label: string; value: string }[] = [];

  if (category === 'geomagnetic_storm') {
    if (details.kp_index != null) items.push({ label: 'Kp Index', value: String(details.kp_index) });
    if (details.scale) items.push({ label: 'Scale', value: String(details.scale) });
  } else if (category === 'neo_approach') {
    if (details.miss_distance_km != null) items.push({ label: 'Miss Distance', value: `${Number(details.miss_distance_km).toLocaleString()} km` });
    if (details.miss_distance_ld != null) items.push({ label: 'Lunar Distance', value: `${details.miss_distance_ld} LD` });
    if (details.diameter_m != null) items.push({ label: 'Diameter', value: `${details.diameter_m} m` });
    if (details.velocity_km_s != null) items.push({ label: 'Velocity', value: `${details.velocity_km_s} km/s` });
    if (details.is_potentially_hazardous) items.push({ label: 'Hazardous', value: 'Yes' });
  } else if (category === 'solar_flare') {
    if (details.class_type) items.push({ label: 'Class', value: String(details.class_type) });
    if (details.peak_time) items.push({ label: 'Peak', value: String(details.peak_time) });
    if (details.source_location) items.push({ label: 'Location', value: String(details.source_location) });
  } else if (category === 'cme') {
    if (details.speed_km_s != null) items.push({ label: 'Speed', value: `${details.speed_km_s} km/s` });
    if (details.angular_width != null) items.push({ label: 'Angular Width', value: `${details.angular_width}°` });
    if (details.is_earth_directed) items.push({ label: 'Earth-Directed', value: 'Yes' });
  } else if (category === 'gravitational_wave') {
    if (details.signal_type) items.push({ label: 'Type', value: String(details.signal_type) });
    if (details.far != null) items.push({ label: 'FAR', value: String(details.far) });
    if (details.distance_mpc != null) items.push({ label: 'Distance', value: `${details.distance_mpc} Mpc` });
    if (details.detectors) items.push({ label: 'Detectors', value: String(details.detectors) });
  } else if (category === 'gamma_ray_burst') {
    if (details.duration_s != null) items.push({ label: 'Duration', value: `${details.duration_s}s` });
    if (details.ra != null && details.dec != null) items.push({ label: 'Position', value: `RA ${details.ra}, Dec ${details.dec}` });
  } else {
    // Generic details rendering
    Object.entries(details).slice(0, 4).forEach(([key, val]) => {
      if (val != null && val !== '') {
        items.push({ label: key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), value: String(val) });
      }
    });
  }

  if (items.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
      {items.map((item, i) => (
        <div key={i} style={{
          background: 'var(--bg-secondary)',
          borderRadius: '6px',
          padding: '4px 10px',
          fontSize: '11px',
        }}>
          <span style={{ color: 'var(--text-muted)' }}>{item.label}: </span>
          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{item.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function CosmicEventsPage() {
  const isMobile = useIsMobile();
  const [events, setEvents] = useState<CosmicEvent[]>([]);
  const [severitySummary, setSeveritySummary] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchEvents = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/cosmic-events');
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data: CosmicEventsResponse = await res.json();
      if ((data as unknown as { error: string }).error) {
        setError((data as unknown as { error: string }).error);
      } else {
        setEvents(data.events ?? []);
        setTotal(data.total ?? 0);
        setSeveritySummary(data.severity_summary ?? {});
        setCachedAt(data.cached_at ?? null);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
    const interval = setInterval(() => fetchEvents(true), 30 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchEvents]);

  const filteredEvents = useMemo(() => {
    if (categoryFilter === 'all') return events;
    if (categoryFilter === 'solar') return events.filter(e => SOLAR_CATEGORIES.has(e.category));
    if (categoryFilter === 'neo') return events.filter(e => NEO_CATEGORIES.has(e.category));
    if (categoryFilter === 'transients') return events.filter(e => TRANSIENT_CATEGORIES.has(e.category));
    return events.filter(e => e.category === categoryFilter);
  }, [events, categoryFilter]);

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: '#ef4444' }} />
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444', gap: '16px' }}>
        <AlertTriangle size={32} />
        <div style={{ fontSize: '14px' }}>Error: {error}</div>
        <button
          onClick={() => fetchEvents()}
          style={{
            padding: '8px 20px', borderRadius: '8px', border: '1px solid #ef4444',
            background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '13px',
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 24px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '14px',
            background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Zap size={24} color="#ef4444" />
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: isMobile ? '18px' : '22px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Cosmic Event Detector
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
              Live alerts from LIGO, NASA, and astronomical networks
            </p>
          </div>
          <button
            onClick={() => fetchEvents(true)}
            disabled={refreshing}
            style={{
              padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)',
              background: 'var(--bg-card)', color: 'var(--text-muted)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
            title="Refresh events"
          >
            <RefreshCw size={16} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          </button>
        </div>

        {/* Summary Bar */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr 1fr',
          gap: '10px', marginBottom: '20px',
        }}>
          <div style={{
            background: 'var(--bg-card)', borderRadius: '12px', padding: '14px 16px',
            border: '1px solid var(--border-color)', textAlign: 'center',
          }}>
            <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)' }}>{total}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Total Events</div>
          </div>
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)', borderRadius: '12px', padding: '14px 16px',
            border: '1px solid rgba(239, 68, 68, 0.2)', textAlign: 'center',
          }}>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#ef4444' }}>{severitySummary.critical ?? 0}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Critical</div>
          </div>
          <div style={{
            background: 'rgba(245, 158, 11, 0.08)', borderRadius: '12px', padding: '14px 16px',
            border: '1px solid rgba(245, 158, 11, 0.2)', textAlign: 'center',
          }}>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#f59e0b' }}>{severitySummary.high ?? 0}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>High</div>
          </div>
          <div style={{
            background: 'rgba(234, 179, 8, 0.08)', borderRadius: '12px', padding: '14px 16px',
            border: '1px solid rgba(234, 179, 8, 0.2)', textAlign: 'center',
          }}>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#eab308' }}>{severitySummary.medium ?? 0}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Medium</div>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div style={{
          display: 'flex', gap: '8px', marginBottom: '20px',
          overflowX: 'auto', paddingBottom: '4px',
          msOverflowStyle: 'none', scrollbarWidth: 'none',
        }}>
          {CATEGORY_FILTERS.map(f => (
            <button
              key={f.value}
              onClick={() => setCategoryFilter(f.value)}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '7px 14px', borderRadius: '20px', border: 'none',
                background: categoryFilter === f.value ? '#ef4444' : 'var(--bg-card)',
                color: categoryFilter === f.value ? '#fff' : 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                fontWeight: categoryFilter === f.value ? 600 : 400,
                transition: 'all 0.2s',
              }}
            >
              {f.icon}
              {f.label}
            </button>
          ))}
        </div>

        {/* Event List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {filteredEvents.length === 0 && (
            <div style={{
              textAlign: 'center', padding: '48px 16px',
              color: 'var(--text-muted)', fontSize: '14px',
            }}>
              No events found for this category.
            </div>
          )}

          {filteredEvents.map(event => {
            const sevColor = SEVERITY_COLORS[event.severity] ?? '#22c55e';
            return (
              <div
                key={event.id}
                style={{
                  background: 'var(--bg-card)',
                  borderRadius: '12px',
                  border: '1px solid var(--border-color)',
                  padding: isMobile ? '14px 14px' : '16px 20px',
                  transition: 'border-color 0.2s',
                }}
              >
                {/* Top row: severity dot + title + date + source */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  {/* Severity dot */}
                  <div style={{
                    width: '10px', height: '10px', borderRadius: '50%',
                    background: sevColor,
                    boxShadow: `0 0 8px ${sevColor}60`,
                    marginTop: '5px', flexShrink: 0,
                  }} />

                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* Title row */}
                    <div style={{
                      display: 'flex', alignItems: isMobile ? 'flex-start' : 'center',
                      flexDirection: isMobile ? 'column' : 'row',
                      gap: isMobile ? '6px' : '10px', marginBottom: '6px',
                    }}>
                      <span style={{
                        fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)',
                        lineHeight: 1.3,
                      }}>
                        {event.title}
                      </span>

                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0, flexWrap: 'wrap' }}>
                        {/* Category badge */}
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                          fontSize: '10px', fontWeight: 600, padding: '2px 8px',
                          borderRadius: '10px', background: 'var(--bg-secondary)',
                          color: 'var(--text-muted)', textTransform: 'uppercase',
                          letterSpacing: '0.3px',
                        }}>
                          {getCategoryIcon(event.category)}
                          {getCategoryLabel(event.category)}
                        </span>

                        {/* Severity badge */}
                        <span style={{
                          fontSize: '10px', fontWeight: 700, padding: '2px 8px',
                          borderRadius: '10px',
                          background: sevColor + '20', color: sevColor,
                          textTransform: 'uppercase',
                        }}>
                          {event.severity}
                        </span>
                      </div>
                    </div>

                    {/* Date and source */}
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '12px',
                      fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px',
                    }}>
                      <span>{formatDate(event.date)}</span>
                      <span style={{
                        padding: '1px 6px', borderRadius: '4px',
                        background: 'var(--bg-secondary)', fontSize: '10px',
                      }}>
                        {event.source}
                      </span>
                    </div>

                    {/* Details */}
                    {renderDetails(event)}

                    {/* Source link */}
                    {event.url && (
                      <a
                        href={event.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                          marginTop: '10px', fontSize: '11px', color: '#ef4444',
                          textDecoration: 'none',
                        }}
                      >
                        View source <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer: cached time */}
        {cachedAt && (
          <div style={{
            textAlign: 'center', padding: '24px 0 16px',
            fontSize: '11px', color: 'var(--text-muted)',
          }}>
            Last updated: {formatDate(cachedAt)}
          </div>
        )}
      </div>

      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
