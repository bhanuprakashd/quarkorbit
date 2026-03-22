'use client';

import { useState, useCallback } from 'react';
import { Loader2, Atom, ChevronDown, ChevronUp, Zap, Star } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const ACCENT = '#8b5cf6';
const ACCENT2 = '#3b82f6';

interface Destination {
  name: string;
  delta_v_kms: number;
  distance_km: number;
}

interface PropulsionSystem {
  name: string;
  type: string;
  isp_s: number;
  exhaust_velocity_kms: number;
  thrust_n: number;
  mass_ratio: number;
  fuel_mass_kg: number;
  total_mass_kg: number;
  trip_time_days: number;
  trip_time_display: string;
  status: string;
  description: string;
  advantages: string[];
  disadvantages: string[];
}

interface PropulsionResult {
  destination: Destination;
  payload_kg: number;
  propulsion_systems: PropulsionSystem[];
  comparison_chart: { labels: string[]; trip_times: number[]; fuel_masses: number[] };
}

const DESTINATIONS = ['Mars', 'Jupiter', 'Saturn', 'Alpha Centauri'];

const PRESETS = [
  { name: 'Mars Probe', dest: 'Mars', mass: 500 },
  { name: 'Europa Orbiter', dest: 'Jupiter', mass: 2000 },
  { name: 'Interstellar Probe', dest: 'Alpha Centauri', mass: 100 },
];

const STATUS_COLORS: Record<string, string> = {
  Operational: '#22c55e',
  'In Development': '#f59e0b',
  Theoretical: '#8b5cf6',
};

