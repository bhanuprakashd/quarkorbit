'use client';

import { useState, useEffect, useCallback } from 'react';
import { Loader2, Radio, Satellite, RefreshCw, Signal, ArrowDown, ArrowUp, Globe } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Target {
  spacecraft_id: string;
  spacecraft_name: string;
  mission: string;
  distance_au: number | null;
  data_rate_bps: number;
  frequency_hz: number;
  power_dbm: number;
  direction: string;
  antenna?: string;
}

interface Station {
  name: string;
  azimuth_deg: number;
  elevation_deg: number;
  wind_speed_mph: number;
  is_active: boolean;
  targets: Target[];
}

interface Complex {
  name: string;
  location: string;
  lat: number;
  lng: number;
  stations: Station[];
  active_count: number;
}

interface DSNData {
  timestamp: string;
  complexes: Record<string, Complex>;
  active_links: Target[];
  total_stations: number;
  total_active: number;
  spacecraft_contacted: string[];
  narrative: string;
  cached_at: string;
  error?: string;
}

const ACCENT = '#00d4ff';
const COMPLEX_COLORS: Record<string, string> = {
  gdscc: '#ff6b6b',
  cdscc: '#22c55e',
  mdscc: '#f59e0b',
};

function formatRate(bps: number): string {
  if (!bps || bps <= 0) return '—';
  if (bps < 1000) return `${bps.toFixed(0)} bps`;
  if (bps < 1e6) return `${(bps / 1000).toFixed(1)} kbps`;
  return `${(bps / 1e6).toFixed(1)} Mbps`;
}

function formatDistance(au: number | null): string {
  if (!au || au <= 0) return '—';
  if (au < 0.01) return `${(au * 149597870.7).toFixed(0)} km`;
  if (au < 0.1) return `${(au * 149597870.7 / 1e6).toFixed(1)}M km`;
  return `${au.toFixed(2)} AU`;
}

export default function DSNLivePage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<DSNData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const r = await fetch('/api/dsn-live');
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error && !json.complexes) setError(json.error);
      else setData(json);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  if (loading) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Connecting to Deep Space Network...</p>
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  const complexEntries = data ? Object.entries(data.complexes) : [];

  return (
    <div style={{ paddingTop: 100, minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>

      {/* Header */}
      <div style={{ padding: isMobile ? '20px 16px' : '28px 32px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: `${ACCENT}20`, border: `1px solid ${ACCENT}40`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Radio size={22} color={ACCENT} />
            </div>
            <div style={{ flex: 1 }}>
              <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Deep Space Network — Live</h1>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Real-time NASA antenna status · auto-refreshes every 30s
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', animation: 'pulse 2s infinite' }} />
              <span style={{ fontSize: 11, color: '#22c55e', fontWeight: 600 }}>LIVE</span>
              <button onClick={fetchData} style={{
                background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8,
                padding: '6px 10px', cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', alignItems: 'center',
              }}>
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {/* Stats */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <Signal size={14} color={ACCENT} />
              <span style={{ fontSize: 16, fontWeight: 700 }}>{data?.total_active || 0}</span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Active Links</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <Satellite size={14} color="#f59e0b" />
              <span style={{ fontSize: 16, fontWeight: 700 }}>{data?.spacecraft_contacted?.length || 0}</span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Spacecraft</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <Globe size={14} color="#8b5cf6" />
              <span style={{ fontSize: 16, fontWeight: 700 }}>{data?.total_stations || 0}</span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Antennas</span>
            </div>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>
        {/* AI Narrative */}
        {data?.narrative && (
          <div style={{
            background: `${ACCENT}08`, border: `1px solid ${ACCENT}25`, borderRadius: 14,
            padding: '14px 18px', marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-start',
          }}>
            <Radio size={16} color={ACCENT} style={{ flexShrink: 0, marginTop: 2 }} />
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>{data.narrative}</p>
          </div>
        )}

        {/* Complexes */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
          {complexEntries.map(([cid, complex]) => (
            <div key={cid} style={{
              background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)',
              overflow: 'hidden',
            }}>
              {/* Complex header */}
              <div style={{
                padding: '14px 16px', borderBottom: '1px solid var(--border-color)',
                background: `${COMPLEX_COLORS[cid] || '#666'}10`,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: COMPLEX_COLORS[cid] || '#fff' }}>
                      {complex.name}
                    </h3>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '2px 0 0' }}>{complex.location}</p>
                  </div>
                  <span style={{
                    fontSize: 11, padding: '3px 8px', borderRadius: 6, fontWeight: 600,
                    background: complex.active_count > 0 ? '#22c55e20' : '#6b728020',
                    color: complex.active_count > 0 ? '#22c55e' : '#6b7280',
                  }}>
                    {complex.active_count} active
                  </span>
                </div>
              </div>

              {/* Stations */}
              <div style={{ padding: '8px' }}>
                {complex.stations?.map(station => (
                  <div key={station.name} style={{
                    padding: '10px 12px', borderRadius: 10, marginBottom: 4,
                    background: station.is_active ? `${ACCENT}08` : 'transparent',
                    border: station.is_active ? `1px solid ${ACCENT}20` : '1px solid transparent',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: station.targets.length > 0 ? 6 : 0 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: station.is_active ? '#fff' : '#666' }}>
                        {station.name}
                      </span>
                      <span style={{ fontSize: 10, color: '#888' }}>
                        El: {station.elevation_deg}° Az: {station.azimuth_deg}°
                      </span>
                    </div>

                    {station.targets.map((t, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0',
                        fontSize: 11,
                      }}>
                        {t.direction === 'downlink' ? (
                          <ArrowDown size={10} color="#22c55e" />
                        ) : (
                          <ArrowUp size={10} color="#f59e0b" />
                        )}
                        <span style={{ color: '#fff', fontWeight: 600, flex: 1 }}>{t.spacecraft_name}</span>
                        <span style={{ color: '#888' }}>{formatRate(t.data_rate_bps)}</span>
                        <span style={{ color: '#666' }}>{formatDistance(t.distance_au)}</span>
                      </div>
                    ))}
                  </div>
                ))}

                {(!complex.stations || complex.stations.length === 0) && (
                  <p style={{ fontSize: 12, color: '#666', textAlign: 'center', padding: 16 }}>No data available</p>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Active Links Table */}
        {data?.active_links && data.active_links.length > 0 && (
          <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>All Active Communications</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Spacecraft</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Mission</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Antenna</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Direction</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', color: 'var(--text-muted)', fontWeight: 600 }}>Data Rate</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', color: 'var(--text-muted)', fontWeight: 600 }}>Distance</th>
                  </tr>
                </thead>
                <tbody>
                  {data.active_links.map((link, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{link.spacecraft_name}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{link.mission}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{link.antenna}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                          background: link.direction === 'downlink' ? '#22c55e15' : '#f59e0b15',
                          color: link.direction === 'downlink' ? '#22c55e' : '#f59e0b',
                        }}>
                          {link.direction === 'downlink' ? <ArrowDown size={10} /> : <ArrowUp size={10} />}
                          {link.direction}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600 }}>{formatRate(link.data_rate_bps)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: 'var(--text-muted)' }}>{formatDistance(link.distance_au)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
