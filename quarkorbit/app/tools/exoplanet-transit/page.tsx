'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Globe, Search, Loader2, Star, X, Zap, Thermometer } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Exoplanet {
  name: string; host_star: string; discovery_method: string; orbital_period_days: number;
  planet_radius_earth: number | null; planet_radius_jupiter: number | null;
  transit_depth_ppm: number | null; equilibrium_temp_k: number | null;
  distance_ly: number | null; discovery_year: number; description: string;
}
interface LightCurveData { time: number[]; flux: number[] }
interface TransitAnalysis {
  transit_depth_ppm: number; period_days: number; duration_hours: number;
  planet_radius_earth: number; signal_to_noise: number; num_transits: number; summary: string;
}

function LightCurveChart({ data }: { data: LightCurveData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data.time.length) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr; ctx.scale(dpr, dpr);
    const pad = { top: 20, right: 20, bottom: 36, left: 56 };
    const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
    const tMin = Math.min(...data.time), tMax = Math.max(...data.time);
    const fMin = Math.min(...data.flux), fMax = Math.max(...data.flux);
    const fRange = fMax - fMin || 1, fPad = fRange * 0.1;
    const xS = (t: number) => pad.left + ((t - tMin) / (tMax - tMin || 1)) * cw;
    const yS = (f: number) => pad.top + ch - ((f - (fMin - fPad)) / (fRange + 2 * fPad)) * ch;
    ctx.fillStyle = '#0a0a1a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const y = pad.top + (ch / 4) * i; ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke(); }
    for (let i = 0; i <= 5; i++) { const x = pad.left + (cw / 5) * i; ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, pad.top + ch); ctx.stroke(); }
    const median = [...data.flux].sort((a, b) => a - b)[Math.floor(data.flux.length / 2)];
    const threshold = median - fRange * 0.3;
    ctx.lineWidth = 1.5;
    for (let i = 1; i < data.time.length; i++) {
      const inDip = data.flux[i] < threshold || data.flux[i - 1] < threshold;
      ctx.strokeStyle = inDip ? '#ef4444' : '#8b5cf6';
      ctx.beginPath(); ctx.moveTo(xS(data.time[i - 1]), yS(data.flux[i - 1]));
      ctx.lineTo(xS(data.time[i]), yS(data.flux[i])); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Time (days)', w / 2, h - 4);
    for (let i = 0; i <= 5; i++) { const t = tMin + ((tMax - tMin) / 5) * i; ctx.fillText(t.toFixed(1), xS(t), pad.top + ch + 16); }
    ctx.save(); ctx.translate(14, pad.top + ch / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('Relative Flux', 0, 0); ctx.restore();
  }, [data]);
  return <canvas ref={canvasRef} style={{ width: '100%', height: '220px', borderRadius: '12px', display: 'block' }} />;
}

