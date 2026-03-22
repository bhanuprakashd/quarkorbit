'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Loader2, Waves, Play } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const ACCENT = '#8b5cf6';

interface DopplerResult {
  original_frequency_hz: number;
  shifted_frequency_hz: number;
  doppler_shift_hz: number;
  fractional_shift: number;
  max_doppler_hz: number;
  velocity_km_s: number;
  altitude_km: number;
}

const PRESETS = [
  { name: 'ISS', frequency_mhz: 437, altitude_km: 420 },
  { name: 'LEO 400km', frequency_mhz: 145, altitude_km: 400 },
  { name: 'LEO 800km', frequency_mhz: 2200, altitude_km: 800 },
  { name: 'GEO', frequency_mhz: 12000, altitude_km: 35786 },
  { name: 'Lunar', frequency_mhz: 2200, altitude_km: 384400 },
  { name: 'Mars', frequency_mhz: 8400, altitude_km: 225000000 },
];

export default function DopplerCalculatorPage() {
  const isMobile = useIsMobile();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [freqMhz, setFreqMhz] = useState(437);
  const [altKm, setAltKm] = useState(400);
  const [velKmS, setVelKmS] = useState('');
  const [result, setResult] = useState<DopplerResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const calculate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ frequency_mhz: String(freqMhz) });
      if (velKmS) params.set('velocity_km_s', velKmS);
      else params.set('altitude_km', String(altKm));
      const r = await fetch(`/api/doppler?${params}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [freqMhz, altKm, velKmS]);

  const handlePreset = (p: typeof PRESETS[0]) => {
    setActivePreset(p.name);
    setFreqMhz(p.frequency_mhz);
    setAltKm(p.altitude_km);
    setVelKmS('');
    setResult(null);
  };

  // Draw Doppler S-curve
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !result) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();

    // zero line
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    ctx.setLineDash([]);

    // S-curve
    const maxD = result.max_doppler_hz || 1;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= w; i++) {
      const t = (i / w) * Math.PI - Math.PI / 2;
      const doppler = maxD * Math.cos(t);
      const y = h / 2 - (doppler / maxD) * (h / 2 - 20);
      i === 0 ? ctx.moveTo(i, y) : ctx.lineTo(i, y);
    }
    ctx.stroke();

    // labels
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '11px sans-serif';
    ctx.fillText(`+${(maxD / 1000).toFixed(1)} kHz`, 4, 16);
    ctx.fillText(`-${(maxD / 1000).toFixed(1)} kHz`, 4, h - 6);
    ctx.fillText('AOS', 4, h / 2 - 4);
    ctx.fillText('TCA', w / 2 - 10, h / 2 - 4);
    ctx.fillText('LOS', w - 28, h / 2 - 4);
  }, [result]);

  const fmt = (n: number) => {
    if (n == null || isNaN(n)) return '—';
    if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(2)} MHz`;
    if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(2)} kHz`;
    return `${n.toFixed(2)} Hz`;
  };

  if (loading && !result) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Calculating...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Waves size={28} color={ACCENT} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Doppler Shift Calculator</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Calculate frequency shifts for satellite passes</p>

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
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
          {[
            { label: 'Frequency (MHz)', value: freqMhz, set: (v: string) => setFreqMhz(parseFloat(v) || 0) },
            { label: 'Altitude (km)', value: altKm, set: (v: string) => setAltKm(parseFloat(v) || 0) },
            { label: 'Velocity (km/s) [optional]', value: velKmS, set: setVelKmS },
          ].map(f => (
            <div key={f.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>{f.label}</label>
              <input type="number" value={f.value} onChange={e => f.set(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
            </div>
          ))}
        </div>

        <button onClick={calculate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: ACCENT, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Play size={20} />}
          {loading ? 'Calculating...' : 'Calculate Doppler Shift'}
        </button>

        {error && <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 10, marginBottom: 20, color: '#ef4444', fontSize: 14 }}>{error}</div>}

        {result && (
          <>
            {/* Results grid */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(4,1fr)', gap: 12, marginBottom: 24 }}>
              {[
                { label: 'Shifted Frequency', value: result.shifted_frequency_hz != null ? `${(result.shifted_frequency_hz / 1e6).toFixed(6)} MHz` : '—' },
                { label: 'Doppler Shift', value: result.doppler_shift_hz != null ? fmt(result.doppler_shift_hz) : '—' },
                { label: 'Fractional Shift', value: result.fractional_shift != null ? result.fractional_shift.toExponential(3) : '—' },
                { label: 'Max Doppler (pass)', value: result.max_doppler_hz != null ? fmt(result.max_doppler_hz) : '—' },
              ].map(m => (
                <div key={m.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: ACCENT }}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* Doppler curve */}
            <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 12px 0' }}>Doppler Curve During Pass</h3>
              <canvas ref={canvasRef} width={isMobile ? 340 : 800} height={200}
                style={{ width: '100%', height: 200, borderRadius: 8, background: 'var(--bg-secondary)' }} />
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, marginBottom: 0 }}>
                S-curve showing Doppler shift from AOS (acquisition) through TCA (closest approach) to LOS (loss of signal)
              </p>
            </div>
          </>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
