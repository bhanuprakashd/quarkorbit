'use client';

import { useState, useEffect } from 'react';
import { Radio, Satellite, ArrowRight, Check, X, Loader2, Zap, Signal } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Preset { name: string; params: Record<string, number> }
interface Result {
  link_closed: boolean; margin_db: number; eirp_dbw: number; fspl_db: number;
  received_power_dbw: number; eb_no_db: number; signal_travel_time_s: number;
  recommendation: string; frequency_band: string;
}

const PARAM_DEFS = [
  { group: 'Transmitter', fields: [
    { key: 'tx_power_w', label: 'TX Power (W)', min: 0.1, max: 1000, step: 0.1 },
    { key: 'tx_antenna_gain_dbi', label: 'TX Antenna Gain (dBi)', min: 0, max: 50, step: 0.5 },
    { key: 'tx_losses_db', label: 'TX Losses (dB)', min: 0, max: 5, step: 0.1 },
  ]},
  { group: 'Path', fields: [
    { key: 'frequency_mhz', label: 'Frequency (MHz)', min: 100, max: 100000, step: 1 },
    { key: 'distance_km', label: 'Distance (km)', min: 100, max: 25000000000, step: 100 },
  ]},
  { group: 'Receiver', fields: [
    { key: 'rx_antenna_gain_dbi', label: 'RX Antenna Gain (dBi)', min: 0, max: 80, step: 0.5 },
    { key: 'rx_noise_temp_k', label: 'RX Noise Temp (K)', min: 10, max: 1000, step: 1 },
    { key: 'rx_losses_db', label: 'RX Losses (dB)', min: 0, max: 5, step: 0.1 },
  ]},
  { group: 'Link', fields: [
    { key: 'data_rate_bps', label: 'Data Rate (bps)', min: 100, max: 1000000000, step: 100 },
    { key: 'required_eb_no_db', label: 'Required Eb/No (dB)', min: 0, max: 20, step: 0.1 },
    { key: 'atmospheric_loss_db', label: 'Atmospheric Loss (dB)', min: 0, max: 5, step: 0.1 },
  ]},
];

const DEFAULT_PARAMS: Record<string, number> = {
  tx_power_w: 10, tx_antenna_gain_dbi: 10, tx_losses_db: 1,
  frequency_mhz: 2200, distance_km: 500,
  rx_antenna_gain_dbi: 30, rx_noise_temp_k: 150, rx_losses_db: 0.5,
  data_rate_bps: 9600, required_eb_no_db: 10, atmospheric_loss_db: 0.5,
};

