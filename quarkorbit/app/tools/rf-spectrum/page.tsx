'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, RefreshCw, Radio, ZoomIn, ZoomOut, Info } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Allocation {
  start_mhz: number;
  end_mhz: number;
  service: string;
  type: string;
  band: string;
  color: string;
  description: string;
}

interface BandSummary {
  band: string;
  count: number;
  min_mhz: number;
  max_mhz: number;
}

interface SpectrumData {
  allocations: Allocation[];
  total: number;
  bands_summary: BandSummary[];
  range: { min_mhz: number; max_mhz: number };
  error?: string;
}

const ACCENT = '#f59e0b';

function formatFreq(mhz: number): string {
  if (mhz >= 1000) return `${(mhz / 1000).toFixed(mhz >= 10000 ? 0 : 1)} GHz`;
  if (mhz >= 1) return `${mhz.toFixed(mhz >= 100 ? 0 : 1)} MHz`;
  return `${(mhz * 1000).toFixed(0)} kHz`;
}

export default function RFSpectrumPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<SpectrumData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [minMhz, setMinMhz] = useState(0);
  const [maxMhz, setMaxMhz] = useState(40000);
  const [selected, setSelected] = useState<Allocation | null>(null);
  const [hoveredBand, setHoveredBand] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/rf-spectrum?min_mhz=${minMhz}&max_mhz=${maxMhz}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error) setError(json.error);
      else setData(json);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [minMhz, maxMhz]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const zoomIn = () => {
    const range = maxMhz - minMhz;
    const center = (minMhz + maxMhz) / 2;
    const newRange = range / 2;
    setMinMhz(Math.max(0, center - newRange / 2));
    setMaxMhz(center + newRange / 2);
  };

  const zoomOut = () => {
    const range = maxMhz - minMhz;
    const center = (minMhz + maxMhz) / 2;
    const newRange = range * 2;
    setMinMhz(Math.max(0, center - newRange / 2));
    setMaxMhz(Math.min(50000, center + newRange / 2));
  };

  const zoomToBand = (band: BandSummary) => {
    const pad = (band.max_mhz - band.min_mhz) * 0.1;
    setMinMhz(Math.max(0, band.min_mhz - pad));
    setMaxMhz(band.max_mhz + pad);
  };

  if (loading && !data) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading frequency allocations...</p>
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  const range = maxMhz - minMhz;

  return (
    <div style={{ paddingTop: 100, minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div style={{ padding: isMobile ? '20px 16px' : '28px 32px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: `${ACCENT}20`, border: `1px solid ${ACCENT}40`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Radio size={22} color={ACCENT} />
            </div>
            <div style={{ flex: 1 }}>
              <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>RF Spectrum Visualizer</h1>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                ITU frequency allocations for space services
              </p>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button onClick={zoomIn} style={{
                background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8,
                padding: '6px 10px', cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', alignItems: 'center',
              }}>
                <ZoomIn size={14} />
              </button>
              <button onClick={zoomOut} style={{
                background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8,
                padding: '6px 10px', cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', alignItems: 'center',
              }}>
                <ZoomOut size={14} />
              </button>
              <button onClick={() => { setMinMhz(0); setMaxMhz(40000); }} style={{
                background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8,
                padding: '6px 10px', cursor: 'pointer', color: 'var(--text-primary)', fontSize: 11,
              }}>
                Reset
              </button>
            </div>
          </div>

          {/* Band quick nav */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {data?.bands_summary?.map(b => (
              <button key={b.band} onClick={() => zoomToBand(b)}
                onMouseEnter={() => setHoveredBand(b.band)}
                onMouseLeave={() => setHoveredBand(null)}
                style={{
                  padding: '4px 10px', borderRadius: 6, fontSize: 10, fontWeight: 600, cursor: 'pointer',
                  background: hoveredBand === b.band ? `${ACCENT}20` : 'var(--bg-card)',
                  color: hoveredBand === b.band ? ACCENT : 'var(--text-muted)',
                  border: '1px solid var(--border-color)',
                }}>
                {b.band} ({b.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>
        {/* Range display */}
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 12 }}>
          Showing: {formatFreq(minMhz)} - {formatFreq(maxMhz)} | {data?.total} allocations
        </div>

        {/* Spectrum Chart */}
        <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', padding: '20px', marginBottom: 20, overflowX: 'auto' }}>
          <div style={{ position: 'relative', height: 'auto', minWidth: isMobile ? 600 : 'auto' }}>
            {data?.allocations?.map((alloc, i) => {
              const left = ((alloc.start_mhz - minMhz) / range) * 100;
              const width = ((alloc.end_mhz - alloc.start_mhz) / range) * 100;
              if (left > 100 || left + width < 0) return null;

              return (
                <div
                  key={i}
                  onClick={() => setSelected(selected?.service === alloc.service ? null : alloc)}
                  style={{
                    display: 'inline-flex',
                    flexDirection: 'column',
                    marginBottom: 4,
                    marginRight: 4,
                    padding: '6px 10px',
                    borderRadius: 6,
                    background: selected?.service === alloc.service ? `${alloc.color}40` : `${alloc.color}20`,
                    border: `1px solid ${selected?.service === alloc.service ? alloc.color : alloc.color + '40'}`,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    minWidth: 60,
                  }}
                >
                  <span style={{ fontSize: 10, fontWeight: 700, color: alloc.color, whiteSpace: 'nowrap' }}>{alloc.service}</span>
                  <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>
                    {formatFreq(alloc.start_mhz)} - {formatFreq(alloc.end_mhz)}
                  </span>
                  <span style={{
                    fontSize: 8, color: alloc.type === 'primary' ? '#22c55e' : '#f59e0b',
                    fontWeight: 600, textTransform: 'uppercase',
                  }}>
                    {alloc.type}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Allocation Detail */}
        {selected && (
          <div style={{
            background: `${selected.color}10`, border: `1px solid ${selected.color}40`, borderRadius: 14,
            padding: '18px', marginBottom: 20,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Info size={16} color={selected.color} />
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: selected.color }}>{selected.service}</h3>
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                <strong>Range:</strong> {formatFreq(selected.start_mhz)} - {formatFreq(selected.end_mhz)}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                <strong>Band:</strong> {selected.band}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                <strong>Type:</strong> {selected.type}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                <strong>Bandwidth:</strong> {formatFreq(selected.end_mhz - selected.start_mhz)}
              </span>
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)', margin: 0 }}>{selected.description}</p>
          </div>
        )}

        {/* Allocation Table */}
        <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>All Allocations</h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Service</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Band</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Start</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>End</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600 }}>Type</th>
                </tr>
              </thead>
              <tbody>
                {data?.allocations?.map((alloc, i) => (
                  <tr key={i}
                    onClick={() => setSelected(alloc)}
                    style={{
                      borderBottom: '1px solid var(--border-color)', cursor: 'pointer',
                      background: selected?.service === alloc.service ? `${alloc.color}10` : 'transparent',
                    }}>
                    <td style={{ padding: '10px 14px', fontWeight: 600 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 3, background: alloc.color, flexShrink: 0 }} />
                        {alloc.service}
                      </div>
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{alloc.band}</td>
                    <td style={{ padding: '10px 14px' }}>{formatFreq(alloc.start_mhz)}</td>
                    <td style={{ padding: '10px 14px' }}>{formatFreq(alloc.end_mhz)}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                        background: alloc.type === 'primary' ? '#22c55e15' : '#f59e0b15',
                        color: alloc.type === 'primary' ? '#22c55e' : '#f59e0b',
                        textTransform: 'uppercase',
                      }}>
                        {alloc.type}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
