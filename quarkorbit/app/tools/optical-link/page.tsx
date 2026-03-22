'use client';

import { useState, useEffect } from 'react';
import { Zap, ArrowRight, Check, X, Loader2, Eye, Sun } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Preset { id: string; name: string; description: string }
interface Result {
  link_feasible: boolean; status: string; recommendation: string;
  beam_divergence_urad: number; beam_footprint_km: number;
  tx_gain_db: number; rx_gain_db: number; tx_power_dbw: number;
  fspl_db: number; pointing_loss_db: number; total_loss_db: number;
  received_power_dbw: number; photons_per_second: number;
  achievable_data_rate_bps: number; data_rate_display: string; margin_db: number;
  signal_travel_time_display: string; wavelength_nm: number; frequency_thz: number;
  atmospheric_seeing: string; atmospheric_transmission_db: number;
  turbulence_loss_db: number; scintillation_loss_db: number;
}

const PARAM_DEFS = [
  { group: 'Transmitter', fields: [
    { key: 'tx_power_w', label: 'TX Power (W)', min: 0.01, max: 100, step: 0.01 },
    { key: 'tx_aperture_m', label: 'TX Aperture (m)', min: 0.01, max: 2, step: 0.01 },
  ]},
  { group: 'Optical Path', fields: [
    { key: 'wavelength_nm', label: 'Wavelength (nm)', min: 500, max: 2000, step: 1 },
    { key: 'distance_km', label: 'Distance (km)', min: 100, max: 1000000000, step: 100 },
  ]},
  { group: 'Receiver', fields: [
    { key: 'rx_aperture_m', label: 'RX Aperture (m)', min: 0.01, max: 10, step: 0.01 },
    { key: 'pointing_accuracy_urad', label: 'Pointing Accuracy (urad)', min: 0.1, max: 50, step: 0.1 },
  ]},
];

const SEEING_OPTIONS = ['space', 'excellent', 'good', 'moderate', 'poor'];

const DEFAULT_PARAMS: Record<string, number> = {
  tx_power_w: 0.5, tx_aperture_m: 0.108, wavelength_nm: 1550,
  distance_km: 36000, rx_aperture_m: 0.108, pointing_accuracy_urad: 2.0,
};

