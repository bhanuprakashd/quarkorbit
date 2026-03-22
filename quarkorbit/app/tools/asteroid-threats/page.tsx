'use client';

import { useState, useEffect, useCallback } from 'react';
import { Shield, AlertTriangle, Loader2, RefreshCw, Target, Flame, Crosshair, Activity } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface SentryObject {
  designation: string;
  ip: string;
  ps: number;
  ts: number;
  diameter_est_km: number;
  last_obs: string;
}

interface CloseApproach {
  des: string;
  cd: string;
  dist_au: number;
  dist_km: number;
  v_rel_kms: number;
  diameter_est_km: number;
}

interface Fireball {
  date: string;
  lat: number;
  lon: number;
  energy_kt: number;
  vel_kms: number;
}

interface AsteroidStats {
  total_tracked: number;
  highest_torino: number;
  closest_approach_date: string;
  largest_fireball_energy_kt: number;
}

interface AsteroidData {
  sentry_objects: SentryObject[];
  close_approaches: CloseApproach[];
  fireballs: Fireball[];
  stats: AsteroidStats;
}

const ACCENT = '#ef4444';

function torinoColor(ts: number): string {
  if (ts == null) return '#6b7280';
  if (ts === 0) return '#22c55e';
  if (ts <= 3) return '#eab308';
  if (ts <= 7) return '#f97316';
  return '#ef4444';
}

function torinoLabel(ts: number): string {
  if (ts === 0) return 'No Hazard';
  if (ts <= 1) return 'Normal';
  if (ts <= 3) return 'Meriting Attention';
  if (ts <= 7) return 'Threatening';
  return 'Certain Collision';
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return dateStr || '--'; }
}

function formatNumber(n: number | null | undefined, decimals = 2): string {
  if (n == null || isNaN(n)) return '--';
  return n.toFixed(decimals);
}

function formatLargeNumber(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '--';
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return n.toLocaleString();
}

const TABS = ['Sentry Risk Objects', 'Close Approaches', 'Recent Fireballs'] as const;
type Tab = typeof TABS[number];

