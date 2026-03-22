'use client';

import { useState, useEffect } from 'react';
import { Network, Loader2, ArrowRight, Clock, Globe, Satellite, Radio } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Node { id: string; name: string; type: string; status: string }
interface Hop { from: string; from_name?: string; to: string; to_name?: string; distance_km: number; delay_s?: number; hop_total_s?: number; cumulative_s?: number; protocol: string; protocol_name?: string; data_volume_mb: number; light_time_display?: string; hop_total_display?: string; description?: string }
interface TimelineEntry { node: string; arrival_s: number; label: string }
interface Summary { total_hops?: number; total_distance_km?: number; total_distance_display?: string; total_time_s?: number; total_time_display?: string }
interface Result { nodes: Node[]; hops: Hop[]; timeline?: TimelineEntry[]; total_delay_s?: number; total_distance_km?: number; summary?: Summary; scenario: string }

const SCENARIOS = [
  { key: 'earth_mars', label: 'Earth-Mars' },
  { key: 'earth_moon_mars', label: 'Earth-Moon-Mars' },
  { key: 'jupiter_mission', label: 'Jupiter Mission' },
  { key: 'saturn_relay', label: 'Saturn Relay' },
  { key: 'lunar_gateway', label: 'Lunar Gateway' },
];

const accent = '#14b8a6';

function fmtDelay(s: number | null | undefined) {
  if (s == null || isNaN(s)) return '—';
  if (s < 60) return `${s.toFixed(1)}s`;
  if (s < 3600) return `${(s / 60).toFixed(1)} min`;
  return `${(s / 3600).toFixed(1)} hr`;
}

function fmtDist(km: number | null | undefined) {
  if (km == null || isNaN(km)) return '—';
  if (km >= 1e9) return `${(km / 1e9).toFixed(2)} B km`;
  if (km >= 1e6) return `${(km / 1e6).toFixed(1)} M km`;
  if (km >= 1e3) return `${(km / 1e3).toFixed(0)}k km`;
  return `${km.toFixed(0)} km`;
}

export default function DtnVisualizerPage() {
  const isMobile = useIsMobile();
  const [scenario, setScenario] = useState('earth_mars');
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async (sc: string) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/dtn?scenario=${sc}`);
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

  useEffect(() => { fetchData(scenario); }, [scenario]);

  const timelineData = result?.timeline?.length
    ? result.timeline
    : result?.hops?.map(h => ({ node: h.to_name ?? h.to, arrival_s: h.cumulative_s ?? 0, label: h.to_name ?? h.to })) ?? [];
  const maxArrival = timelineData.length ? Math.max(...timelineData.map(t => t.arrival_s), 1) : 1;

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: accent }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  if (error && !result) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Network size={28} color={accent} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Interplanetary Internet (DTN)</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Delay-Tolerant Networking data flow visualization</p>

        {/* Scenario Selector */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 24 }}>
          {SCENARIOS.map(s => (
            <button key={s.key} onClick={() => setScenario(s.key)}
              style={{ padding: '8px 16px', borderRadius: 20, border: scenario === s.key ? `1px solid ${accent}` : '1px solid var(--border-color)', background: scenario === s.key ? `${accent}15` : 'var(--bg-secondary)', color: scenario === s.key ? accent : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
              {s.label}
            </button>
          ))}
        </div>

        {error && (
          <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 8, marginBottom: 20, fontSize: 14, color: '#ef4444' }}>{error}</div>
        )}

        {result && (
          <>
            {/* Summary */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)', gap: 12, marginBottom: 24 }}>
              {[
                { label: 'Total Delay', value: fmtDelay(result.total_delay_s ?? result.summary?.total_time_s), icon: <Clock size={16} /> },
                { label: 'Total Distance', value: fmtDist(result.total_distance_km ?? result.summary?.total_distance_km), icon: <Globe size={16} /> },
                { label: 'Hops', value: String(result.hops?.length ?? result.summary?.total_hops ?? 0), icon: <Radio size={16} /> },
              ].map(m => (
                <div key={m.label} style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: accent, marginBottom: 6 }}>{m.icon}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{m.label}</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* Node Diagram */}
            <div style={{ padding: 20, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, marginBottom: 24, overflowX: 'auto' }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: accent, margin: '0 0 16px 0' }}>Data Flow Path</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 'fit-content', justifyContent: 'center', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
                {result.nodes?.map((node, i) => (
                  <div key={node.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ textAlign: 'center', padding: '12px 16px', background: 'var(--bg-secondary)', borderRadius: 10, border: `1px solid ${accent}40`, minWidth: 90 }}>
                      <Satellite size={18} color={accent} style={{ marginBottom: 4 }} />
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{node.name}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{node.type}</div>
                      <div style={{ fontSize: 10, color: node.status === 'active' ? '#22c55e' : '#f59e0b', marginTop: 2, fontWeight: 600 }}>{node.status}</div>
                    </div>
                    {i < (result.nodes?.length ?? 0) - 1 && (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                        <ArrowRight size={18} color={accent} />
                        {result.hops?.[i] && (
                          <div style={{ fontSize: 9, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{fmtDelay(result.hops[i].hop_total_s ?? result.hops[i].delay_s)}</div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Timeline */}
            {timelineData.length > 0 && (
              <div style={{ padding: 20, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, marginBottom: 24 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, color: accent, margin: '0 0 16px 0' }}>Arrival Timeline</h3>
                {timelineData.map((t, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                    <div style={{ width: 80, fontSize: 12, color: 'var(--text-muted)', textAlign: 'right', flexShrink: 0 }}>{fmtDelay(t.arrival_s)}</div>
                    <div style={{ flex: 1, height: 8, borderRadius: 4, background: 'var(--bg-secondary)', overflow: 'hidden' }}>
                      <div style={{ width: `${(t.arrival_s / maxArrival) * 100}%`, height: '100%', borderRadius: 4, background: accent, transition: 'width 0.4s ease' }} />
                    </div>
                    <div style={{ width: 100, fontSize: 12, fontWeight: 600, flexShrink: 0 }}>{t.node}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Hop Details */}
            {result.hops?.length > 0 && (
              <div style={{ padding: 20, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, color: accent, margin: '0 0 16px 0' }}>Hop-by-Hop Details</h3>
                <div style={{ display: 'grid', gap: 10 }}>
                  {result.hops.map((h, i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr 1fr 1fr 1fr', gap: 8, padding: 12, background: 'var(--bg-secondary)', borderRadius: 8, alignItems: 'center' }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{h.from_name ?? h.from} → {h.to_name ?? h.to}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{fmtDist(h.distance_km)}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{fmtDelay(h.hop_total_s ?? h.delay_s)}</div>
                      <div style={{ fontSize: 11, color: accent, fontWeight: 500 }}>{h.protocol_name ?? h.protocol}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{h.data_volume_mb} MB</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
