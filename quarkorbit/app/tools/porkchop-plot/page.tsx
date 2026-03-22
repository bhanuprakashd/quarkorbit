'use client';

import { useState, useCallback, useMemo } from 'react';
import { Loader2, Globe, Star } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const ACCENT = '#8b5cf6';

interface PorkchopResult {
  departure_body: string;
  arrival_body: string;
  grid: {
    departure_dates: string[];
    arrival_dates: string[];
    delta_v: number[][];
  };
  optimal: {
    departure_date: string;
    arrival_date: string;
    delta_v_kms: number;
    transfer_days: number;
  };
  min_delta_v: number;
  max_delta_v: number;
}

const ARRIVAL_BODIES = ['Mars', 'Venus', 'Jupiter', 'Saturn'];

function deltaVToColor(dv: number, minDv: number, maxDv: number): string {
  const range = maxDv - minDv || 1;
  const t = Math.min(Math.max((dv - minDv) / range, 0), 1);
  // Blue -> Cyan -> Green -> Yellow -> Red
  if (t < 0.25) {
    const s = t / 0.25;
    return `rgb(${Math.round(0)},${Math.round(50 + 150 * s)},${Math.round(200 + 55 * (1 - s))})`;
  } else if (t < 0.5) {
    const s = (t - 0.25) / 0.25;
    return `rgb(${Math.round(50 * s)},${Math.round(200)},${Math.round(100 * (1 - s))})`;
  } else if (t < 0.75) {
    const s = (t - 0.5) / 0.25;
    return `rgb(${Math.round(50 + 205 * s)},${Math.round(200 - 50 * s)},${Math.round(0)})`;
  } else {
    const s = (t - 0.75) / 0.25;
    return `rgb(${Math.round(255)},${Math.round(150 - 150 * s)},${Math.round(0)})`;
  }
}

