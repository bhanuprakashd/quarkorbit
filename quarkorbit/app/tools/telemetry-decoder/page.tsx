'use client';

import { useState, useEffect } from 'react';
import { Loader2, Radio, ChevronDown, ChevronUp, Satellite } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const ACCENT = '#06b6d4';
const CATEGORIES = [
  { label: 'All', value: 'all' },
  { label: 'Amateur', value: 'amateur' },
  { label: 'CubeSat', value: 'cubesat' },
  { label: 'Weather', value: 'weather' },
  { label: 'Navigation', value: 'navigation' },
  { label: 'Deep Space', value: 'deep_space' },
  { label: 'Commercial', value: 'commercial' },
  { label: 'Scientific', value: 'scientific' },
  { label: 'Crewed', value: 'crewed' },
];

interface Beacon {
  frequency_mhz: number;
  mode: string;
  protocol: string;
  status?: string;
  callsign?: string;
}

interface TelemetrySat {
  name: string;
  norad_id?: number;
  category: string;
  description: string;
  beacons: Beacon[];
}

export default function TelemetryDecoderPage() {
  const isMobile = useIsMobile();
  const [satellites, setSatellites] = useState<TelemetrySat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const r = await fetch(`/api/telemetry?category=${category}`);
        if (!r.ok) throw new Error(`Server error (${r.status})`);
        const data = await r.json();
        if (data.error) throw new Error(data.error);
        setSatellites(data.satellites ?? data.results ?? []);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [category]);

  if (loading && satellites.length === 0) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading telemetry data...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  if (error && satellites.length === 0) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Radio size={28} color={ACCENT} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Satellite Telemetry Decoder</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Decode satellite downlink protocols and frequencies</p>

        {/* Category pills */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24 }}>
          {CATEGORIES.map(c => (
            <button key={c.value} onClick={() => setCategory(c.value)}
              style={{ padding: '8px 16px', borderRadius: 20, border: category === c.value ? `1px solid ${ACCENT}` : '1px solid var(--border-color)', background: category === c.value ? `${ACCENT}15` : 'var(--bg-secondary)', color: category === c.value ? ACCENT : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              {c.label}
            </button>
          ))}
        </div>

        {loading && <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}><Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} /></div>}

        {/* Satellite cards */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 14 }}>
          {satellites.map(sat => {
            const isOpen = expanded === sat.name;
            const beacons = sat.beacons || [];
            const primary = beacons[0];
            return (
              <div key={sat.name} onClick={() => setExpanded(isOpen ? null : sat.name)}
                style={{ padding: 16, background: 'var(--bg-card)', border: isOpen ? `1px solid ${ACCENT}` : '1px solid var(--border-color)', borderRadius: 12, cursor: 'pointer', transition: 'border-color 0.2s' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <Satellite size={16} color={ACCENT} />
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{sat.name}</span>
                      {sat.norad_id && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>NORAD {sat.norad_id}</span>}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                      {primary && (
                        <>
                          <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600, background: `${ACCENT}15`, color: ACCENT }}>{primary.frequency_mhz} MHz</span>
                          <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600, background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>{primary.mode}</span>
                          <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600, background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>{primary.protocol}</span>
                        </>
                      )}
                      <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600, background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>{sat.category}</span>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>{sat.description}</p>
                  </div>
                  {isOpen ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
                </div>

                {isOpen && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Beacons ({beacons.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {beacons.map((b, i) => (
                        <div key={i} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT, minWidth: 80 }}>{b.frequency_mhz} MHz</span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{b.mode}</span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>· {b.protocol}</span>
                          {b.status && <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: b.status === 'active' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: b.status === 'active' ? '#22c55e' : '#ef4444' }}>{b.status}</span>}
                          {b.callsign && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>· {b.callsign}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {satellites.length === 0 && !loading && (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No satellites found for this category.</div>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
