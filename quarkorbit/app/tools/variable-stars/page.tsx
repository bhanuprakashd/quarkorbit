'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Star, Search, Loader2, AlertTriangle, ChevronDown, ChevronUp, ArrowUpDown } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────
interface VariableStar {
  name: string;
  auid: string | null;
  ra: number | null;
  dec: number | null;
  ra_str: string | null;
  dec_str: string | null;
  variability_type: string;
  category: string;
  max_mag: number | null;
  min_mag: number | null;
  amplitude: number | null;
  period_days: number | null;
  frequency_cpd: number | null;
  spectral_type: string;
  epoch: number | null;
  distance_pc: number | null;
  absolute_mag: number | null;
  source: string;
  ai_analysis: string | null;
}

interface StarStats {
  total: number;
  by_category: Record<string, number>;
  shortest_period: { name: string; period_days: number } | null;
  largest_amplitude: { name: string; amplitude: number } | null;
  brightest: { name: string; max_mag: number } | null;
  type_distribution: Record<string, number>;
}

interface StarData {
  stars: VariableStar[];
  stats: StarStats;
  last_updated: string;
  error?: string;
}

// ── CSS Variables ────────────────────────────────────────────────────
const cssVars = {
  '--bg-primary': '#0a0a0f',
  '--bg-secondary': '#12121a',
  '--bg-card': '#15151f',
  '--accent-primary': '#f59e0b',
  '--accent-secondary': '#eab308',
  '--accent-tertiary': '#84cc16',
  '--text-primary': '#f0f0f5',
  '--text-secondary': '#a0a0b0',
  '--text-muted': '#606070',
  '--border-color': '#2a2a3a',
} as React.CSSProperties;

// ── Category colors ──────────────────────────────────────────────────
const CAT_COLORS: Record<string, string> = {
  Pulsating: '#00d4ff',
  Eclipsing: '#10b981',
  Eruptive: '#f59e0b',
  Cataclysmic: '#ef4444',
  Rotating: '#a855f7',
  Unknown: '#606070',
};

const CATEGORIES = ['All', 'Pulsating', 'Eclipsing', 'Eruptive', 'Cataclysmic', 'Rotating'];

// ── Light curve hint component ───────────────────────────────────────
function LightCurveHint({ category, period, amplitude }: { category: string; period: number | null; amplitude: number | null }) {
  const w = 120;
  const h = 36;
  const color = CAT_COLORS[category] || '#606070';
  const amp = amplitude ? Math.min(amplitude, 5) : 1;
  const normalAmp = (amp / 5) * (h * 0.35);

  // Generate path based on category
  let pathD = '';
  const steps = 60;

  if (category === 'Eclipsing') {
    // Sharp dips
    const points: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      const phase = (i / steps) * 2 * Math.PI;
      let y = h / 2;
      // Primary eclipse
      const p1 = Math.abs(Math.sin(phase));
      if (p1 < 0.15) {
        y = h / 2 + normalAmp * 2 * (1 - p1 / 0.15);
      }
      // Secondary eclipse (shallower)
      const p2 = Math.abs(Math.sin(phase + Math.PI));
      if (p2 < 0.1) {
        y = h / 2 + normalAmp * 0.8 * (1 - p2 / 0.1);
      }
      points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    pathD = points.join(' ');
  } else if (category === 'Cataclysmic') {
    // Irregular bursts
    const points: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      let y = h / 2 + normalAmp * 0.3;
      // Random outburst
      if (i > 15 && i < 25) {
        y = h / 2 - normalAmp * 2 * Math.sin(((i - 15) / 10) * Math.PI);
      }
      if (i > 40 && i < 48) {
        y = h / 2 - normalAmp * 1.5 * Math.sin(((i - 40) / 8) * Math.PI);
      }
      points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    pathD = points.join(' ');
  } else {
    // Sinusoidal for pulsating/rotating/eruptive
    const points: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      const phase = (i / steps) * 2 * Math.PI * 2; // 2 cycles
      const y = h / 2 - Math.sin(phase) * normalAmp;
      points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    pathD = points.join(' ');
  }

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}>
      <rect x={0} y={0} width={w} height={h} rx={6} fill="rgba(0,0,0,0.3)" />
      {/* Baseline */}
      <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke="rgba(255,255,255,0.05)" strokeWidth={0.5} />
      {/* Curve */}
      <path d={pathD} fill="none" stroke={color} strokeWidth={1.5} opacity={0.8} />
    </svg>
  );
}

