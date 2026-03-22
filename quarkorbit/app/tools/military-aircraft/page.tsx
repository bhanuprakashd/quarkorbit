'use client';

import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Shield, Plane, Newspaper } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// -- Types ------------------------------------------------------------------

interface Aircraft {
  icao24: string;
  callsign: string;
  origin_country: string;
  longitude: number | null;
  latitude: number | null;
  altitude_m: number | null;
  velocity_ms: number | null;
  heading: number | null;
  on_ground: boolean;
  military_category: string;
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
  aircraft: Aircraft[];
  aircraft_count: number;
  news: Record<string, NewsItem[]>;
  sources: Record<string, SourceMeta>;
  fetched_at: string;
  error?: string;
}

// -- Helpers ----------------------------------------------------------------

const COUNTRY_FLAGS: Record<string, string> = {
  'United States': '\u{1F1FA}\u{1F1F8}',
  'United Kingdom': '\u{1F1EC}\u{1F1E7}',
  'France': '\u{1F1EB}\u{1F1F7}',
  'Germany': '\u{1F1E9}\u{1F1EA}',
  'Italy': '\u{1F1EE}\u{1F1F9}',
  'India': '\u{1F1EE}\u{1F1F3}',
  'Canada': '\u{1F1E8}\u{1F1E6}',
  'Australia': '\u{1F1E6}\u{1F1FA}',
};

function metresToFeet(m: number | null): string {
  if (m === null || m === undefined) return '--';
  return Math.round(m * 3.28084).toLocaleString();
}

function msToKnots(ms: number | null): string {
  if (ms === null || ms === undefined) return '--';
  return Math.round(ms * 1.94384).toLocaleString();
}

function headingStr(deg: number | null): string {
  if (deg === null || deg === undefined) return '--';
  return `${Math.round(deg)}\u00B0`;
}

const NEWS_TAB_ORDER = ['breaking_defense', 'war_zone', 'defense_news', 'defense_one'] as const;

// -- Page -------------------------------------------------------------------