const cardStyle = { background: 'var(--bg-secondary)', borderRadius: '12px', padding: '12px', border: '1px solid var(--border-color)', textAlign: 'center' as const };
const labelStyle = { fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase' as const, letterSpacing: '0.5px', marginBottom: '4px' };

export default function ExoplanetTransitPage() {
  const isMobile = useIsMobile();
  const [planets, setPlanets] = useState<Exoplanet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [selectedPlanet, setSelectedPlanet] = useState<Exoplanet | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [lightCurve, setLightCurve] = useState<LightCurveData | null>(null);
  const [analysis, setAnalysis] = useState<TransitAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [loadingCurve, setLoadingCurve] = useState(false);
  const accent = '#8b5cf6';

  useEffect(() => {
    fetch('/api/exoplanet-transit?action=featured')
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(data => { if (data.error) setError(data.error); else setPlanets(data.planets ?? []); })
      .catch(e => setError(String(e))).finally(() => setLoading(false));
  }, []);

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) {
      setLoading(true);
      fetch('/api/exoplanet-transit?action=featured')
        .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
        .then(data => setPlanets(data.planets ?? []))
        .catch(e => setError(String(e))).finally(() => setLoading(false));
      return;
    }
    setSearching(true);
    try {
      const r = await fetch(`/api/exoplanet-transit?action=search&q=${encodeURIComponent(searchQuery.trim())}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) setError(data.error); else setPlanets(data.planets ?? []);
    } catch (e) { setError(String(e)); } finally { setSearching(false); }
  }, [searchQuery]);

  const fetchLightCurve = useCallback(async (name: string) => {
    setLoadingCurve(true);
    try {
      const r = await fetch(`/api/exoplanet-transit?action=light-curve&target=${encodeURIComponent(name)}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) setError(data.error); else setLightCurve(data.light_curve ?? null);
    } catch (e) { setError(String(e)); } finally { setLoadingCurve(false); }
  }, []);

  const handleAnalyze = useCallback(async (name: string) => {
    setAnalyzing(true); setAnalysis(null); setError(null);
    try {
      // Fetch light curve first if not loaded
      if (!lightCurve) {
        const lcRes = await fetch(`/api/exoplanet-transit?action=light-curve&target=${encodeURIComponent(name)}`);
        if (lcRes.ok) {
          const lcData = await lcRes.json();
          if (lcData.light_curve) setLightCurve(lcData.light_curve);
          else if (lcData.data_points) setLightCurve(lcData);
          if (lcData.error) { setError(lcData.error); setAnalyzing(false); return; }
        }
      }
      // Run analysis
      const r = await fetch(`/api/exoplanet-transit?action=analyze&target=${encodeURIComponent(name)}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) setError(data.error);
      else {
        setAnalysis(data.analysis ?? data);
        if (data.light_curve) setLightCurve(data.light_curve);
        else if (data.data_points) setLightCurve(data);
      }
    } catch (e) { setError(String(e)); } finally { setAnalyzing(false); }
  }, [lightCurve]);

  const closeDetail = () => { setShowDetail(false); setLightCurve(null); setAnalysis(null); };

  if (loading) return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
      <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: accent }} />
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (error && planets.length === 0) return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
      Error: {error}
    </div>
  );

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {/* Header */}
      <div style={{ padding: isMobile ? '20px 16px' : '28px 32px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(139, 92, 246, 0.15)', border: '1px solid rgba(139, 92, 246, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Globe size={22} color={accent} />
            </div>
            <div>
              <h1 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Exoplanet Transit Detector</h1>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>Detect and analyze exoplanet transits from light curve data</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', maxWidth: '520px' }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '0 12px' }}>
              <Search size={16} color="var(--text-muted)" />
              <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="Search planets (e.g. Kepler-22b, TRAPPIST-1)"
                style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', color: 'var(--text-primary)', fontSize: '13px', padding: '10px 0' }} />
              {searchQuery && <button onClick={() => { setSearchQuery(''); handleSearch(); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: 'var(--text-muted)' }}><X size={14} /></button>}
            </div>
            <button onClick={handleSearch} disabled={searching} style={{ padding: '10px 18px', borderRadius: '10px', border: 'none', background: accent, color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', opacity: searching ? 0.7 : 1 }}>
              {searching ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Search size={14} />} Search
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>
        {planets.length === 0 && !loading && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
            <Globe size={48} style={{ marginBottom: '16px', opacity: 0.3 }} />
            <p style={{ fontSize: '15px' }}>No planets found. Try a different search term.</p>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: isMobile ? '14px' : '20px' }}>
          {planets.map((planet) => (
            <div key={planet.name} onClick={() => { setSelectedPlanet(planet); setShowDetail(true); setLightCurve(null); setAnalysis(null); }}
              style={{ borderRadius: '16px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', padding: '18px', cursor: 'pointer', transition: 'border-color 0.2s, box-shadow 0.2s' }}
              onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.borderColor = accent; (e.currentTarget as HTMLDivElement).style.boxShadow = `0 0 0 1px ${accent}40`; }}
              onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border-color)'; (e.currentTarget as HTMLDivElement).style.boxShadow = 'none'; }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <Globe size={18} color={accent} />
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 700 }}>{planet.name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}><Star size={10} style={{ marginRight: '4px', verticalAlign: 'middle' }} />{planet.host_star}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px', marginBottom: '12px' }}>
                <div><span style={{ color: 'var(--text-muted)' }}>Period </span><span style={{ fontWeight: 600 }}>{planet.orbital_period_days?.toFixed(2) ?? 'N/A'} d</span></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Radius </span><span style={{ fontWeight: 600 }}>{planet.planet_radius_earth?.toFixed(2) ?? 'N/A'} R<sub>E</sub></span></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Depth </span><span style={{ fontWeight: 600 }}>{planet.transit_depth_ppm ? `${planet.transit_depth_ppm.toLocaleString()} ppm` : 'N/A'}</span></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Temp </span><span style={{ fontWeight: 600 }}>{planet.equilibrium_temp_k ? `${planet.equilibrium_temp_k} K` : 'N/A'}</span></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
                <span>{planet.discovery_method}</span>
                <span style={{ padding: '2px 8px', borderRadius: '6px', background: `${accent}15`, color: accent, fontWeight: 600 }}>{planet.discovery_year}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detail Panel */}
      {showDetail && selectedPlanet && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: isMobile ? '16px' : '32px' }} onClick={closeDetail}>
          <div style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', background: 'var(--bg-card)', borderRadius: '20px', border: '1px solid var(--border-color)', animation: 'fadeIn 0.25s ease-out' }} onClick={e => e.stopPropagation()}>
            {/* Detail Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>{selectedPlanet.name}</h2>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                  <Star size={12} style={{ marginRight: '4px', verticalAlign: 'middle' }} />{selectedPlanet.host_star}{selectedPlanet.distance_ly && ` — ${selectedPlanet.distance_ly.toLocaleString()} ly`}
                </p>
              </div>
              <button onClick={closeDetail} style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                <X size={16} />
              </button>
            </div>
            <div style={{ padding: '20px 24px' }}>
              {/* Properties */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                {[
                  { label: 'Orbital Period', value: selectedPlanet.orbital_period_days ? `${selectedPlanet.orbital_period_days.toFixed(2)} days` : 'N/A' },
                  { label: 'Planet Radius', value: selectedPlanet.planet_radius_earth ? `${selectedPlanet.planet_radius_earth.toFixed(2)} R⊕` : 'N/A' },
                  { label: 'Transit Depth', value: selectedPlanet.transit_depth_ppm ? `${selectedPlanet.transit_depth_ppm.toLocaleString()} ppm` : 'N/A' },
                  { label: 'Eq. Temperature', value: selectedPlanet.equilibrium_temp_k ? `${selectedPlanet.equilibrium_temp_k} K` : 'N/A' },
                  { label: 'Discovery Year', value: String(selectedPlanet.discovery_year) },
                  { label: 'Method', value: selectedPlanet.discovery_method },
                ].map((p) => (
                  <div key={p.label} style={cardStyle}>
                    <div style={labelStyle}>{p.label}</div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{p.value}</div>
                  </div>
                ))}
              </div>
              {selectedPlanet.description && (
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 20px', padding: '12px 16px', borderRadius: '12px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                  {selectedPlanet.description}
                </p>
              )}
              {lightCurve && (
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ ...labelStyle, marginBottom: '8px' }}>Light Curve</div>
                  <LightCurveChart data={lightCurve} />
                </div>
              )}
              {loadingCurve && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '24px 0', color: 'var(--text-muted)', fontSize: '13px' }}>
                  <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> Loading light curve...
                </div>
              )}
              {analysis && (
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ ...labelStyle, marginBottom: '8px' }}>Transit Analysis</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                    {[
                      { label: 'Depth', value: `${analysis.transit_depth_ppm.toLocaleString()} ppm`, icon: <Zap size={12} /> },
                      { label: 'Period', value: `${analysis.period_days.toFixed(2)} d`, icon: <Globe size={12} /> },
                      { label: 'Radius', value: `${analysis.planet_radius_earth.toFixed(2)} R⊕`, icon: <Star size={12} /> },
                      { label: 'Duration', value: `${analysis.duration_hours.toFixed(1)} hrs`, icon: <Thermometer size={12} /> },
                      { label: 'SNR', value: analysis.signal_to_noise.toFixed(1), icon: <Zap size={12} /> },
                      { label: 'Transits', value: String(analysis.num_transits), icon: <Globe size={12} /> },
                    ].map((item) => (
                      <div key={item.label} style={{ background: `${accent}10`, borderRadius: '10px', padding: '10px', border: `1px solid ${accent}25`, textAlign: 'center' }}>
                        <div style={{ fontSize: '10px', color: accent, marginBottom: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>{item.icon} {item.label}</div>
                        <div style={{ fontSize: '14px', fontWeight: 700 }}>{item.value}</div>
                      </div>
                    ))}
                  </div>
                  {analysis.summary && (
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0, padding: '12px 16px', borderRadius: '12px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                      {analysis.summary}
                    </p>
                  )}
                </div>
              )}
              <button onClick={() => handleAnalyze(selectedPlanet.name)} disabled={analyzing}
                style={{ width: '100%', padding: '12px 0', borderRadius: '12px', border: 'none', background: analyzing ? `${accent}80` : accent, color: '#fff', fontSize: '14px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', transition: 'opacity 0.2s' }}>
                {analyzing ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> Analyzing Transit...</> : <><Zap size={16} /> Analyze Transit</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