export default function OpticalLinkPage() {
  const isMobile = useIsMobile();
  const [params, setParams] = useState<Record<string, number>>(DEFAULT_PARAMS);
  const [seeing, setSeeing] = useState('good');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/optical-link?action=presets')
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => setPresets(data.presets ?? []))
      .catch(() => {});
  }, []);

  const handlePreset = (p: Preset) => {
    setActivePreset(p.id);
    setResult(null);
    // Load preset by calculating with preset param
    setLoading(true);
    fetch(`/api/optical-link?action=calculate&preset=${p.id}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => {
        setResult(data);
        if (data.inputs) {
          setParams({
            tx_power_w: data.inputs.tx_power_w,
            tx_aperture_m: data.inputs.tx_aperture_m,
            wavelength_nm: data.inputs.wavelength_nm,
            distance_km: data.inputs.distance_km,
            rx_aperture_m: data.inputs.rx_aperture_m,
            pointing_accuracy_urad: data.inputs.pointing_accuracy_urad,
          });
          setSeeing(data.inputs.atmospheric_seeing || 'good');
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const calculate = () => {
    setLoading(true);
    const qs = Object.entries(params).map(([k, v]) => `${k}=${v}`).join('&');
    fetch(`/api/optical-link?action=calculate&${qs}&atmospheric_seeing=${seeing}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => setResult(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const setParam = (key: string, val: string) => {
    const n = parseFloat(val);
    if (!isNaN(n)) setParams(p => ({ ...p, [key]: n }));
  };

  const ACCENT = '#a855f7';

  const chainSteps = result ? [
    { label: 'TX Gain', value: `${result.tx_gain_db.toFixed(1)} dB` },
    { label: 'FSPL', value: `${result.fspl_db.toFixed(1)} dB` },
    { label: 'Pointing', value: `${result.pointing_loss_db.toFixed(1)} dB` },
    { label: 'Atmosphere', value: `${result.atmospheric_transmission_db.toFixed(1)} dB` },
    { label: 'Data Rate', value: result.data_rate_display },
  ] : [];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Eye size={28} color={ACCENT} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Optical Link Calculator</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Laser/optical communication link budget for space missions</p>

        {/* Presets */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24 }}>
          {presets.map(p => (
            <button key={p.id} onClick={() => handlePreset(p)}
              style={{ padding: '8px 16px', borderRadius: 20, border: activePreset === p.id ? `1px solid ${ACCENT}` : '1px solid var(--border-color)', background: activePreset === p.id ? `${ACCENT}15` : 'var(--bg-secondary)', color: activePreset === p.id ? ACCENT : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
              {p.name}
            </button>
          ))}
        </div>

        {/* Parameters */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: 16, marginBottom: 24 }}>
          {PARAM_DEFS.map(g => (
            <div key={g.group} style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, marginBottom: 12, margin: '0 0 12px 0' }}>{g.group}</h3>
              {g.fields.map(f => (
                <div key={f.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <label style={{ fontSize: 13, color: 'var(--text-muted)' }}>{f.label}</label>
                  <input type="number" value={params[f.key]} onChange={e => setParam(f.key, e.target.value)}
                    min={f.min} max={f.max} step={f.step}
                    style={{ width: 120, padding: '6px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 13, textAlign: 'right', outline: 'none' }}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Seeing selector */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ fontSize: 13, color: 'var(--text-muted)', marginRight: 12 }}>Atmospheric Seeing:</label>
          {SEEING_OPTIONS.map(s => (
            <button key={s} onClick={() => setSeeing(s)}
              style={{ padding: '6px 14px', marginRight: 8, borderRadius: 16, border: seeing === s ? `1px solid ${ACCENT}` : '1px solid var(--border-color)', background: seeing === s ? `${ACCENT}15` : 'var(--bg-secondary)', color: seeing === s ? ACCENT : 'var(--text-muted)', fontSize: 12, fontWeight: 500, cursor: 'pointer', textTransform: 'capitalize' }}>
              {s}
            </button>
          ))}
        </div>

        {/* Calculate Button */}
        <button onClick={calculate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: ACCENT, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Zap size={20} />}
          {loading ? 'Calculating...' : 'Calculate Optical Link'}
        </button>

        {/* Results */}
        {result && (
          <div style={{ marginBottom: 32 }}>
            {/* Status */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 20, background: result.link_feasible ? '#06543410' : '#7f1d1d20', border: `2px solid ${result.link_feasible ? '#22c55e' : '#ef4444'}`, borderRadius: 12, marginBottom: 20 }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: result.link_feasible ? '#22c55e20' : '#ef444420' }}>
                {result.link_feasible ? <Check size={28} color="#22c55e" /> : <X size={28} color="#ef4444" />}
              </div>
              <div>
                <div style={{ fontSize: 20, fontWeight: 700, color: result.link_feasible ? '#22c55e' : '#ef4444' }}>{result.status}</div>
                <div style={{ fontSize: 16, fontWeight: 600, color: ACCENT }}>{result.data_rate_display}</div>
              </div>
            </div>

            {/* Chain */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isMobile ? 4 : 8, padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 20, overflowX: 'auto', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
              {chainSteps.map((s, i) => (
                <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 8 }}>
                  <div style={{ textAlign: 'center', padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 8, minWidth: 80 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: ACCENT, marginBottom: 4 }}>{s.label}</div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{s.value}</div>
                  </div>
                  {i < chainSteps.length - 1 && <ArrowRight size={16} color="var(--text-muted)" />}
                </div>
              ))}
            </div>

            {/* Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
              {[
                { label: 'Beam Divergence', value: `${result.beam_divergence_urad.toFixed(1)} urad` },
                { label: 'Beam Footprint', value: `${result.beam_footprint_km.toFixed(2)} km` },
                { label: 'Received Power', value: `${result.received_power_dbw.toFixed(1)} dBW` },
                { label: 'Photons/sec', value: result.photons_per_second.toExponential(2) },
                { label: 'TX Gain', value: `${result.tx_gain_db.toFixed(1)} dB` },
                { label: 'RX Gain', value: `${result.rx_gain_db.toFixed(1)} dB` },
                { label: 'Total Loss', value: `${result.total_loss_db.toFixed(1)} dB` },
                { label: 'Travel Time', value: result.signal_travel_time_display },
              ].map(m => (
                <div key={m.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: ACCENT }}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* Atmospheric + Recommendation */}
            <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Sun size={16} color={ACCENT} />
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Seeing:</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: ACCENT }}>{result.atmospheric_seeing}</span>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 16 }}>Wavelength:</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: ACCENT }}>{result.wavelength_nm} nm ({result.frequency_thz} THz)</span>
              </div>
              <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.6, margin: 0 }}>{result.recommendation}</p>
            </div>
          </div>
        )}
      </div>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg) } }
        .spin { animation: spin 1s linear infinite; }
        input[type=number]::-webkit-inner-spin-button { opacity: 0.5; }
      `}</style>
    </div>
  );
}