// ── Period-Amplitude Scatter Plot ────────────────────────────────────
function PeriodAmplitudeChart({ stars, isMobile }: { stars: VariableStar[]; isMobile: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const validStars = useMemo(() =>
    stars.filter(s => s.period_days && s.period_days > 0 && s.amplitude && s.amplitude > 0),
    [stars]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || validStars.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const pad = { top: 20, right: 20, bottom: 40, left: 56 };
    const cw = w - pad.left - pad.right;
    const ch = h - pad.top - pad.bottom;

    // Log scale for period
    const periods = validStars.map(s => Math.log10(s.period_days!));
    const amplitudes = validStars.map(s => s.amplitude!);
    const pMin = Math.floor(Math.min(...periods));
    const pMax = Math.ceil(Math.max(...periods));
    const aMin = 0;
    const aMax = Math.ceil(Math.max(...amplitudes) * 1.1);

    const xS = (logP: number) => pad.left + ((logP - pMin) / (pMax - pMin || 1)) * cw;
    const yS = (a: number) => pad.top + ch - ((a - aMin) / (aMax - aMin || 1)) * ch;

    // Background
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (ch / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
    }
    for (let p = pMin; p <= pMax; p++) {
      const x = xS(p);
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + ch);
      ctx.stroke();
    }

    // Dots
    validStars.forEach(s => {
      const logP = Math.log10(s.period_days!);
      const x = xS(logP);
      const y = yS(s.amplitude!);
      const color = CAT_COLORS[s.category] || '#606070';

      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.7;
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // Axes labels
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Period (days, log scale)', w / 2, h - 4);

    // X-axis ticks
    for (let p = pMin; p <= pMax; p++) {
      const label = p === 0 ? '1' : p === 1 ? '10' : p === 2 ? '100' : `10^${p}`;
      ctx.fillText(label, xS(p), pad.top + ch + 18);
    }

    // Y-axis ticks
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const val = aMin + ((aMax - aMin) / 4) * i;
      ctx.fillText(val.toFixed(1), pad.left - 6, yS(val) + 4);
    }

    // Y label
    ctx.save();
    ctx.translate(12, pad.top + ch / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('Amplitude (mag)', 0, 0);
    ctx.restore();
  }, [validStars]);

  if (validStars.length === 0) return null;

  return (
    <div style={{
      background: 'var(--bg-card)',
      borderRadius: '12px',
      border: '1px solid var(--border-color)',
      padding: isMobile ? '12px' : '16px',
      marginBottom: '20px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
          PERIOD-AMPLITUDE DIAGRAM
        </div>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {Object.entries(CAT_COLORS).filter(([k]) => k !== 'Unknown').map(([cat, col]) => (
            <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: col }} />
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{cat}</span>
            </div>
          ))}
        </div>
      </div>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: isMobile ? '200px' : '240px', borderRadius: '8px', display: 'block' }}
      />
    </div>
  );
}

