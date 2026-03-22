'use client';

import { useState } from 'react';
import { Loader2, Antenna, Zap } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const ACCENT = '#f97316';

interface AntennaResult {
  antenna_type: string;
  gain_dbi: number;
  beamwidth_deg: number;
  effective_area_m2: number;
  near_field_distance_m: number;
  recommendation: string;
  frequency_mhz: number;
  dimension_m: number;
}

const ANTENNA_TYPES = [
  { key: 'dipole', label: 'Dipole', desc: 'Simple half-wave antenna' },
  { key: 'yagi', label: 'Yagi', desc: 'Directional beam antenna' },
  { key: 'parabolic', label: 'Parabolic Dish', desc: 'High-gain reflector' },
  { key: 'helical', label: 'Helical', desc: 'Circular polarization' },
  { key: 'patch', label: 'Patch', desc: 'Flat microstrip antenna' },
  { key: 'horn', label: 'Horn', desc: 'Waveguide feed horn' },
];

export default function AntennaDesignerPage() {
  const isMobile = useIsMobile();
  const [antennaType, setAntennaType] = useState('parabolic');
  const [freqMhz, setFreqMhz] = useState(8400);
  const [dimensionM, setDimensionM] = useState(3.0);
  const [result, setResult] = useState<AntennaResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/antenna?type=${antennaType}&frequency_mhz=${freqMhz}&dimension_m=${dimensionM}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '72px' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Antenna size={28} color={ACCENT} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Antenna Design Assistant</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 24px 0', fontSize: 14 }}>Calculate antenna parameters for space communications</p>

        {/* Antenna type cards */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(3,1fr)', gap: 10, marginBottom: 24 }}>
          {ANTENNA_TYPES.map(t => (
            <button key={t.key} onClick={() => { setAntennaType(t.key); setResult(null); }}
              style={{ padding: 14, borderRadius: 10, border: antennaType === t.key ? `2px solid ${ACCENT}` : '1px solid var(--border-color)', background: antennaType === t.key ? `${ACCENT}12` : 'var(--bg-card)', cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: antennaType === t.key ? ACCENT : 'var(--text-primary)', marginBottom: 4 }}>{t.label}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.desc}</div>
            </button>
          ))}
        </div>

        {/* Inputs */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14, marginBottom: 20 }}>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Frequency (MHz)</label>
            <input type="number" value={freqMhz} onChange={e => setFreqMhz(parseFloat(e.target.value) || 0)}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Dimension (m)</label>
            <input type="number" value={dimensionM} onChange={e => setDimensionM(parseFloat(e.target.value) || 0)} step={0.1}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
          </div>
        </div>

        <button onClick={calculate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: ACCENT, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Zap size={20} />}
          {loading ? 'Calculating...' : 'Design Antenna'}
        </button>

        {error && <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 10, marginBottom: 20, color: '#ef4444', fontSize: 14 }}>{error}</div>}

        {result && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(4,1fr)', gap: 12, marginBottom: 24 }}>
              {[
                { label: 'Gain', value: `${result.gain_dbi.toFixed(1)} dBi` },
                { label: 'Beamwidth', value: `${result.beamwidth_deg.toFixed(1)}°` },
                { label: 'Effective Area', value: `${result.effective_area_m2.toFixed(3)} m²` },
                { label: 'Near Field', value: `${result.near_field_distance_m.toFixed(2)} m` },
              ].map(m => (
                <div key={m.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.label}</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: ACCENT }}>{m.value}</div>
                </div>
              ))}
            </div>

            {result.recommendation && (
              <div style={{ padding: 16, background: 'var(--bg-card)', border: `1px solid ${ACCENT}40`, borderRadius: 10 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 8px 0' }}>Recommendation</h3>
                <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.6, margin: 0 }}>{result.recommendation}</p>
              </div>
            )}
          </>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
