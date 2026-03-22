'use client';

import { useState, useEffect, useCallback } from 'react';
import { Loader2, RefreshCw, AlertTriangle, Radio, Shield, Activity, Zap, TrendingUp } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface BandImpact {
  id: string;
  name: string;
  range: string;
  uses: string;
  vulnerability: string;
  description: string;
  impact_score: number;
  status: string;
  color: string;
  recommendation: string;
}

interface Conditions {
  kp_index: number;
  solar_flux_sfu: number;
  xray_class: string;
  solar_wind_speed_kms: number;
  bz_nt: number;
  overall_status: string;
  timestamp: string;
}

interface Prediction {
  outlook_24h: string;
  severity: string;
  kp_trend: string;
  hf_outlook: string;
  gps_outlook: string;
}

interface AlertItem {
  product_id: string;
  message: string;
  issue_datetime: string;
}

interface CommsData {
  current_conditions: Conditions;
  band_impacts: BandImpact[];
  prediction: Prediction;
  alerts: AlertItem[];
  cached_at: string;
  error?: string;
}

const ACCENT = '#ef4444';

const STATUS_COLORS: Record<string, string> = {
  severe: '#ef4444',
  degraded: '#f59e0b',
  minor: '#eab308',
  nominal: '#22c55e',
};

export default function CommsImpactPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<CommsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const r = await fetch('/api/comms-impact');
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error && !json.band_impacts) setError(json.error);
      else setData(json);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Fetching space weather data...</p>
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

  const cond = data?.current_conditions;
  const overallColor = STATUS_COLORS[cond?.overall_status || 'nominal'];

  return (
    <div style={{ paddingTop: 100, minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>

      {/* Header */}
      <div style={{ padding: isMobile ? '20px 16px' : '28px 32px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: `${ACCENT}20`, border: `1px solid ${ACCENT}40`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Zap size={22} color={ACCENT} />
            </div>
            <div style={{ flex: 1 }}>
              <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Space Weather Communications Impact</h1>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Real-time frequency band impact from solar &amp; geomagnetic activity
              </p>
            </div>
            <button onClick={fetchData} style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8,
              padding: '6px 10px', cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', alignItems: 'center',
            }}>
              <RefreshCw size={14} />
            </button>
          </div>

          {/* Current conditions */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <Activity size={14} color={overallColor} />
              <span style={{ fontSize: 12, fontWeight: 700, color: overallColor, textTransform: 'uppercase' }}>{cond?.overall_status}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Kp</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{cond?.kp_index ?? '—'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Flux</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{cond?.solar_flux_sfu ?? '—'}</span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>SFU</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>X-ray</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{cond?.xray_class || 'quiet'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Wind</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{cond?.solar_wind_speed_kms ?? '—'}</span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>km/s</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Bz</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{cond?.bz_nt ?? '—'}</span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>nT</span>
            </div>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>
        {/* Band Impact Chart */}
        <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', padding: '20px', marginBottom: 20 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 16px' }}>Frequency Band Impact</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data?.band_impacts?.map(band => (
              <div key={band.id}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, width: 60, flexShrink: 0 }}>{band.name}</span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', width: 100, flexShrink: 0 }}>{band.range}</span>
                  <div style={{ flex: 1, height: 24, background: 'var(--bg-secondary)', borderRadius: 6, overflow: 'hidden', position: 'relative' }}>
                    <div style={{
                      height: '100%',
                      width: `${Math.max(band.impact_score, 2)}%`,
                      background: band.color,
                      borderRadius: 6,
                      transition: 'width 0.5s ease',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      paddingRight: 6,
                    }}>
                      {band.impact_score >= 10 && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#fff' }}>{band.impact_score}%</span>
                      )}
                    </div>
                  </div>
                  <span style={{
                    fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 6,
                    background: `${band.color}20`, color: band.color, textTransform: 'uppercase',
                    flexShrink: 0,
                  }}>
                    {band.status}
                  </span>
                </div>
                <div style={{ marginLeft: 170, fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>
                  {band.uses}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Prediction + Alerts side by side */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
          {/* 24h Prediction */}
          <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <TrendingUp size={16} color="#8b5cf6" />
              <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>24-Hour Prediction</h3>
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)', margin: '0 0 12px' }}>
              {data?.prediction?.outlook_24h}
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, padding: '3px 8px', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                HF: {data?.prediction?.hf_outlook}
              </span>
              <span style={{ fontSize: 10, padding: '3px 8px', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                GPS: {data?.prediction?.gps_outlook}
              </span>
              <span style={{ fontSize: 10, padding: '3px 8px', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                Kp trend: {data?.prediction?.kp_trend}
              </span>
            </div>
          </div>

          {/* Alerts */}
          <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <AlertTriangle size={16} color={ACCENT} />
              <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>NOAA SWPC Alerts</h3>
            </div>
            {data?.alerts && data.alerts.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data.alerts.map((alert, i) => (
                  <div key={i} style={{ fontSize: 11, color: 'var(--text-secondary)', padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: 8, borderLeft: `3px solid ${ACCENT}` }}>
                    <div style={{ fontWeight: 600, marginBottom: 2, fontSize: 10, color: 'var(--text-muted)' }}>{alert.product_id}</div>
                    {alert.message}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 12, color: '#666', margin: 0 }}>No active alerts</p>
            )}
          </div>
        </div>

        {/* Band Details */}
        <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>Band Details &amp; Recommendations</h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Band</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Range</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Impact</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Description</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Recommendation</th>
                </tr>
              </thead>
              <tbody>
                {data?.band_impacts?.map(band => (
                  <tr key={band.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '10px 14px', fontWeight: 600 }}>{band.name}</td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{band.range}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                        background: `${band.color}15`, color: band.color, textTransform: 'uppercase',
                      }}>
                        {band.status} ({band.impact_score}%)
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: 11, maxWidth: 250 }}>{band.description}</td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-secondary)', fontSize: 11, maxWidth: 200 }}>{band.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