export default function AsteroidThreatsPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<AsteroidData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('Sentry Risk Objects');

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/asteroid-threats');
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error) setError(json.error);
      else setData(json);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(true), 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchData]);

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444', gap: '16px' }}>
        <AlertTriangle size={32} />
        <div style={{ fontSize: '14px' }}>Error: {error}</div>
        <button onClick={() => fetchData()} style={{ padding: '8px 20px', borderRadius: '8px', border: '1px solid #ef4444', background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '13px' }}>Retry</button>
      </div>
    );
  }

  if (!data) return null;
  const { sentry_objects, close_approaches, fireballs, stats } = data;

  const cardStyle: React.CSSProperties = {
    background: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-color)', padding: '14px 16px',
  };

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 24px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
          <div style={{
            width: '52px', height: '52px', borderRadius: '16px',
            background: 'linear-gradient(135deg, #ef4444 0%, #f97316 100%)', opacity: 0.9,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Shield size={28} color="#fff" />
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>Asteroid Threat Dashboard</h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>Near-Earth object monitoring, impact risk &amp; fireball events</p>
          </div>
          <button onClick={() => fetchData(true)} disabled={refreshing} title="Refresh data" style={{
            padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)',
            background: 'var(--bg-card)', color: 'var(--text-muted)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <RefreshCw size={16} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          </button>
        </div>

        {/* Stats Row */}
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '10px', marginBottom: '24px' }}>
            <div style={{ ...cardStyle, textAlign: 'center' }}>
              <Target size={16} color={ACCENT} style={{ marginBottom: '6px' }} />
              <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)' }}>{stats.total_tracked != null ? formatLargeNumber(stats.total_tracked) : '--'}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Total Tracked</div>
            </div>
            <div style={{ ...cardStyle, textAlign: 'center' }}>
              <AlertTriangle size={16} color={torinoColor(stats.highest_torino)} style={{ marginBottom: '6px' }} />
              <div style={{ fontSize: '22px', fontWeight: 700, color: torinoColor(stats.highest_torino) }}>{stats.highest_torino ?? '--'}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Highest Torino</div>
            </div>
            <div style={{ ...cardStyle, textAlign: 'center' }}>
              <Crosshair size={16} color="#f59e0b" style={{ marginBottom: '6px' }} />
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{stats.closest_approach_date ? formatDate(stats.closest_approach_date) : '--'}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Closest Approach</div>
            </div>
            <div style={{ ...cardStyle, textAlign: 'center' }}>
              <Flame size={16} color="#f97316" style={{ marginBottom: '6px' }} />
              <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)' }}>{stats.largest_fireball_energy_kt != null ? formatNumber(stats.largest_fireball_energy_kt, 1) : '--'}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Largest Fireball (kt)</div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '6px', marginBottom: '18px', flexWrap: 'wrap' }}>
          {TABS.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} style={{
              padding: '8px 18px', borderRadius: '20px', fontSize: '12px', fontWeight: 600,
              border: activeTab === tab ? `1px solid ${ACCENT}` : '1px solid var(--border-color)',
              background: activeTab === tab ? `${ACCENT}20` : 'var(--bg-card)',
              color: activeTab === tab ? ACCENT : 'var(--text-muted)',
              cursor: 'pointer', transition: 'all 0.15s',
            }}>
              {tab}
            </button>
          ))}
        </div>

        {/* Sentry Risk Objects Tab */}
        {activeTab === 'Sentry Risk Objects' && (
          <>
            {sentry_objects && sentry_objects.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <th style={{ textAlign: 'left', padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '11px', whiteSpace: 'nowrap' }}>Designation</th>
                      <th style={{ textAlign: 'center', padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '11px' }}>Torino</th>
                      <th style={{ textAlign: 'center', padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '11px' }}>Palermo</th>
                      <th style={{ textAlign: 'center', padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '11px', whiteSpace: 'nowrap' }}>Impact Prob.</th>
                      <th style={{ textAlign: 'center', padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '11px', whiteSpace: 'nowrap' }}>Diameter (km)</th>
                      {!isMobile && <th style={{ textAlign: 'right', padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '11px', whiteSpace: 'nowrap' }}>Last Obs.</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {sentry_objects.map((obj, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--border-color)', background: i % 2 === 0 ? 'transparent' : 'var(--bg-secondary)' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-primary)' }}>{obj.designation}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                          <span style={{
                            display: 'inline-block', padding: '2px 10px', borderRadius: '10px', fontWeight: 700, fontSize: '11px',
                            background: `${torinoColor(obj.ts)}20`, color: torinoColor(obj.ts),
                          }}>
                            {obj.ts != null ? obj.ts : '--'}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-secondary)' }}>{obj.ps != null ? formatNumber(obj.ps, 2) : '--'}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '12px' }}>{obj.ip || '--'}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-secondary)' }}>{obj.diameter_est_km != null ? formatNumber(obj.diameter_est_km, 3) : '--'}</td>
                        {!isMobile && <td style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--text-muted)', fontSize: '11px' }}>{obj.last_obs ? formatDate(obj.last_obs) : '--'}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ ...cardStyle, textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', padding: '32px' }}>
                No Sentry risk objects currently tracked.
              </div>
            )}
          </>
        )}

        {/* Close Approaches Tab */}
        {activeTab === 'Close Approaches' && (
          <>
            {close_approaches && close_approaches.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '10px' }}>
                {close_approaches.map((ca, i) => (
                  <div key={i} style={{ ...cardStyle, display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '10px',
                      background: '#f59e0b18', border: '1px solid #f59e0b40',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>
                      <Crosshair size={18} color="#f59e0b" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)', marginBottom: '4px' }}>
                        {ca.des || 'Unknown'}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                        {ca.cd ? formatDate(ca.cd) : '--'}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '10px', background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                          {ca.dist_km != null ? `${formatLargeNumber(ca.dist_km)} km` : '--'}
                        </span>
                        <span style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '10px', background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                          {ca.dist_au != null ? `${formatNumber(ca.dist_au, 4)} AU` : '--'}
                        </span>
                        <span style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '10px', background: '#3b82f620', color: '#3b82f6' }}>
                          {ca.v_rel_kms != null ? `${formatNumber(ca.v_rel_kms, 1)} km/s` : '--'}
                        </span>
                        {ca.diameter_est_km != null && (
                          <span style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '10px', background: '#f9731620', color: '#f97316' }}>
                            ~{formatNumber(ca.diameter_est_km, 3)} km
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ ...cardStyle, textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', padding: '32px' }}>
                No close approaches data available.
              </div>
            )}
          </>
        )}

        {/* Recent Fireballs Tab */}
        {activeTab === 'Recent Fireballs' && (
          <>
            {fireballs && fireballs.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '10px' }}>
                {fireballs.map((fb, i) => (
                  <div key={i} style={{ ...cardStyle, display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '10px',
                      background: '#f9731618', border: '1px solid #f9731640',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>
                      <Flame size={18} color="#f97316" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)', marginBottom: '4px' }}>
                        {fb.date ? formatDate(fb.date) : 'Unknown Date'}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                        {fb.lat != null && fb.lon != null ? `${formatNumber(fb.lat, 1)}° / ${formatNumber(fb.lon, 1)}°` : 'Location unknown'}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '10px', background: '#ef444420', color: '#ef4444', fontWeight: 600 }}>
                          {fb.energy_kt != null ? `${formatNumber(fb.energy_kt, 1)} kt` : '--'}
                        </span>
                        <span style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '10px', background: '#3b82f620', color: '#3b82f6' }}>
                          {fb.vel_kms != null ? `${formatNumber(fb.vel_kms, 1)} km/s` : '--'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ ...cardStyle, textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', padding: '32px' }}>
                No recent fireball data available.
              </div>
            )}
          </>
        )}

        {/* Bottom spacer */}
        <div style={{ height: '32px' }} />
      </div>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
