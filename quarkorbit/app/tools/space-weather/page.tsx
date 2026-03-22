'use client';

import { useState, useEffect, useCallback } from 'react';
import { Sun, Wind, Activity, Zap, AlertTriangle, RefreshCw, Loader2, Shield, Radio } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface CurrentConditions {
  solar_wind_speed_kms: number;
  bz_nt: number;
  kp_index: number;
  xray_class: string;
  storm_level: string;
  storm_color: string;
}

interface ActiveRegion {
  region_number: number;
  location: string;
  area: number;
  mag_class: string;
  c_prob: number;
  m_prob: number;
  x_prob: number;
  risk_score: number;
}

interface AuroraPoint { time: string; kp: number; }
interface Alert { message: string; issue_datetime: string; }
interface XrayPoint { time: string; flux: number; }
interface SolarWindPoint { time: string; speed: number; density: number; }

interface OverallStatus { level: string; color: string; description: string; }

interface SpaceWeatherData {
  current_conditions: CurrentConditions;
  active_regions: ActiveRegion[];
  aurora_forecast: AuroraPoint[];
  recent_alerts: Alert[];
  xray_chart: XrayPoint[];
  solar_wind_chart: SolarWindPoint[];
  overall_status: OverallStatus;
}

const ACCENT = '#f97316';

function windColor(speed: number): string {
  if (speed < 400) return '#22c55e';
  if (speed <= 600) return '#f59e0b';
  return '#ef4444';
}

function kpColor(kp: number): string {
  if (kp <= 3) return '#22c55e';
  if (kp <= 5) return '#f59e0b';
  if (kp <= 7) return '#f97316';
  return '#ef4444';
}

function bzColor(bz: number): string {
  if (bz >= 0) return '#22c55e';
  if (bz >= -5) return '#f59e0b';
  return '#ef4444';
}

function xrayColor(cls: string): string {
  const c = cls?.charAt(0).toUpperCase();
  if (c === 'X') return '#ef4444';
  if (c === 'M') return '#f97316';
  if (c === 'C') return '#f59e0b';
  if (c === 'B') return '#22c55e';
  return '#6b7280';
}

function riskColor(score: number): string {
  if (score >= 0.7) return '#ef4444';
  if (score >= 0.4) return '#f97316';
  if (score >= 0.2) return '#f59e0b';
  return '#22c55e';
}

function probPillColor(prob: number): string {
  if (prob >= 50) return '#ef4444';
  if (prob >= 25) return '#f97316';
  if (prob >= 10) return '#f59e0b';
  return '#22c55e';
}

function formatShortTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch { return dateStr; }
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return dateStr; }
}