export default function NuclearPropulsionPage() {
  const isMobile = useIsMobile();
  const [destination, setDestination] = useState('Mars');
  const [payloadKg, setPayloadKg] = useState(1000);
  const [result, setResult] = useState<PropulsionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const calculate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/nuclear-propulsion?destination=${encodeURIComponent(destination)}&payload_kg=${payloadKg}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
      setExpanded({});
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [destination, payloadKg]);

  const handlePreset = (p: typeof PRESETS[0]) => {
    setDestination(p.dest);
    setPayloadKg(p.mass);
    setResult(null);
  };

  const optimalIdx = result?.propulsion_systems
    ? result.propulsion_systems.reduce((best, s, i, arr) => (s.trip_time_days > 0 && s.trip_time_days < (arr[best]?.trip_time_days || Infinity)) ? i : best, 0)
    : -1;

  const maxTripTime = result?.propulsion_systems
    ? Math.max(...result.propulsion_systems.filter(s => s.trip_time_days > 0).map(s => s.trip_time_days), 1)
    : 1;

  const barColor = (s: PropulsionSystem) => {
    if (s.status === 'Operational') return '#22c55e';
    if (s.status === 'In Development') return '#f59e0b';
    return '#8b5cf6';
  };

  if (loading && !result) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Calculating propulsion options...</p>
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
            <Atom size={22} color="#fff" />
          </div>
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0, background: `linear-gradient(135deg, ${ACCENT}, ${ACCENT2})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Nuclear Propulsion Lab</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Compare propulsion systems for interplanetary and interstellar missions</p>

        {/* Quick Presets */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24 }}>
          {PRESETS.map(p => (
            <button key={p.name} onClick={() => handlePreset(p)}
              style={{ padding: '8px 16px', borderRadius: 20, border: (destination === p.dest && payloadKg === p.mass) ? `1px solid ${ACCENT}` : '1px solid var(--border-color)', background: (destination === p.dest && payloadKg === p.mass) ? `${ACCENT}15` : 'var(--bg-secondary)', color: (destination === p.dest && payloadKg === p.mass) ? ACCENT : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              {p.name} ({p.mass} kg)
            </button>
          ))}
        </div>

        {/* Inputs */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 20 }}>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Destination</label>
            <select value={destination} onChange={e => setDestination(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}>
              {DESTINATIONS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Payload Mass: {payloadKg.toLocaleString()} kg</label>
            <input type="range" min={100} max={100000} step={100} value={payloadKg}
              onChange={e => setPayloadKg(Number(e.target.value))}
              style={{ width: '100%', accentColor: ACCENT }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
              <span>100 kg</span><span>100,000 kg</span>
            </div>
          </div>
        </div>

        <button onClick={calculate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: `linear-gradient(135deg, ${ACCENT}, ${ACCENT2})`, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Zap size={20} />}
          {loading ? 'Calculating...' : 'Calculate Propulsion Options'}
        </button>

        {error && <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 10, marginBottom: 20, color: '#ef4444', fontSize: 14 }}>{error}</div>}

        {result && (
          <>
            {/* Mission Info */}
            <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24, display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(3,1fr)', gap: 12 }}>
              {[
                { label: 'Destination', value: result.destination?.name ?? '—' },
                { label: 'Delta-V Required', value: result.destination?.delta_v_kms != null ? `${result.destination.delta_v_kms.toFixed(1)} km/s` : '—' },
                { label: 'Distance', value: result.destination?.distance_km != null ? `${result.destination.distance_km.toExponential(2)} km` : '—' },
              ].map(m => (
                <div key={m.label} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{m.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: ACCENT }}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* Comparison Chart */}
            <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24 }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 16px 0' }}>Trip Time Comparison</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {result.propulsion_systems?.map((s, i) => {
                  const pct = s.trip_time_days > 0 ? Math.min((s.trip_time_days / maxTripTime) * 100, 100) : 0;
                  return (
                    <div key={i}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 13, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                          {s.name}
                          {i === optimalIdx && <Star size={14} color="#f59e0b" fill="#f59e0b" />}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.trip_time_display ?? '—'}</span>
                      </div>
                      <div style={{ height: 20, background: 'var(--bg-secondary)', borderRadius: 6, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: barColor(s), borderRadius: 6, transition: 'width 0.5s ease' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 16, marginTop: 14 }}>
                {Object.entries(STATUS_COLORS).map(([label, color]) => (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>
                    <div style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
                    {label}
                  </div>
                ))}
              </div>
            </div>

            {/* Propulsion Cards */}
            <h3 style={{ fontSize: 16, fontWeight: 600, margin: '0 0 12px 0' }}>Propulsion Systems</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {result.propulsion_systems?.map((s, i) => {
                const isOptimal = i === optimalIdx;
                const isOpen = expanded[i] ?? false;
                return (
                  <div key={i} style={{ padding: 16, background: 'var(--bg-card)', border: isOptimal ? `2px solid ${ACCENT}` : '1px solid var(--border-color)', borderRadius: 10, position: 'relative' }}>
                    {isOptimal && (
                      <div style={{ position: 'absolute', top: -10, right: 16, background: ACCENT, color: '#fff', fontSize: 11, fontWeight: 700, padding: '2px 10px', borderRadius: 10 }}>
                        OPTIMAL
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <h4 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px 0' }}>{s.name}</h4>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.type}</span>
                      </div>
                      <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, color: STATUS_COLORS[s.status] ?? 'var(--text-muted)', background: `${STATUS_COLORS[s.status] ?? '#888'}15`, border: `1px solid ${STATUS_COLORS[s.status] ?? '#888'}40` }}>
                        {s.status}
                      </span>
                    </div>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '8px 0 12px 0' }}>{s.description}</p>

                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(4,1fr)', gap: 8, marginBottom: 8 }}>
                      {[
                        { label: 'Specific Impulse', value: s.isp_s != null ? `${s.isp_s.toLocaleString()} s` : '—' },
                        { label: 'Thrust', value: s.thrust_n != null ? `${s.thrust_n.toLocaleString()} N` : '—' },
                        { label: 'Fuel Mass', value: s.fuel_mass_kg != null ? `${s.fuel_mass_kg.toLocaleString()} kg` : '—' },
                        { label: 'Trip Time', value: s.trip_time_display ?? '—' },
                      ].map(m => (
                        <div key={m.label} style={{ padding: 10, background: 'var(--bg-secondary)', borderRadius: 8, textAlign: 'center' }}>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{m.label}</div>
                          <div style={{ fontSize: 14, fontWeight: 600 }}>{m.value}</div>
                        </div>
                      ))}
                    </div>

                    <button onClick={() => setExpanded(prev => ({ ...prev, [i]: !prev[i] }))}
                      style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: ACCENT, fontSize: 13, cursor: 'pointer', padding: '4px 0', fontWeight: 500 }}>
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      {isOpen ? 'Hide Details' : 'Show Details'}
                    </button>

                    {isOpen && (
                      <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
                        <div>
                          <h5 style={{ fontSize: 12, fontWeight: 600, color: '#22c55e', margin: '0 0 6px 0', textTransform: 'uppercase' }}>Advantages</h5>
                          <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
                            {(s.advantages ?? []).map((a, j) => <li key={j} style={{ marginBottom: 4 }}>{a}</li>)}
                          </ul>
                        </div>
                        <div>
                          <h5 style={{ fontSize: 12, fontWeight: 600, color: '#ef4444', margin: '0 0 6px 0', textTransform: 'uppercase' }}>Disadvantages</h5>
                          <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
                            {(s.disadvantages ?? []).map((d, j) => <li key={j} style={{ marginBottom: 4 }}>{d}</li>)}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