export default function MilitaryAircraftPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeNewsTab, setActiveNewsTab] = useState<string>('breaking_defense');

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/military-aircraft');
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const json: DashboardResponse = await res.json();
      setData(json);
    } catch {
      // keep existing data on error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(), 30_000); // refresh every 30s
    return () => clearInterval(interval);
  }, [fetchData]);

  const timeSinceUpdate = data?.fetched_at
    ? Math.round((Date.now() - new Date(data.fetched_at).getTime()) / 1000)
    : null;

  if (loading) {
    return (
      <div style={{
        paddingTop: '100px', height: '100vh', display: 'flex',
        alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)',
      }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <Shield size={40} style={{ opacity: 0.5, marginBottom: '12px' }} />
          <div>Scanning military frequencies...</div>
        </div>
      </div>
    );
  }

  const aircraft = data?.aircraft ?? [];
  const airborne = aircraft.filter(a => !a.on_ground);
  const grounded = aircraft.filter(a => a.on_ground);

  return (
    <div style={{
      paddingTop: '100px', height: '100vh', display: 'flex',
      flexDirection: 'column', background: 'var(--bg-primary)',
    }}>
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
            background: 'linear-gradient(135deg, #dc2626, #7c3aed)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Shield size={18} color="#fff" />
          </div>
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
              Military Aircraft Tracker
            </h1>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>
              {data?.aircraft_count ?? 0} aircraft detected
              {' \u00B7 '}
              {timeSinceUpdate !== null ? `${timeSinceUpdate}s ago` : 'loading...'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Live badge */}
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            padding: '4px 10px', borderRadius: '20px', fontSize: '11px',
            fontWeight: 600, background: '#dc262622', color: '#ef4444',
            border: '1px solid #dc262644',
          }}>
            <span style={{
              width: '6px', height: '6px', borderRadius: '50%',
              background: '#ef4444', animation: 'pulse 2s ease-in-out infinite',
            }} />
            LIVE
          </span>

          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            style={{
              padding: '6px 14px', borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'transparent', color: 'var(--text-secondary)',
              fontSize: '12px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '6px',
            }}
          >
            <RefreshCw size={12} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
            Refresh
          </button>
        </div>
      </div>

      {/* Stats bar */}
      <div style={{
        display: 'flex', gap: '16px', padding: '10px 20px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)', flexWrap: 'wrap',
      }}>
        <StatBadge label="Total" value={aircraft.length} color="#7c3aed" />
        <StatBadge label="Airborne" value={airborne.length} color="#22c55e" />
        <StatBadge label="On Ground" value={grounded.length} color="#f59e0b" />
        <StatBadge
          label="Countries"
          value={new Set(aircraft.map(a => a.origin_country)).size}
          color="#3b82f6"
        />
      </div>

      {/* Main content */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '20px',
        display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: '20px',
      }}>
        {/* Aircraft table */}
        <div style={{ flex: isMobile ? 'none' : 2, minWidth: 0 }}>
          <h3 style={{
            fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)',
            marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px',
            display: 'flex', alignItems: 'center', gap: '8px',
          }}>
            <Plane size={14} />
            Live Aircraft ({airborne.length} airborne)
          </h3>

          {aircraft.length === 0 ? (
            <div style={{
              background: 'var(--bg-card)', borderRadius: '16px',
              padding: '40px 20px', textAlign: 'center',
              border: '1px solid var(--border-color)',
              color: 'var(--text-muted)', fontSize: '14px',
            }}>
              No military aircraft currently detected. OpenSky may be rate-limited.
            </div>
          ) : (
            <div style={{
              background: 'var(--bg-card)', borderRadius: '16px',
              border: '1px solid var(--border-color)', overflow: 'hidden',
            }}>
              {/* Table header */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile
                  ? '1fr 80px 70px'
                  : '140px 1fr 90px 90px 70px 100px',
                padding: '10px 16px', fontSize: '10px', fontWeight: 600,
                color: 'var(--text-muted)', textTransform: 'uppercase',
                letterSpacing: '0.5px', borderBottom: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
              }}>
                <span>Callsign</span>
                {!isMobile && <span>Country</span>}
                <span style={{ textAlign: 'right' }}>Alt (ft)</span>
                <span style={{ textAlign: 'right' }}>Speed (kn)</span>
                {!isMobile && <span style={{ textAlign: 'right' }}>Heading</span>}
                {!isMobile && <span>Category</span>}
              </div>

              {/* Aircraft rows */}
              <div style={{ maxHeight: isMobile ? '400px' : '600px', overflowY: 'auto' }}>
                {aircraft.map((ac, idx) => (
                  <div
                    key={`${ac.icao24}-${idx}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: isMobile
                        ? '1fr 80px 70px'
                        : '140px 1fr 90px 90px 70px 100px',
                      padding: '10px 16px', fontSize: '13px',
                      borderBottom: idx < aircraft.length - 1
                        ? '1px solid var(--border-color)' : 'none',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontWeight: 600, fontFamily: 'monospace', fontSize: '12px' }}>
                      {ac.on_ground ? (
                        <span style={{ color: '#f59e0b', marginRight: '4px' }}>{'\u25CF'}</span>
                      ) : (
                        <span style={{ color: '#22c55e', marginRight: '4px' }}>{'\u25CF'}</span>
                      )}
                      {ac.callsign || ac.icao24}
                    </span>

                    {!isMobile && (
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {COUNTRY_FLAGS[ac.origin_country] ?? '\u{1F3F3}\u{FE0F}'}{' '}
                        {ac.origin_country}
                      </span>
                    )}

                    <span style={{ textAlign: 'right', fontFamily: 'monospace', fontSize: '12px' }}>
                      {ac.on_ground ? 'GND' : metresToFeet(ac.altitude_m)}
                    </span>

                    <span style={{ textAlign: 'right', fontFamily: 'monospace', fontSize: '12px' }}>
                      {msToKnots(ac.velocity_ms)}
                    </span>

                    {!isMobile && (
                      <span style={{
                        textAlign: 'right', fontFamily: 'monospace', fontSize: '12px',
                      }}>
                        {headingStr(ac.heading)}
                      </span>
                    )}

                    {!isMobile && (
                      <span style={{
                        fontSize: '10px', padding: '2px 8px', borderRadius: '10px',
                        background: ac.military_category === 'unknown'
                          ? 'var(--bg-secondary)' : '#7c3aed22',
                        color: ac.military_category === 'unknown'
                          ? 'var(--text-muted)' : '#a78bfa',
                        fontWeight: 500, textTransform: 'capitalize',
                      }}>
                        {ac.military_category}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Defense news sidebar */}
        <div style={{ flex: isMobile ? 'none' : 1, minWidth: 0 }}>
          <h3 style={{
            fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)',
            marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px',
            display: 'flex', alignItems: 'center', gap: '8px',
          }}>
            <Newspaper size={14} />
            Defense News
          </h3>

          {/* News source tabs */}
          <div style={{
            display: 'flex', gap: '4px', marginBottom: '12px',
            overflowX: 'auto', paddingBottom: '4px',
          }}>
            {NEWS_TAB_ORDER.map(sid => {
              const src = data?.sources?.[sid];
              if (!src) return null;
              const isActive = activeNewsTab === sid;
              return (
                <button
                  key={sid}
                  onClick={() => setActiveNewsTab(sid)}
                  style={{
                    padding: '6px 12px', borderRadius: '8px', border: 'none',
                    background: isActive ? `${src.color}22` : 'transparent',
                    color: isActive ? src.color : 'var(--text-muted)',
                    fontSize: '11px', cursor: 'pointer', whiteSpace: 'nowrap',
                    fontWeight: isActive ? 600 : 400,
                    borderBottom: isActive ? `2px solid ${src.color}` : '2px solid transparent',
                  }}
                >
                  {src.name}
                </button>
              );
            })}
          </div>

          {/* News cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(data?.news?.[activeNewsTab] ?? []).length === 0 ? (
              <div style={{
                background: 'var(--bg-card)', borderRadius: '12px',
                padding: '24px', textAlign: 'center',
                border: '1px solid var(--border-color)',
                color: 'var(--text-muted)', fontSize: '13px',
              }}>
                No articles available from this source
              </div>
            ) : (
              (data?.news?.[activeNewsTab] ?? []).map((item, idx) => {
                const src = data?.sources?.[activeNewsTab];
                return (
                  <a
                    key={`${activeNewsTab}-${idx}`}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      textDecoration: 'none', color: 'inherit',
                      background: 'var(--bg-card)', borderRadius: '12px',
                      padding: '14px 16px', border: '1px solid var(--border-color)',
                      borderLeft: `3px solid ${src?.color ?? 'var(--border-color)'}`,
                      display: 'block', transition: 'border-color 0.15s',
                    }}
                  >
                    <div style={{
                      fontSize: '13px', fontWeight: 600, lineHeight: 1.4,
                      marginBottom: '6px', color: 'var(--text-primary)',
                    }}>
                      {item.title}
                    </div>
                    {item.summary && (
                      <div style={{
                        fontSize: '12px', color: 'var(--text-muted)',
                        lineHeight: 1.4, marginBottom: '6px',
                      }}>
                        {item.summary}
                      </div>
                    )}
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      fontSize: '10px', color: 'var(--text-muted)',
                    }}>
                      {item.date && <span>{item.date}</span>}
                      <span style={{
                        padding: '2px 6px', borderRadius: '6px',
                        background: `${src?.color ?? '#666'}22`,
                        color: src?.color ?? 'var(--text-muted)',
                        fontWeight: 600,
                      }}>
                        {src?.name ?? activeNewsTab}
                      </span>
                    </div>
                  </a>
                );
              })
            )}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
      `}</style>
    </div>
  );
}

// -- Stat Badge component ---------------------------------------------------

function StatBadge({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '8px',
      padding: '4px 12px', borderRadius: '8px',
      background: `${color}11`, border: `1px solid ${color}33`,
    }}>
      <span style={{ fontSize: '16px', fontWeight: 700, color }}>{value}</span>
      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{label}</span>
    </div>
  );
}