function SolarWindChart({ data, isMobile }: { data: SolarWindPoint[]; isMobile: boolean }) {
  if (!data || data.length < 2) return null;
  const W = isMobile ? 340 : 700;
  const H = 180;
  const PAD = { top: 20, right: 20, bottom: 30, left: 50 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  const speeds = data.map(d => d.speed);
  const minS = Math.min(...speeds);
  const maxS = Math.max(...speeds);
  const range = maxS - minS || 100;

  const points = data.map((d, i) => {
    const x = PAD.left + (i / (data.length - 1)) * cW;
    const y = PAD.top + cH - ((d.speed - minS) / range) * cH;
    return `${x},${y}`;
  }).join(' ');

  const areaPoints = points + ` ${PAD.left + cW},${PAD.top + cH} ${PAD.left},${PAD.top + cH}`;
  const labelCount = isMobile ? 4 : 6;
  const step = Math.max(1, Math.floor(data.length / labelCount));

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      <defs>
        <linearGradient id="swGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill="url(#swGrad)" />
      <polyline points={points} fill="none" stroke="#f97316" strokeWidth="2" />
      {/* Y-axis labels */}
      <text x={PAD.left - 6} y={PAD.top + 4} fill="var(--text-muted)" fontSize="10" textAnchor="end">{Math.round(maxS)}</text>
      <text x={PAD.left - 6} y={PAD.top + cH + 4} fill="var(--text-muted)" fontSize="10" textAnchor="end">{Math.round(minS)}</text>
      <text x={PAD.left - 6} y={PAD.top + cH / 2 + 4} fill="var(--text-muted)" fontSize="10" textAnchor="end">{Math.round((maxS + minS) / 2)}</text>
      {/* X-axis labels */}
      {data.filter((_, i) => i % step === 0).map((d, i) => {
        const x = PAD.left + ((i * step) / (data.length - 1)) * cW;
        return <text key={i} x={x} y={H - 4} fill="var(--text-muted)" fontSize="9" textAnchor="middle">{formatShortTime(d.time)}</text>;
      })}
      {/* Y-axis title */}
      <text x={12} y={PAD.top + cH / 2} fill="var(--text-muted)" fontSize="9" textAnchor="middle" transform={`rotate(-90, 12, ${PAD.top + cH / 2})`}>km/s</text>
    </svg>
  );
}

function XrayChart({ data, isMobile }: { data: XrayPoint[]; isMobile: boolean }) {
  if (!data || data.length < 2) return null;
  const W = isMobile ? 340 : 700;
  const H = 180;
  const PAD = { top: 20, right: 20, bottom: 30, left: 50 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  const fluxes = data.map(d => d.flux).filter(f => f > 0);
  if (fluxes.length < 2) return null;
  const logFluxes = fluxes.map(f => Math.log10(f));
  const minL = Math.min(...logFluxes);
  const maxL = Math.max(...logFluxes);
  const rangeL = maxL - minL || 4;

  const points = data.filter(d => d.flux > 0).map((d, i, arr) => {
    const x = PAD.left + (i / (arr.length - 1)) * cW;
    const y = PAD.top + cH - ((Math.log10(d.flux) - minL) / rangeL) * cH;
    return `${x},${y}`;
  }).join(' ');

  // Threshold lines for C (1e-6), M (1e-5), X (1e-4)
  const thresholds = [
    { label: 'C', val: -6, color: '#f59e0b' },
    { label: 'M', val: -5, color: '#f97316' },
    { label: 'X', val: -4, color: '#ef4444' },
  ].filter(t => t.val >= minL && t.val <= maxL);

  const labelCount = isMobile ? 4 : 6;
  const filtered = data.filter(d => d.flux > 0);
  const step = Math.max(1, Math.floor(filtered.length / labelCount));

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      <defs>
        <linearGradient id="xrGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ef4444" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#ef4444" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {/* Threshold lines */}
      {thresholds.map(t => {
        const y = PAD.top + cH - ((t.val - minL) / rangeL) * cH;
        return (
          <g key={t.label}>
            <line x1={PAD.left} y1={y} x2={PAD.left + cW} y2={y} stroke={t.color} strokeWidth="1" strokeDasharray="4,4" opacity="0.5" />
            <text x={PAD.left + cW + 4} y={y + 3} fill={t.color} fontSize="10" fontWeight="600">{t.label}</text>
          </g>
        );
      })}
      <polyline points={points} fill="none" stroke="#ef4444" strokeWidth="2" />
      {/* X-axis labels */}
      {filtered.filter((_, i) => i % step === 0).map((d, i) => {
        const x = PAD.left + ((i * step) / (filtered.length - 1)) * cW;
        return <text key={i} x={x} y={H - 4} fill="var(--text-muted)" fontSize="9" textAnchor="middle">{formatShortTime(d.time)}</text>;
      })}
      <text x={12} y={PAD.top + cH / 2} fill="var(--text-muted)" fontSize="9" textAnchor="middle" transform={`rotate(-90, 12, ${PAD.top + cH / 2})`}>W/m2</text>
    </svg>
  );
}

function AuroraBar({ data, isMobile }: { data: AuroraPoint[]; isMobile: boolean }) {
  if (!data || data.length === 0) return null;
  const barH = 36;
  const segW = isMobile ? Math.max(16, 300 / data.length) : Math.max(20, 700 / data.length);
  return (
    <div style={{ overflowX: 'auto', paddingBottom: '4px' }}>
      <div style={{ display: 'flex', gap: '2px', minWidth: 'min-content' }}>
        {data.map((d, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <div style={{
              width: `${segW}px`, height: `${barH}px`, borderRadius: '4px',
              background: kpColor(d.kp), opacity: 0.3 + (d.kp / 9) * 0.7,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#fff' }}>{d.kp}</span>
            </div>
            <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>{formatShortTime(d.time)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SpaceWeatherPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<SpaceWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/space-weather');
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
    const interval = setInterval(() => fetchData(true), 5 * 60 * 1000);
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
  const { current_conditions: cc, active_regions, aurora_forecast, recent_alerts, xray_chart, solar_wind_chart, overall_status } = data;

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
            background: 'linear-gradient(135deg, #f97316 0%, #ef4444 100%)', opacity: 0.9,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Sun size={28} color="#fff" />
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>Space Weather Command Center</h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>Real-time solar activity, geomagnetic conditions &amp; aurora forecasts</p>
          </div>
          <button onClick={() => fetchData(true)} disabled={refreshing} title="Refresh data" style={{
            padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)',
            background: 'var(--bg-card)', color: 'var(--text-muted)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <RefreshCw size={16} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          </button>
        </div>

        {/* Overall Status Banner */}
        {overall_status && (
          <div style={{
            ...cardStyle, marginBottom: '20px', padding: '18px 20px',
            borderLeft: `4px solid ${overall_status.color || ACCENT}`,
            display: 'flex', alignItems: 'center', gap: '16px',
          }}>
            <Shield size={28} color={overall_status.color || ACCENT} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '18px', fontWeight: 700, color: overall_status.color || 'var(--text-primary)' }}>
                {overall_status.level}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {overall_status.description}
              </div>
            </div>
          </div>
        )}

        {/* 5 Stat Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)', gap: '10px', marginBottom: '24px' }}>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Wind size={16} color={windColor(cc?.solar_wind_speed_kms ?? 0)} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '22px', fontWeight: 700, color: windColor(cc?.solar_wind_speed_kms ?? 0) }}>{cc?.solar_wind_speed_kms != null ? Math.round(cc.solar_wind_speed_kms) : '--'}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Solar Wind (km/s)</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Activity size={16} color={bzColor(cc?.bz_nt ?? 0)} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '22px', fontWeight: 700, color: bzColor(cc?.bz_nt ?? 0) }}>{cc?.bz_nt != null ? cc.bz_nt.toFixed(1) : '--'}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Bz Component (nT)</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Activity size={16} color={kpColor(cc?.kp_index ?? 0)} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '22px', fontWeight: 700, color: kpColor(cc?.kp_index ?? 0) }}>{cc?.kp_index ?? '--'}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Kp Index</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Zap size={16} color={xrayColor(cc?.xray_class ?? '')} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '22px', fontWeight: 700, color: xrayColor(cc?.xray_class ?? '') }}>{cc?.xray_class || '--'}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>X-ray Class</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center', gridColumn: isMobile ? 'span 2' : undefined }}>
            <Radio size={16} color={cc?.storm_color || '#6b7280'} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '22px', fontWeight: 700, color: cc?.storm_color || 'var(--text-primary)' }}>{cc?.storm_level || '--'}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Storm Level</div>
          </div>
        </div>

        {/* Solar Wind Chart */}
        {solar_wind_chart && solar_wind_chart.length > 1 && (
          <div style={{ ...cardStyle, marginBottom: '20px', padding: '16px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 12px 0' }}>Solar Wind Speed (24h)</h3>
            <SolarWindChart data={solar_wind_chart} isMobile={isMobile} />
          </div>
        )}

        {/* X-ray Flux Chart */}
        {xray_chart && xray_chart.length > 1 && (
          <div style={{ ...cardStyle, marginBottom: '20px', padding: '16px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 12px 0' }}>X-ray Flux</h3>
            <XrayChart data={xray_chart} isMobile={isMobile} />
          </div>
        )}

        {/* Active Regions */}
        {active_regions && active_regions.length > 0 && (
          <>
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 14px 0' }}>Active Regions</h2>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '10px', marginBottom: '24px' }}>
              {active_regions.map(ar => (
                <div key={ar.region_number} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '10px',
                      background: `${riskColor(ar.risk_score)}18`, border: `1px solid ${riskColor(ar.risk_score)}40`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>
                      <Sun size={18} color={riskColor(ar.risk_score)} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>AR {ar.region_number}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '1px' }}>{ar.location} &middot; Area: {ar.area} &middot; {ar.mag_class}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '10px', padding: '3px 10px', borderRadius: '10px', fontWeight: 600, background: `${probPillColor(ar.c_prob)}20`, color: probPillColor(ar.c_prob) }}>C: {ar.c_prob != null ? ar.c_prob.toFixed(0) : '-'}%</span>
                    <span style={{ fontSize: '10px', padding: '3px 10px', borderRadius: '10px', fontWeight: 600, background: `${probPillColor(ar.m_prob)}20`, color: probPillColor(ar.m_prob) }}>M: {ar.m_prob != null ? ar.m_prob.toFixed(0) : '-'}%</span>
                    <span style={{ fontSize: '10px', padding: '3px 10px', borderRadius: '10px', fontWeight: 600, background: `${probPillColor(ar.x_prob)}20`, color: probPillColor(ar.x_prob) }}>X: {ar.x_prob != null ? ar.x_prob.toFixed(0) : '-'}%</span>
                    <span style={{ fontSize: '10px', padding: '3px 10px', borderRadius: '10px', fontWeight: 600, marginLeft: 'auto', background: `${riskColor(ar.risk_score)}20`, color: riskColor(ar.risk_score) }}>Risk: {ar.risk_score != null ? (ar.risk_score * 100).toFixed(0) : '-'}%</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Aurora Forecast */}
        {aurora_forecast && aurora_forecast.length > 0 && (
          <div style={{ ...cardStyle, marginBottom: '20px', padding: '16px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 12px 0' }}>Aurora Forecast (Kp Timeline)</h3>
            <AuroraBar data={aurora_forecast} isMobile={isMobile} />
          </div>
        )}

        {/* Recent Alerts */}
        {recent_alerts && recent_alerts.length > 0 && (
          <>
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 14px 0' }}>Recent Alerts</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '24px' }}>
              {recent_alerts.map((alert, i) => (
                <div key={i} style={{ ...cardStyle, display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <AlertTriangle size={16} color="#f59e0b" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', color: 'var(--text-primary)', lineHeight: 1.5 }}>{alert.message}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>{formatDate(alert.issue_datetime)}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
