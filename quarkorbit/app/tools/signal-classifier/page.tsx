'use client';

import { useState, useEffect } from 'react';
import { Radio, Loader2, Search, Sparkles, Filter, Wifi, Radar, Navigation, FlaskConical } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Signal { name: string; category: string; modulation: string; bandwidth: string; typical_use: string; frequency_range: string }
interface ClassifyResult { classification: string; confidence: number; details: string; matched_signals: string[] }

const CATEGORIES = ['All', 'Telemetry', 'Beacon', 'Broadcast', 'Radar', 'Navigation', 'Science'];
const accent = '#f43f5e';

export default function SignalClassifierPage() {
  const isMobile = useIsMobile();
  const [signals, setSignals] = useState<Signal[]>([]);
  const [category, setCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [classifyResult, setClassifyResult] = useState<ClassifyResult | null>(null);
  const [classifyError, setClassifyError] = useState<string | null>(null);

  const fetchSignals = async (cat: string) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/signal-classifier/database?category=${cat}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setSignals(data.signals ?? []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSignals(category); }, [category]);

  const classify = async () => {
    if (!query.trim()) return;
    setClassifying(true);
    setClassifyError(null);
    setClassifyResult(null);
    try {
      const r = await fetch(`/api/signal-classifier/classify?q=${encodeURIComponent(query.trim())}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setClassifyResult(data);
    } catch (e) {
      setClassifyError(String(e));
    } finally {
      setClassifying(false);
    }
  };

  const catIcon = (c: string) => {
    const s = c.toLowerCase();
    if (s === 'radar') return <Radar size={14} />;
    if (s === 'navigation') return <Navigation size={14} />;
    if (s === 'science') return <FlaskConical size={14} />;
    return <Wifi size={14} />;
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Radio size={28} color={accent} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>AI Signal Classifier</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 24px 0', fontSize: 14 }}>Classify and explore radio signal types across the spectrum</p>

        {/* AI Classification Section */}
        <div style={{ padding: 20, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Sparkles size={16} color={accent} />
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>AI Classification</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: classifyResult || classifyError ? 16 : 0 }}>
            <input value={query} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && classify()}
              placeholder="Describe a signal: e.g. 1575.42 MHz continuous BPSK with 50 bps NAV data..."
              style={{ flex: 1, padding: '10px 14px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 14, outline: 'none' }} />
            <button onClick={classify} disabled={classifying}
              style={{ padding: '10px 18px', background: accent, color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, opacity: classifying ? 0.6 : 1 }}>
              {classifying ? <Loader2 size={16} className="spin" /> : <Search size={16} />} Classify
            </button>
          </div>

          {classifyError && (
            <div style={{ padding: 12, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 8, fontSize: 13, color: '#ef4444' }}>{classifyError}</div>
          )}

          {classifyResult && (
            <div style={{ padding: 16, background: 'var(--bg-secondary)', borderRadius: 10, border: `1px solid ${accent}40` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: accent }}>{classifyResult.classification}</div>
                <div style={{ padding: '3px 10px', borderRadius: 12, background: `${accent}20`, color: accent, fontSize: 12, fontWeight: 600 }}>
                  {Math.round(classifyResult.confidence * 100)}% confidence
                </div>
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.6, margin: '0 0 10px 0' }}>{classifyResult.details}</p>
              {classifyResult.matched_signals?.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {classifyResult.matched_signals.map(s => (
                    <span key={s} style={{ padding: '4px 10px', borderRadius: 8, background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontSize: 11, fontWeight: 500 }}>{s}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Signal Database Section */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Filter size={16} color={accent} />
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Signal Database</h2>
          </div>

          {/* Category Filter */}
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, marginBottom: 16 }}>
            {CATEGORIES.map(c => {
              const val = c.toLowerCase();
              return (
                <button key={c} onClick={() => setCategory(val)}
                  style={{ padding: '8px 16px', borderRadius: 20, border: category === val ? `1px solid ${accent}` : '1px solid var(--border-color)', background: category === val ? `${accent}15` : 'var(--bg-secondary)', color: category === val ? accent : 'var(--text-muted)', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {catIcon(c)} {c}
                </button>
              );
            })}
          </div>

          {loading && (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
              <Loader2 size={28} className="spin" style={{ color: accent }} />
            </div>
          )}

          {error && !loading && (
            <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 8, fontSize: 14, color: '#ef4444' }}>{error}</div>
          )}

          {!loading && !error && signals.length === 0 && (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
              <Radio size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
              <p style={{ fontSize: 14 }}>No signals found for this category.</p>
            </div>
          )}

          {!loading && signals.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 12 }}>
              {signals.map(s => (
                <div key={s.name} style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, transition: 'border-color 0.2s' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{s.name}</div>
                    <span style={{ padding: '3px 10px', borderRadius: 10, background: `${accent}15`, border: `1px solid ${accent}30`, color: accent, fontSize: 11, fontWeight: 600 }}>{s.category}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12, marginBottom: 8 }}>
                    <div><span style={{ color: 'var(--text-muted)' }}>Modulation: </span><span style={{ fontWeight: 600 }}>{s.modulation}</span></div>
                    <div><span style={{ color: 'var(--text-muted)' }}>Bandwidth: </span><span style={{ fontWeight: 600 }}>{s.bandwidth}</span></div>
                    {s.frequency_range && <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-muted)' }}>Freq: </span><span style={{ fontWeight: 600 }}>{s.frequency_range}</span></div>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{s.typical_use}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
