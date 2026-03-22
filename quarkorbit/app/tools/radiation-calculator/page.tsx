'use client';

import { useState, useCallback, useMemo } from 'react';
import { Loader2, Shield, AlertTriangle, CheckCircle, Info } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const ACCENT = '#22c55e';
const ACCENT2 = '#3b82f6';

interface RadiationLocation {
  name: string;
  description: string;
  base_gcr_msv_day: number;
  trapped_radiation: number;
  solar_proximity: number;
}

interface ShieldingInfo {
  material: string;
  thickness_cm: number;
  density_gcm3: number;
  areal_density_gcm2: number;
  attenuation_factor: number;
}

interface DoseInfo {
  gcr_msv: number;
  spe_msv: number;
  trapped_msv: number;
  total_msv: number;
  total_rem: number;
  daily_rate_msv: number;
}

interface Limits {
  career_limit_msv: number;
  annual_limit_msv: number;
  thirty_day_limit_msv: number;
}

interface Comparison {
  name: string;
  dose_msv: number;
}

interface RadiationResult {
  location: RadiationLocation;
  duration_days: number;
  shielding: ShieldingInfo;
  dose: DoseInfo;
  limits: Limits;
  comparison: Comparison[];
  recommendations: string[];
}

const LOCATIONS = ['LEO/ISS', 'Lunar Surface', 'Mars Transit', 'Mars Surface', 'Deep Space', 'Jupiter Orbit'];
const MATERIALS = ['Aluminum', 'Polyethylene', 'Water', 'Mars Regolith'];

const DOSE_COLORS: Record<string, string> = {
  GCR: '#3b82f6',
  SPE: '#f59e0b',
  Trapped: '#ef4444',
};

