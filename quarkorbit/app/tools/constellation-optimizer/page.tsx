'use client';

import { useState } from 'react';
import { Orbit, Loader2, Globe, Satellite, BarChart3, Clock, AlertTriangle } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Result {
  coverage_pct: number;
  coverage_percentage?: number;
  footprint_radius_km: number;
  revisit_time_min: number;
  total_satellites: number;
  gap_analysis?: { max_gap_deg: number; avg_gap_deg: number; polar_coverage: boolean; equatorial_coverage: boolean };
  orbital_period_min: number;
  orbit_period_min?: number;
  altitude_km: number;
  coverage_area_km2?: number;
  overlap_factor?: number;
  max_latitude_deg?: number;
  recommendations?: string[];
  [key: string]: unknown;
}

const PRESETS: Record<string, Record<string, number>> = {
  Starlink: { altitude_km: 550, inclination_deg: 53, num_planes: 72, sats_per_plane: 22, min_elevation_deg: 25 },
  OneWeb: { altitude_km: 1200, inclination_deg: 87.9, num_planes: 18, sats_per_plane: 36, min_elevation_deg: 30 },
  Iridium: { altitude_km: 780, inclination_deg: 86.4, num_planes: 6, sats_per_plane: 11, min_elevation_deg: 8 },
  GPS: { altitude_km: 20200, inclination_deg: 55, num_planes: 6, sats_per_plane: 4, min_elevation_deg: 5 },
  Galileo: { altitude_km: 23222, inclination_deg: 56, num_planes: 3, sats_per_plane: 10, min_elevation_deg: 10 },
  Custom: { altitude_km: 600, inclination_deg: 45, num_planes: 10, sats_per_plane: 10, min_elevation_deg: 15 },
};

const PARAM_FIELDS = [
  { key: 'altitude_km', label: 'Altitude (km)', min: 200, max: 36000, step: 10 },
  { key: 'inclination_deg', label: 'Inclination (deg)', min: 0, max: 180, step: 0.1 },
  { key: 'num_planes', label: 'Orbital Planes', min: 1, max: 200, step: 1 },
  { key: 'sats_per_plane', label: 'Sats per Plane', min: 1, max: 100, step: 1 },
  { key: 'min_elevation_deg', label: 'Min Elevation (deg)', min: 0, max: 90, step: 1 },
];

const accent = '#3b82f6';

export default function ConstellationOptimizerPage() {
  const isMobile = useIsMobile();
  const [params, setParams] = useState(PRESETS.Starlink);
  const [activePreset, setActivePreset] = useState('Starlink');
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePreset = (name: string) => {
    setActivePreset(name);
    setParams({ ...PRESETS[name] });
    setResult(null);
    setError(null);
  };

  const setParam = (key: string, val: string) => {
    const n = parseFloat(val);
    if (!isNaN(n)) setParams(p => ({ ...p, [key]: n }));
  };

  const calculate = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = Object.entries(params).map(([k, v]) => `${k}=${v}`).join('&');
      const r = await fetch(`/api/constellation?${qs}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const covPct = result?.coverage_pct ?? result?.coverage_percentage ?? 0;

  return (
    <div style={{ minHeight: '100vh', paddingTop: '72px', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? '88px 16px 16px' : '88px 32px 32px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Orbit size={28} color={accent} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Constellation Coverage Optimizer</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Analyze orbital constellation coverage and gap performance</p>

        {/* Presets */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24 }}>
          {Object.keys(PRESETS).map(name => (
            <button key={name} onClick={() => handlePreset(name)}
              style={{ padding: '8px 16px', borderRadius: 20, border: activePreset === name ? `1px solid ${accent}` : '1px solid var(--border-color)', background: activePreset === name ? `${accent}15` : 'var(--bg-secondary)', color: activePreset === name ? accent : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
              {name}
            </button>
          ))}
        </div>

        {/* Parameters */}
        <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: accent, margin: '0 0 12px 0' }}>Parameters</h3>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 12 }}>
            {PARAM_FIELDS.map(f => (
              <div key={f.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: 13, color: 'var(--text-muted)' }}>{f.label}</label>
                <input type="number" value={params[f.key]} onChange={e => setParam(f.key, e.target.value)}
                  min={f.min} max={f.max} step={f.step}
                  style={{ width: 110, padding: '6px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 13, textAlign: 'right', outline: 'none' }} />
              </div>
            ))}
          </div>
        </div>

        {/* Calculate */}
        <button onClick={calculate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: accent, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Globe size={20} />}
          {loading ? 'Calculating...' : 'Optimize Coverage'}
        </button>

        {error && (
          <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 8, marginBottom: 20, fontSize: 14, color: '#ef4444' }}>
            {error}
          </div>
        )}

        {/* Results */}
        {result && (
          <div style={{ marginBottom: 32 }}>
            {/* Coverage Gauge */}
            <div style={{ padding: 24, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, marginBottom: 20, textAlign: 'center' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>Global Coverage</div>
              <div style={{ fontSize: 48, fontWeight: 800, color: accent }}>{covPct.toFixed(1)}%</div>
              <div style={{ width: '100%', height: 12, borderRadius: 6, background: 'var(--bg-secondary)', marginTop: 12, overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(covPct, 100)}%`, height: '100%', borderRadius: 6, background: `linear-gradient(90deg, ${accent}, #60a5fa)`, transition: 'width 0.6s ease-out' }} />
              </div>
            </div>

            {/* Metric Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
              {[
                { label: 'Total Satellites', value: String(result.total_satellites), icon: <Satellite size={16} /> },
                { label: 'Footprint Radius', value: `${result.footprint_radius_km.toFixed(0)} km`, icon: <Globe size={16} /> },
                { label: 'Revisit Time', value: `${result.revisit_time_min.toFixed(1)} min`, icon: <Clock size={16} /> },
                { label: 'Orbit Period', value: `${(result.orbital_period_min ?? result.orbit_period_min)?.toFixed(1) ?? '—'} min`, icon: <Orbit size={16} /> },
              ].map(m => (
                <div key={m.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: accent, marginBottom: 6 }}>{m.icon}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.label}</div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* Gap Analysis */}
            {result.gap_analysis && (
              <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <BarChart3 size={16} color={accent} />
                  <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Gap Analysis</h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 12 }}>
                  {[
                    { label: 'Max Gap', value: `${result.gap_analysis.max_gap_deg.toFixed(1)}°` },
                    { label: 'Avg Gap', value: `${result.gap_analysis.avg_gap_deg.toFixed(1)}°` },
                    { label: 'Polar Coverage', value: result.gap_analysis.polar_coverage ? 'Yes' : 'No' },
                    { label: 'Equatorial Coverage', value: result.gap_analysis.equatorial_coverage ? 'Yes' : 'No' },
                  ].map(g => (
                    <div key={g.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                      <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{g.label}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{g.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