export default function PorkchopPlotPage() {
  const isMobile = useIsMobile();
  const [departure, setDeparture] = useState('Earth');
  const [arrival, setArrival] = useState('Mars');
  const [yearStart, setYearStart] = useState(2026);
  const [yearEnd, setYearEnd] = useState(2028);
  const [result, setResult] = useState<PorkchopResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number; dv: number; dep: string; arr: string } | null>(null);

  const generate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/porkchop?departure=${encodeURIComponent(departure)}&arrival=${encodeURIComponent(arrival)}&year_start=${yearStart}&year_end=${yearEnd}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [departure, arrival, yearStart, yearEnd]);

  const svgSize = isMobile ? 340 : 600;
  const margin = { top: 30, right: 20, bottom: 50, left: 60 };
  const plotW = svgSize - margin.left - margin.right;
  const plotH = svgSize - margin.top - margin.bottom;

  const heatmapCells = useMemo(() => {
    if (!result?.grid) return [];
    const { departure_dates, arrival_dates, delta_v } = result.grid;
    const rows = arrival_dates?.length ?? 0;
    const cols = departure_dates?.length ?? 0;
    if (rows === 0 || cols === 0) return [];
    const cellW = plotW / cols;
    const cellH = plotH / rows;
    const minDv = result.min_delta_v ?? 0;
    const maxDv = result.max_delta_v ?? 1;
    const cells: { x: number; y: number; w: number; h: number; fill: string; r: number; c: number }[] = [];
    for (let ri = 0; ri < rows; ri++) {
      for (let ci = 0; ci < cols; ci++) {
        const dv = delta_v?.[ri]?.[ci];
        if (dv == null) continue;
        cells.push({
          x: margin.left + ci * cellW,
          y: margin.top + ri * cellH,
          w: cellW + 0.5,
          h: cellH + 0.5,
          fill: deltaVToColor(dv, minDv, maxDv),
          r: ri,
          c: ci,
        });
      }
    }
    return cells;
  }, [result, plotW, plotH, margin.left, margin.top]);

  const optimalPoint = useMemo(() => {
    if (!result?.grid || !result?.optimal) return null;
    const { departure_dates, arrival_dates } = result.grid;
    const cols = departure_dates?.length ?? 0;
    const rows = arrival_dates?.length ?? 0;
    if (cols === 0 || rows === 0) return null;
    const depIdx = departure_dates.indexOf(result.optimal.departure_date);
    const arrIdx = arrival_dates.indexOf(result.optimal.arrival_date);
    if (depIdx < 0 || arrIdx < 0) return null;
    const cellW = plotW / cols;
    const cellH = plotH / rows;
    return { x: margin.left + depIdx * cellW + cellW / 2, y: margin.top + arrIdx * cellH + cellH / 2 };
  }, [result, plotW, plotH, margin.left, margin.top]);

  const xLabels = useMemo(() => {
    if (!result?.grid?.departure_dates) return [];
    const dates = result.grid.departure_dates;
    const step = Math.max(1, Math.floor(dates.length / 6));
    return dates.filter((_, i) => i % step === 0).map(d => ({ label: d, idx: dates.indexOf(d) }));
  }, [result]);

  const yLabels = useMemo(() => {
    if (!result?.grid?.arrival_dates) return [];
    const dates = result.grid.arrival_dates;
    const step = Math.max(1, Math.floor(dates.length / 6));
    return dates.filter((_, i) => i % step === 0).map(d => ({ label: d, idx: dates.indexOf(d) }));
  }, [result]);

  if (loading && !result) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Generating porkchop plot...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: isMobile ? 16 : 32, paddingTop: '100px' }}>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Globe size={28} color={ACCENT} />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>Porkchop Plot Generator</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 20px 0', fontSize: 14 }}>Visualize delta-v requirements for interplanetary transfer windows</p>

        {/* Inputs */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Departure Body</label>
            <select value={departure} onChange={e => setDeparture(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}>
              <option value="Earth">Earth</option>
            </select>
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Arrival Body</label>
            <select value={arrival} onChange={e => setArrival(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}>
              {ARRIVAL_BODIES.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Year Start</label>
            <input type="number" value={yearStart} onChange={e => setYearStart(Number(e.target.value))}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
          </div>
          <div style={{ padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Year End</label>
            <input type="number" value={yearEnd} onChange={e => setYearEnd(Number(e.target.value))}
              style={{ width: '100%', padding: '8px 10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
          </div>
        </div>

        <button onClick={generate} disabled={loading}
          style={{ width: '100%', padding: '14px 0', background: ACCENT, color: '#fff', border: 'none', borderRadius: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: loading ? 0.6 : 1, marginBottom: 24 }}>
          {loading ? <Loader2 size={20} className="spin" /> : <Globe size={20} />}
          {loading ? 'Generating...' : 'Generate Porkchop Plot'}
        </button>

        {error && <div style={{ padding: 14, background: '#7f1d1d20', border: '1px solid #ef4444', borderRadius: 10, marginBottom: 20, color: '#ef4444', fontSize: 14 }}>{error}</div>}

        {result && result.grid && (
          <>
            {/* Heatmap */}
            <div style={{ padding: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, marginBottom: 24, overflowX: 'auto' }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: ACCENT, margin: '0 0 12px 0' }}>
                {result.departure_body ?? 'Earth'} to {result.arrival_body ?? arrival} Transfer Window
              </h3>
              <div style={{ position: 'relative' }}>
                <svg width={svgSize} height={svgSize} style={{ display: 'block', margin: '0 auto' }}>
                  {/* Cells */}
                  {heatmapCells.map((cell, i) => (
                    <rect key={i} x={cell.x} y={cell.y} width={cell.w} height={cell.h} fill={cell.fill}
                      style={{ cursor: 'crosshair' }}
                      onMouseEnter={() => {
                        const dv = result.grid.delta_v?.[cell.r]?.[cell.c];
                        if (dv != null) setHoveredCell({ r: cell.r, c: cell.c, dv, dep: result.grid.departure_dates[cell.c], arr: result.grid.arrival_dates[cell.r] });
                      }}
                      onMouseLeave={() => setHoveredCell(null)} />
                  ))}

                  {/* Optimal marker */}
                  {optimalPoint && (
                    <g transform={`translate(${optimalPoint.x}, ${optimalPoint.y})`}>
                      <Star size={16} fill="#fff" stroke="#fff" />
                      <circle r={12} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="4 2" />
                    </g>
                  )}

                  {/* X-axis labels */}
                  {xLabels.map(({ label, idx }) => {
                    const cols = result.grid.departure_dates?.length ?? 1;
                    const cellW = plotW / cols;
                    return (
                      <text key={label} x={margin.left + idx * cellW + cellW / 2} y={svgSize - 8}
                        fill="rgba(255,255,255,0.5)" fontSize={isMobile ? 8 : 10} textAnchor="middle"
                        transform={`rotate(-30, ${margin.left + idx * cellW + cellW / 2}, ${svgSize - 8})`}>
                        {label}
                      </text>
                    );
                  })}

                  {/* Y-axis labels */}
                  {yLabels.map(({ label, idx }) => {
                    const rows = result.grid.arrival_dates?.length ?? 1;
                    const cellH = plotH / rows;
                    return (
                      <text key={label} x={margin.left - 6} y={margin.top + idx * cellH + cellH / 2}
                        fill="rgba(255,255,255,0.5)" fontSize={isMobile ? 8 : 10} textAnchor="end" dominantBaseline="middle">
                        {label}
                      </text>
                    );
                  })}

                  {/* Axis titles */}
                  <text x={svgSize / 2} y={svgSize - 0} fill="rgba(255,255,255,0.6)" fontSize={11} textAnchor="middle">
                    Departure Date
                  </text>
                  <text x={14} y={svgSize / 2} fill="rgba(255,255,255,0.6)" fontSize={11} textAnchor="middle"
                    transform={`rotate(-90, 14, ${svgSize / 2})`}>
                    Arrival Date
                  </text>
                </svg>

                {/* Hover tooltip */}
                {hoveredCell && (
                  <div style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,0.85)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 12px', fontSize: 12, pointerEvents: 'none' }}>
                    <div style={{ color: 'var(--text-muted)' }}>Departure: {hoveredCell.dep}</div>
                    <div style={{ color: 'var(--text-muted)' }}>Arrival: {hoveredCell.arr}</div>
                    <div style={{ color: ACCENT, fontWeight: 700 }}>Delta-v: {hoveredCell.dv.toFixed(2)} km/s</div>
                  </div>
                )}
              </div>

              {/* Color scale legend */}
              <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Low delta-v</span>
                <div style={{ flex: 1, height: 12, borderRadius: 6, background: 'linear-gradient(to right, rgb(0,50,255), rgb(0,200,100), rgb(50,200,0), rgb(255,150,0), rgb(255,0,0))' }} />
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>High delta-v</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                <span>{result.min_delta_v != null ? result.min_delta_v.toFixed(1) : '—'} km/s</span>
                <span>{result.max_delta_v != null ? result.max_delta_v.toFixed(1) : '—'} km/s</span>
              </div>
            </div>

            {/* Optimal Window Card */}
            <div style={{ padding: 20, background: 'var(--bg-card)', border: `2px solid ${ACCENT}`, borderRadius: 10, marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Star size={18} color="#f59e0b" fill="#f59e0b" />
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Optimal Transfer Window</h3>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(4,1fr)', gap: 12 }}>
                {[
                  { label: 'Departure Date', value: result.optimal?.departure_date ?? '—' },
                  { label: 'Arrival Date', value: result.optimal?.arrival_date ?? '—' },
                  { label: 'Delta-V', value: result.optimal?.delta_v_kms != null ? `${result.optimal.delta_v_kms.toFixed(2)} km/s` : '—' },
                  { label: 'Transfer Time', value: result.optimal?.transfer_days != null ? `${result.optimal.transfer_days} days` : '—' },
                ].map(m => (
                  <div key={m.label} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{m.label}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: ACCENT }}>{m.value}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } .spin { animation: spin 1s linear infinite; }`}</style>
    </div>
  );
}