export default function RadiationCalculatorPage() {
  const isMobile = useIsMobile();
  const [location, setLocation] = useState('LEO/ISS');
  const [duration, setDuration] = useState(180);
  const [material, setMaterial] = useState('Aluminum');
  const [thickness, setThickness] = useState(5);
  const [result, setResult] = useState<RadiationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/radiation?location=${encodeURIComponent(location)}&duration_days=${duration}&shielding_material=${encodeURIComponent(material)}&shielding_thickness_cm=${thickness}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [location, duration, material, thickness]);

  const doseBreakdown = useMemo(() => {
    if (!result?.dose) return [];
    const { gcr_msv, spe_msv, trapped_msv } = result.dose;
    const total = (gcr_msv ?? 0) + (spe_msv ?? 0) + (trapped_msv ?? 0);
    if (total === 0) return [];
    return [
      { label: 'GCR', value: gcr_msv ?? 0, pct: ((gcr_msv ?? 0) / total) * 100, color: DOSE_COLORS.GCR },
      { label: 'SPE', value: spe_msv ?? 0, pct: ((spe_msv ?? 0) / total) * 100, color: DOSE_COLORS.SPE },
      { label: 'Trapped', value: trapped_msv ?? 0, pct: ((trapped_msv ?? 0) / total) * 100, color: DOSE_COLORS.Trapped },
    ];
  }, [result]);

  const maxCompDose = useMemo(() => {
    if (!result?.comparison) return 1;
    const totalDose = result.dose?.total_msv ?? 0;
    const compMax = Math.max(...result.comparison.map(c => c.dose_msv ?? 0), 0);
    return Math.max(compMax, totalDose, 1);
  }, [result]);

  const limitWarnings = useMemo(() => {
    if (!result?.dose || !result?.limits) return [];
    const warnings: { label: string; limit: number; exceeded: boolean }[] = [];
    const total = result.dose.total_msv ?? 0;
    if (result.limits.thirty_day_limit_msv != null) {
      warnings.push({ label: '30-Day Limit', limit: result.limits.thirty_day_limit_msv, exceeded: total > result.limits.thirty_day_limit_msv });
    }
    if (result.limits.annual_limit_msv != null) {
      warnings.push({ label: 'Annual Limit', limit: result.limits.annual_limit_msv, exceeded: total > result.limits.annual_limit_msv });
    }
    if (result.limits.career_limit_msv != null) {
      warnings.push({ label: 'Career Limit', limit: result.limits.career_limit_msv, exceeded: total > result.limits.career_limit_msv });
    }
    return warnings;
  }, [result]);

  if (loading && !result) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Calculating radiation environment...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: `linear-gradient(135deg, ${ACCENT}, ${ACCENT2})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Shield size={22} color="#fff" />
          </div>
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0, background: `linear-gradient(135deg, ${ACCENT}, ${ACCENT2})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Radiation Environment Calculator</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Estimate radiation dose and shielding effectiveness for space missions</p>

        {/* Inputs */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 20 }}>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Location</label>
            <select value={location} onChange={e => setLocation(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}>
              {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Duration: {duration} days</label>
            <input type="range" min={1} max={1000} value={duration}
              onChange={e => setDuration(Number(e.target.value))}
              style={{ width: '100%', accentColor: ACCENT }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
              <span>1 day</span><span>1000 days</span>
            </div>
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Shielding Material</label>
            <select value={material} onChange={e => setMaterial(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}>
              {MATERIALS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Shielding Thickness: {thickness} cm</label>
            <input type="range" min={0} max={50} step={0.5} value={thickness}
              onChange={e => setThickness(Number(e.target.value))}
              style={{ width: '100%', accentColor: ACCENT }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
              <span>0 cm</span><span>50 cm</span>
            </div>
          </div>
        </div>

        <button onClick={calculate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: `linear-gradient(135deg, ${ACCENT}, ${ACCENT2})`, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Shield size={20} />}
          {loading ? 'Calculating...' : 'Calculate Radiation Dose'}
        </button>

        {error && <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 10, marginBottom: 20, color: '#ef4444', fontSize: 14 }}>{error}</div>}

        {result && (
          <>
            {/* Location Info */}
            <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px 0' }}>{result.location?.name ?? '—'}</h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 12px 0' }}>{result.location?.description ?? ''}</p>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(4,1fr)', gap: 12 }}>
                {[
                  { label: 'Total Dose', value: result.dose?.total_msv != null ? `${result.dose.total_msv.toFixed(1)} mSv` : '—', highlight: true },
                  { label: 'Daily Rate', value: result.dose?.daily_rate_msv != null ? `${result.dose.daily_rate_msv.toFixed(3)} mSv/day` : '—' },
                  { label: 'Shielding Factor', value: result.shielding?.attenuation_factor != null ? `${(result.shielding.attenuation_factor * 100).toFixed(0)}% reduction` : '—' },
                  { label: 'Total (rem)', value: result.dose?.total_rem != null ? `${result.dose.total_rem.toFixed(2)} rem` : '—' },
                ].map(m => (
                  <div key={m.label} style={{ padding: 12, background: 'var(--bg-secondary)', borderRadius: 8, textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{m.label}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: m.highlight ? ACCENT : 'var(--text-primary)' }}>{m.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dose Breakdown */}
            {doseBreakdown.length > 0 && (
              <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 12px 0' }}>Dose Breakdown</h3>
                {/* Stacked bar */}
                <div style={{ height: 28, borderRadius: 8, overflow: 'hidden', display: 'flex', marginBottom: 12 }}>
                  {doseBreakdown.map(d => (
                    <div key={d.label} style={{ width: `${d.pct}%`, height: '100%', background: d.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600, color: '#fff', minWidth: d.pct > 5 ? 'auto' : 0 }}>
                      {d.pct > 10 ? `${d.pct.toFixed(0)}%` : ''}
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  {doseBreakdown.map(d => (
                    <div key={d.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                      <div style={{ width: 12, height: 12, borderRadius: 3, background: d.color }} />
                      <span style={{ color: 'var(--text-muted)' }}>{d.label}:</span>
                      <span style={{ fontWeight: 600 }}>{d.value.toFixed(1)} mSv</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Limit Warnings */}
            {limitWarnings.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
                {limitWarnings.map(w => (
                  <div key={w.label} style={{ padding: 12, borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10, background: w.exceeded ? '#7f1d1d20' : '#14532d20', border: `1px solid ${w.exceeded ? '#ef4444' : '#22c55e'}` }}>
                    {w.exceeded ? <AlertTriangle size={18} color="#ef4444" /> : <CheckCircle size={18} color="#22c55e" />}
                    <div>
                      <span style={{ fontSize: 13, fontWeight: 600, color: w.exceeded ? '#ef4444' : '#22c55e' }}>{w.label}: </span>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {result.dose?.total_msv != null ? result.dose.total_msv.toFixed(1) : '—'} / {w.limit.toLocaleString()} mSv
                        {w.exceeded ? ' — EXCEEDED' : ' — Within limit'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Comparison Chart */}
            {result.comparison && result.comparison.length > 0 && (
              <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 16px 0' }}>Dose Comparison</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* Add mission dose to comparison */}
                  {[{ name: `Your Mission (${result.duration_days}d)`, dose_msv: result.dose?.total_msv ?? 0, highlight: true }, ...result.comparison].map((c, i) => {
                    const pct = c.dose_msv != null ? Math.min((c.dose_msv / maxCompDose) * 100, 100) : 0;
                    const isHighlight = (c as any).highlight;
                    return (
                      <div key={i}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                          <span style={{ fontSize: 13, fontWeight: isHighlight ? 700 : 400, color: isHighlight ? ACCENT : 'var(--text-primary)' }}>{c.name}</span>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.dose_msv != null ? c.dose_msv.toFixed(1) : '—'} mSv</span>
                        </div>
                        <div style={{ height: 16, background: 'var(--bg-secondary)', borderRadius: 6, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pct}%`, background: isHighlight ? ACCENT : ACCENT2, borderRadius: 6, transition: 'width 0.5s ease' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Shielding Info */}
            {result.shielding && (
              <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 12px 0' }}>Shielding Details</h3>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(4,1fr)', gap: 12 }}>
                  {[
                    { label: 'Material', value: result.shielding.material ?? '—' },
                    { label: 'Thickness', value: result.shielding.thickness_cm != null ? `${result.shielding.thickness_cm} cm` : '—' },
                    { label: 'Density', value: result.shielding.density_gcm3 != null ? `${result.shielding.density_gcm3.toFixed(2)} g/cm3` : '—' },
                    { label: 'Areal Density', value: result.shielding.areal_density_gcm2 != null ? `${result.shielding.areal_density_gcm2.toFixed(1)} g/cm2` : '—' },
                  ].map(m => (
                    <div key={m.label} style={{ padding: 10, background: 'var(--bg-secondary)', borderRadius: 8, textAlign: 'center' }}>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{m.label}</div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{m.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recommendations */}
            {result.recommendations && result.recommendations.length > 0 && (
              <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Info size={16} /> Recommendations
                </h3>
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  {result.recommendations.map((r, i) => (
                    <li key={i} style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8, lineHeight: 1.5 }}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