export default function LinkBudgetPage() {
  const isMobile = useIsMobile();
  const [params, setParams] = useState<Record<string, number>>(DEFAULT_PARAMS);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiQuery, setAiQuery] = useState('');
  const [aiResult, setAiResult] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    fetch('/api/link-budget?action=presets')
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(data => setPresets(data.presets ?? []))
      .catch(() => {});
  }, []);

  const handlePreset = (p: Preset) => {
    setActivePreset(p.name);
    setParams({ ...DEFAULT_PARAMS, ...p.params });
    setResult(null);
  };

  const calculate = () => {
    setLoading(true);
    const qs = Object.entries(params).map(([k, v]) => `${k}=${v}`).join('&');
    fetch(`/api/link-budget?action=calculate&${qs}`)
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(data => setResult(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const askAI = () => {
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    fetch(`/api/link-budget?action=ai&q=${encodeURIComponent(aiQuery)}`)
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(data => setAiResult(data.answer ?? data.error ?? 'No response'))
      .catch(e => setAiResult(String(e)))
      .finally(() => setAiLoading(false));
  };

  const setParam = (key: string, val: string) => {
    const n = parseFloat(val);
    if (!isNaN(n)) setParams(p => ({ ...p, [key]: n }));
  };

  const fmt = (n: number) => n >= 1e9 ? `${(n/1e9).toFixed(2)}G` : n >= 1e6 ? `${(n/1e6).toFixed(2)}M` : n >= 1e3 ? `${(n/1e3).toFixed(1)}k` : n.toFixed(2);

  const chainSteps = result ? [
    { label: 'EIRP', value: `${result.eirp_dbw.toFixed(1)} dBW`, icon: <Zap size={16} /> },
    { label: 'Path Loss', value: `${result.fspl_db.toFixed(1)} dB`, icon: <Radio size={16} /> },
    { label: 'Received', value: `${result.received_power_dbw.toFixed(1)} dBW`, icon: <Signal size={16} /> },
    { label: 'Eb/No', value: `${result.eb_no_db.toFixed(1)} dB`, icon: <Satellite size={16} /> },
    { label: 'Margin', value: `${result.margin_db >= 0 ? '+' : ''}${result.margin_db.toFixed(2)} dB`, icon: result.link_closed ? <Check size={16} /> : <X size={16} /> },
  ] : [];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      {/* Header */}
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Radio size={28} color="#06b6d4" />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Link Budget Calculator</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Satellite communication feasibility analysis</p>

        {/* AI Query Bar */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
          <input
            value={aiQuery} onChange={e => setAiQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && askAI()}
            placeholder="Ask: Can a 1W CubeSat at S-band reach a 3m dish from LEO?"
            style={{ flex: 1, padding: '10px 14px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 14, outline: 'none' }}
          />
          <button onClick={askAI} disabled={aiLoading}
            style={{ padding: '10px 18px', background: '#06b6d4', color: '#000', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, opacity: aiLoading ? 0.6 : 1 }}>
            {aiLoading ? <Loader2 size={16} className="spin" /> : <Zap size={16} />} Ask AI
          </button>
        </div>
        {aiResult && (
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid #06b6d4', borderRadius: 8, marginBottom: 20, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {aiResult}
          </div>
        )}

        {/* Presets */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24 }}>
          {presets.map(p => (
            <button key={p.name} onClick={() => handlePreset(p)}
              style={{ padding: '8px 16px', borderRadius: 20, border: activePreset === p.name ? '1px solid #06b6d4' : '1px solid var(--border-color)', background: activePreset === p.name ? '#06b6d415' : 'var(--bg-secondary)', color: activePreset === p.name ? '#06b6d4' : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
              {p.name}
            </button>
          ))}
        </div>

        {/* Parameters */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 24 }}>
          {PARAM_DEFS.map(g => (
            <div key={g.group} style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: '#06b6d4', marginBottom: 12, margin: '0 0 12px 0' }}>{g.group}</h3>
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

        {/* Calculate Button */}
        <button onClick={calculate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: '#06b6d4', color: '#000', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Satellite size={20} />}
          {loading ? 'Calculating...' : 'Calculate Link Budget'}
        </button>

        {/* Results */}
        {result && (
          <div style={{ marginBottom: 32 }}>
            {/* Status */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 20, background: result.link_closed ? '#06543410' : '#7f1d1d20', border: `2px solid ${result.link_closed ? '#22c55e' : '#ef4444'}`, borderRadius: 12, marginBottom: 20 }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: result.link_closed ? '#22c55e20' : '#ef444420' }}>
                {result.link_closed ? <Check size={28} color="#22c55e" /> : <X size={28} color="#ef4444" />}
              </div>
              <div>
                <div style={{ fontSize: 20, fontWeight: 700, color: result.link_closed ? '#22c55e' : '#ef4444' }}>
                  {result.link_closed ? 'LINK CLOSED' : 'LINK DOES NOT CLOSE'}
                </div>
                <div style={{ fontSize: 16, color: result.margin_db >= 0 ? '#22c55e' : '#ef4444', fontWeight: 600 }}>
                  Margin: {result.margin_db >= 0 ? '+' : ''}{result.margin_db.toFixed(2)} dB
                </div>
              </div>
            </div>

            {/* Chain Diagram */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isMobile ? 4 : 8, padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 20, overflowX: 'auto', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
              {chainSteps.map((s, i) => (
                <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 8 }}>
                  <div style={{ textAlign: 'center', padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 8, minWidth: 80 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: '#06b6d4', marginBottom: 4 }}>{s.icon} <span style={{ fontSize: 11, fontWeight: 600 }}>{s.label}</span></div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{s.value}</div>
                  </div>
                  {i < chainSteps.length - 1 && <ArrowRight size={16} color="var(--text-muted)" />}
                </div>
              ))}
            </div>

            {/* Metrics Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
              {[
                { label: 'EIRP', value: `${result.eirp_dbw.toFixed(1)} dBW` },
                { label: 'Free-Space Path Loss', value: `${result.fspl_db.toFixed(1)} dB` },
                { label: 'Received Power', value: `${result.received_power_dbw.toFixed(1)} dBW` },
                { label: 'Eb/No', value: `${result.eb_no_db.toFixed(1)} dB` },
                { label: 'Link Margin', value: `${result.margin_db >= 0 ? '+' : ''}${result.margin_db.toFixed(2)} dB` },
                { label: 'Signal Travel Time', value: result.signal_travel_time_s < 1 ? `${(result.signal_travel_time_s * 1000).toFixed(1)} ms` : `${result.signal_travel_time_s.toFixed(2)} s` },
              ].map(m => (
                <div key={m.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.label}</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#06b6d4' }}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* Band + Recommendation */}
            <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Signal size={16} color="#06b6d4" />
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Frequency Band:</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#06b6d4' }}>{result.frequency_band}</span>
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
