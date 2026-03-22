'use client';

import { useState } from 'react';
import { Loader2, Shield, Play, Lock, Key, Eye, CheckCircle } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const ACCENT = '#ec4899';

interface QKDResult {
  raw_key_rate_bps?: number;
  raw_detection_rate_hz?: number;
  sifted_key_rate_bps?: number;
  sifted_key_rate_hz?: number;
  secure_key_rate_bps?: number;
  qber?: number;
  distance_km?: number;
  inputs?: { distance_km?: number };
  protocol_steps: { step: number; name: string; description: string }[];
}

const PRESETS = [
  { name: 'LEO QKD (Micius)', distance_km: 500, photon_rate: 1e9, detector_efficiency: 0.1, atmospheric_loss: 0.5 },
  { name: 'GEO QKD', distance_km: 35786, photon_rate: 1e10, detector_efficiency: 0.15, atmospheric_loss: 0.6 },
  { name: 'Ground Relay', distance_km: 100, photon_rate: 1e8, detector_efficiency: 0.2, atmospheric_loss: 0.1 },
];

const BB84_STEPS = [
  { step: 1, icon: <Key size={18} />, name: 'Photon Transmission', description: 'Alice sends single photons encoded in random bases (rectilinear + or diagonal x) with random bit values.' },
  { step: 2, icon: <Eye size={18} />, name: 'Measurement', description: 'Bob independently chooses a random basis for each photon and records the measurement result.' },
  { step: 3, icon: <Shield size={18} />, name: 'Basis Reconciliation', description: 'Alice and Bob publicly compare their basis choices (not bit values). They keep only bits where bases matched (~50%).' },
  { step: 4, icon: <Lock size={18} />, name: 'Error Estimation', description: 'A random subset of sifted bits is compared to estimate the Quantum Bit Error Rate (QBER). High QBER indicates eavesdropping.' },
  { step: 5, icon: <CheckCircle size={18} />, name: 'Privacy Amplification', description: 'Hash functions compress the key to remove any information an eavesdropper may have gained, producing the final secure key.' },
];

export default function QKDSimulatorPage() {
  const isMobile = useIsMobile();
  const [distKm, setDistKm] = useState(500);
  const [photonRate, setPhotonRate] = useState(1e9);
  const [detEff, setDetEff] = useState(0.1);
  const [atmLoss, setAtmLoss] = useState(0.5);
  const [result, setResult] = useState<QKDResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const handlePreset = (p: typeof PRESETS[0]) => {
    setActivePreset(p.name);
    setDistKm(p.distance_km);
    setPhotonRate(p.photon_rate);
    setDetEff(p.detector_efficiency);
    setAtmLoss(p.atmospheric_loss);
    setResult(null);
  };

  const simulate = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/qkd?distance_km=${distKm}&photon_rate=${photonRate}&detector_efficiency=${detEff}&atmospheric_loss=${atmLoss}`);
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

  const fmtRate = (n: number | null | undefined) => {
    if (n == null || isNaN(n)) return 'N/A';
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)} Mbps`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(2)} kbps`;
    return `${n.toFixed(2)} bps`;
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Shield size={28} color={ACCENT} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Quantum Key Distribution Simulator</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Simulate BB84 quantum key distribution for satellite links</p>

        {/* Presets */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24 }}>
          {PRESETS.map(p => (
            <button key={p.name} onClick={() => handlePreset(p)}
              style={{ padding: '8px 16px', borderRadius: 20, border: activePreset === p.name ? `1px solid ${ACCENT}` : '1px solid var(--border-color)', background: activePreset === p.name ? `${ACCENT}15` : 'var(--bg-secondary)', color: activePreset === p.name ? ACCENT : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              {p.name}
            </button>
          ))}
        </div>

        {/* Inputs */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2,1fr)', gap: 14, marginBottom: 20 }}>
          {[
            { label: 'Distance (km)', value: distKm, set: (v: string) => setDistKm(parseFloat(v) || 0) },
            { label: 'Photon Rate (photons/s)', value: photonRate, set: (v: string) => setPhotonRate(parseFloat(v) || 0) },
            { label: 'Detector Efficiency (0-1)', value: detEff, set: (v: string) => setDetEff(parseFloat(v) || 0), step: 0.01 },
            { label: 'Atmospheric Loss (dB)', value: atmLoss, set: (v: string) => setAtmLoss(parseFloat(v) || 0), step: 0.1 },
          ].map(f => (
            <div key={f.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>{f.label}</label>
              <input type="number" value={f.value} onChange={e => f.set(e.target.value)} step={(f as any).step}
                style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
            </div>
          ))}
        </div>

        <button onClick={simulate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: ACCENT, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Play size={20} />}
          {loading ? 'Simulating...' : 'Run QKD Simulation'}
        </button>

        {error && <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 10, marginBottom: 20, color: '#ef4444', fontSize: 14 }}>{error}</div>}

        {result && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(5,1fr)', gap: 12, marginBottom: 24 }}>
              {[
                { label: 'Raw Key Rate', value: fmtRate(result.raw_detection_rate_hz ?? result.raw_key_rate_bps) },
                { label: 'Sifted Key Rate', value: fmtRate(result.sifted_key_rate_hz ?? result.sifted_key_rate_bps) },
                { label: 'Secure Key Rate', value: fmtRate(result.secure_key_rate_bps) },
                { label: 'QBER', value: `${((result.qber ?? 0) * 100).toFixed(2)}%` },
                { label: 'Distance', value: `${(result.inputs?.distance_km ?? result.distance_km ?? 0).toLocaleString()} km` },
              ].map(m => (
                <div key={m.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: ACCENT }}>{m.value}</div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* BB84 Protocol Steps */}
        <div style={{ padding: 20, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: ACCENT, margin: '0 0 16px 0' }}>BB84 Protocol Steps</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {BB84_STEPS.map((s, i) => (
              <div key={s.step} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: `${ACCENT}18`, border: `1px solid ${ACCENT}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: ACCENT }}>
                  {s.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>Step {s.step}: {s.name}</div>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0, lineHeight: 1.6 }}>{s.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