// ── Star Card ────────────────────────────────────────────────────────
function StarCard({ star, isMobile }: { star: VariableStar; isMobile: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const color = CAT_COLORS[star.category] || '#606070';

  return (
    <div style={{
      background: 'var(--bg-card)',
      borderRadius: '12px',
      border: `1px solid ${expanded ? color + '40' : 'var(--border-color)'}`,
      padding: isMobile ? '14px' : '18px',
      transition: 'border-color 0.3s',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
            <span style={{
              background: color + '20',
              color: color,
              padding: '2px 10px',
              borderRadius: '12px',
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}>
              {star.category}
            </span>
            <span style={{
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              padding: '2px 8px',
              borderRadius: '8px',
              fontSize: '10px',
              fontFamily: 'monospace',
            }}>
              {star.variability_type || '---'}
            </span>
          </div>
          <div style={{ fontSize: isMobile ? '16px' : '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {star.name}
          </div>
        </div>
        {/* Light curve hint */}
        <div style={{ marginLeft: '8px' }}>
          <LightCurveHint category={star.category} period={star.period_days} amplitude={star.amplitude} />
        </div>
      </div>

      {/* Key metrics */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr',
        gap: '8px',
        marginBottom: '10px',
      }}>
        {star.period_days !== null && (
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>PERIOD</div>
            <div style={{ fontSize: '14px', fontWeight: 700, color }}>
              {star.period_days < 1 ? star.period_days.toFixed(4) : star.period_days < 100 ? star.period_days.toFixed(2) : star.period_days.toFixed(0)} d
            </div>
          </div>
        )}
        {star.amplitude !== null && (
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>AMPLITUDE</div>
            <div style={{ fontSize: '14px', fontWeight: 700, color }}>
              {star.amplitude.toFixed(2)} mag
            </div>
          </div>
        )}
        {star.max_mag !== null && (
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>MAGNITUDE</div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {star.max_mag?.toFixed(1)}{star.min_mag !== null ? ` \u2192 ${star.min_mag?.toFixed(1)}` : ''}
            </div>
          </div>
        )}
        {star.frequency_cpd !== null && (
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>FREQUENCY</div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {star.frequency_cpd.toFixed(4)} c/d
            </div>
          </div>
        )}
        {star.distance_pc !== null && (
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>DISTANCE</div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {star.distance_pc.toLocaleString()} pc
            </div>
          </div>
        )}
      </div>

      {/* Spectral type */}
      {star.spectral_type && (
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
          Spectral type: <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)' }}>{star.spectral_type}</span>
        </div>
      )}

      {/* Expand button */}
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          background: 'none',
          border: 'none',
          color: color,
          fontSize: '12px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          padding: '4px 0',
        }}
      >
        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {expanded ? 'Hide Details' : 'Full Details & Analysis'}
      </button>

      {/* Expanded */}
      {expanded && (
        <div style={{ marginTop: '12px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
            gap: '10px',
            marginBottom: '12px',
          }}>
            {star.ra !== null && star.dec !== null && (
              <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>COORDINATES</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  RA {star.ra_str || star.ra?.toFixed(4)} / Dec {star.dec_str || star.dec?.toFixed(4)}
                </div>
              </div>
            )}
            {star.epoch !== null && (
              <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>EPOCH (JD)</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {star.epoch.toFixed(2)}
                </div>
              </div>
            )}
            {star.absolute_mag !== null && (
              <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>ABSOLUTE MAG</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {star.absolute_mag.toFixed(2)}
                </div>
              </div>
            )}
            {star.auid && (
              <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>AAVSO UID</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                  {star.auid}
                </div>
              </div>
            )}
            <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>SOURCE</div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {star.source}
              </div>
            </div>
          </div>

          {/* AI Analysis */}
          {star.ai_analysis && (
            <div style={{
              background: 'rgba(124, 58, 237, 0.1)',
              border: '1px solid rgba(124, 58, 237, 0.3)',
              borderRadius: '10px',
              padding: '12px 14px',
            }}>
              <div style={{
                fontSize: '10px',
                color: '#a855f7',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}>
                AI Analysis
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {star.ai_analysis}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────
export default function VariableStarsPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<StarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'period' | 'amplitude' | 'brightness'>('period');
  const [searching, setSearching] = useState(false);

  const fetchData = useCallback(async (search?: string, type?: string) => {
    const isSearch = !!search;
    if (isSearch) setSearching(true);
    else setLoading(true);

    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (type && type !== 'All') params.set('type', type);
      const qs = params.toString();
      const url = `/api/variable-stars${qs ? '?' + qs : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const d = await res.json();
      if (d.error) throw new Error(d.error);
      setData(d);
      setError(null);
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSearch = useCallback(() => {
    const q = searchInput.trim();
    setActiveSearch(q);
    fetchData(q || undefined, categoryFilter !== 'All' ? categoryFilter : undefined);
  }, [searchInput, categoryFilter, fetchData]);

  const handleCategoryFilter = useCallback((cat: string) => {
    setCategoryFilter(cat);
    fetchData(activeSearch || undefined, cat !== 'All' ? cat : undefined);
  }, [activeSearch, fetchData]);

  // Sort stars
  const sortedStars = useMemo(() => {
    if (!data?.stars) return [];
    const stars = [...data.stars];
    switch (sortBy) {
      case 'period':
        stars.sort((a, b) => (a.period_days ?? Infinity) - (b.period_days ?? Infinity));
        break;
      case 'amplitude':
        stars.sort((a, b) => (b.amplitude ?? 0) - (a.amplitude ?? 0));
        break;
      case 'brightness':
        stars.sort((a, b) => (a.max_mag ?? Infinity) - (b.max_mag ?? Infinity));
        break;
    }
    return stars;
  }, [data, sortBy]);

  const stats = data?.stats;

  return (
    <div style={{ ...cssVars, minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: isMobile ? '100px 16px 16px' : '100px 24px 32px' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              background: 'radial-gradient(circle at 40% 35%, #f59e0b, #92400e)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 20px rgba(245, 158, 11, 0.4)',
            }}>
              <Star size={22} color="#fff" fill="#fff" />
            </div>
            <h1 style={{ fontSize: isMobile ? '24px' : '32px', fontWeight: 800, margin: 0, background: 'linear-gradient(135deg, #f59e0b, #eab308, #84cc16)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Variable Star Observatory
            </h1>
          </div>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
            AI-powered variability classification and period analysis
          </p>
        </div>

        {/* Loading */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0', gap: '16px' }}>
            <Loader2 size={36} color="#f59e0b" style={{ animation: 'spin 1s linear infinite' }} />
            <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Scanning variable star catalogs...</div>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '10px',
            padding: '14px 16px',
            marginBottom: '20px',
          }}>
            <AlertTriangle size={18} color="#ef4444" />
            <span style={{ color: '#fca5a5', fontSize: '13px' }}>{error}</span>
          </div>
        )}

        {/* Stats */}
        {stats && !loading && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
            gap: '10px',
            marginBottom: '20px',
          }}>
            {[
              { label: 'TOTAL STARS', value: stats.total, color: '#f59e0b' },
              { label: 'PULSATING', value: stats.by_category?.Pulsating || 0, color: CAT_COLORS.Pulsating },
              { label: 'ECLIPSING', value: stats.by_category?.Eclipsing || 0, color: CAT_COLORS.Eclipsing },
              { label: 'ERUPTIVE', value: stats.by_category?.Eruptive || 0, color: CAT_COLORS.Eruptive },
              { label: 'CATACLYSMIC', value: stats.by_category?.Cataclysmic || 0, color: CAT_COLORS.Cataclysmic },
            ].map((s, i) => (
              <div key={i} style={{
                background: 'var(--bg-card)',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                padding: '12px',
                textAlign: 'center',
              }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
                  {s.label}
                </div>
                <div style={{ fontSize: '22px', fontWeight: 800, color: s.color }}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Filters & Search */}
        {!loading && data && (
          <>
            {/* Category pills */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
              {CATEGORIES.map(cat => {
                const active = categoryFilter === cat;
                const c = cat === 'All' ? '#f59e0b' : CAT_COLORS[cat] || '#606070';
                return (
                  <button
                    key={cat}
                    onClick={() => handleCategoryFilter(cat)}
                    style={{
                      background: active ? c + '25' : 'var(--bg-card)',
                      border: `1px solid ${active ? c : 'var(--border-color)'}`,
                      borderRadius: '20px',
                      padding: '6px 16px',
                      fontSize: '12px',
                      fontWeight: active ? 700 : 500,
                      color: active ? c : 'var(--text-secondary)',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Search bar */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <div style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                padding: '0 12px',
              }}>
                <Search size={16} color="#606070" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={e => setSearchInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSearch()}
                  placeholder="Search by star name..."
                  style={{
                    flex: 1,
                    background: 'none',
                    border: 'none',
                    outline: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    padding: '10px 8px',
                  }}
                />
              </div>
              <button
                onClick={handleSearch}
                disabled={searching}
                style={{
                  background: '#f59e0b',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '0 20px',
                  color: '#000',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  opacity: searching ? 0.7 : 1,
                }}
              >
                {searching ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Search'}
              </button>
            </div>

            {/* Sort */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
              <ArrowUpDown size={14} color="var(--text-muted)" />
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sort:</span>
              {[
                { key: 'period' as const, label: 'By Period' },
                { key: 'amplitude' as const, label: 'By Amplitude' },
                { key: 'brightness' as const, label: 'By Brightness' },
              ].map(s => (
                <button
                  key={s.key}
                  onClick={() => setSortBy(s.key)}
                  style={{
                    background: sortBy === s.key ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-card)',
                    border: `1px solid ${sortBy === s.key ? '#f59e0b' : 'var(--border-color)'}`,
                    borderRadius: '8px',
                    padding: '4px 12px',
                    fontSize: '11px',
                    color: sortBy === s.key ? '#f59e0b' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontWeight: sortBy === s.key ? 600 : 400,
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Period-Amplitude chart */}
            {sortedStars.length > 0 && (
              <PeriodAmplitudeChart stars={sortedStars} isMobile={isMobile} />
            )}

            {/* Star Cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
              gap: '14px',
            }}>
              {sortedStars.map((star, i) => (
                <StarCard key={`${star.name}-${i}`} star={star} isMobile={isMobile} />
              ))}
            </div>

            {sortedStars.length === 0 && !loading && !error && (
              <div style={{
                textAlign: 'center',
                padding: '40px',
                color: 'var(--text-muted)',
                fontSize: '14px',
              }}>
                No variable stars found matching your criteria.
              </div>
            )}

            {/* Type distribution */}
            {stats && stats.type_distribution && Object.keys(stats.type_distribution).length > 0 && (
              <div style={{
                background: 'var(--bg-card)',
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                padding: '16px',
                marginTop: '20px',
              }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '12px' }}>
                  VARIABILITY TYPE DISTRIBUTION
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {Object.entries(stats.type_distribution)
                    .sort((a, b) => b[1] - a[1])
                    .map(([type, count]) => (
                      <div key={type} style={{
                        background: 'var(--bg-secondary)',
                        borderRadius: '8px',
                        padding: '6px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}>
                        <span style={{ fontFamily: 'monospace', fontSize: '12px', color: '#f59e0b', fontWeight: 600 }}>{type}</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{count}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Notable stars */}
            {stats && (stats.shortest_period || stats.largest_amplitude || stats.brightest) && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
                gap: '10px',
                marginTop: '16px',
              }}>
                {stats.shortest_period && (
                  <div style={{
                    background: 'var(--bg-card)',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    padding: '14px',
                  }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>SHORTEST PERIOD</div>
                    <div style={{ fontSize: '15px', fontWeight: 700, color: CAT_COLORS.Pulsating }}>{stats.shortest_period.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{stats.shortest_period.period_days.toFixed(4)} days</div>
                  </div>
                )}
                {stats.largest_amplitude && (
                  <div style={{
                    background: 'var(--bg-card)',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    padding: '14px',
                  }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>LARGEST AMPLITUDE</div>
                    <div style={{ fontSize: '15px', fontWeight: 700, color: CAT_COLORS.Eruptive }}>{stats.largest_amplitude.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{stats.largest_amplitude.amplitude.toFixed(2)} mag</div>
                  </div>
                )}
                {stats.brightest && (
                  <div style={{
                    background: 'var(--bg-card)',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    padding: '14px',
                  }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>BRIGHTEST</div>
                    <div style={{ fontSize: '15px', fontWeight: 700, color: '#eab308' }}>{stats.brightest.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>mag {stats.brightest.max_mag.toFixed(1)}</div>
                  </div>
                )}
              </div>
            )}

            {/* Footer */}
            {data.last_updated && (
              <div style={{
                textAlign: 'center',
                marginTop: '24px',
                fontSize: '11px',
                color: 'var(--text-muted)',
              }}>
                Data from AAVSO VSX &amp; SIMBAD | Updated {new Date(data.last_updated).toLocaleString()}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
