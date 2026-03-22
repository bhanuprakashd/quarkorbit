'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { FlaskConical, Search, Loader2, AlertTriangle, Star, ChevronDown, ChevronUp, Atom, Sparkles, Telescope, Filter, ArrowUpDown, Zap } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

/* ── Types ─────────────────────────────────────────────────────────── */
interface Magnitudes { u: number | null; g: number | null; r: number | null; i: number | null; z: number | null }
interface ColorIndices { u_g: number | null; g_r: number | null; r_i: number | null; i_z: number | null }
interface Spectrum {
  spec_id: string; ra: number; dec: number; redshift: number; redshift_err: number;
  class: string; sub_class: string; plate: number; mjd: number; fiber_id: number;
  sn_ratio: number; magnitudes: Magnitudes; color_indices: ColorIndices;
  radial_velocity_km_s: number; distance_mpc: number | null; temperature_k: number | null;
  ai_analysis: string | null;
}
interface Stats {
  total: number; by_class: Record<string, number>; avg_snr: number;
  redshift_range: { min: number; max: number };
  temperature_range_k: { min: number | null; max: number | null };
}
interface ApiResponse { spectra: Spectrum[]; stats: Stats; last_updated: string; error?: string }

type SortKey = 'snr' | 'redshift' | 'temperature';
type ClassFilter = 'ALL' | 'STAR' | 'GALAXY' | 'QSO';

/* ── Helpers ───────────────────────────────────────────────────────── */
function fmtNum(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined) return '--';
  if (Math.abs(n) >= 1e6) return n.toExponential(1);
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function classBadgeColor(cls: string): string {
  switch (cls) {
    case 'STAR': return '#00d4ff';
    case 'GALAXY': return '#7c3aed';
    case 'QSO': return '#f59e0b';
    default: return '#606070';
  }
}

function tempToColor(temp: number | null): string {
  if (!temp) return '#a0a0b0';
  if (temp > 10000) return '#aaccff';
  if (temp > 7000) return '#ffffff';
  if (temp > 5500) return '#fff4e0';
  if (temp > 4000) return '#ffcc80';
  return '#ff8866';
}

/* ── Magnitude dot visualization ───────────────────────────────────── */
function MagnitudeDots({ mags }: { mags: Magnitudes }) {
  const bands = [
    { key: 'u', label: 'u', color: '#6366f1', val: mags.u },
    { key: 'g', label: 'g', color: '#22c55e', val: mags.g },
    { key: 'r', label: 'r', color: '#ef4444', val: mags.r },
    { key: 'i', label: 'i', color: '#f59e0b', val: mags.i },
    { key: 'z', label: 'z', color: '#ec4899', val: mags.z },
  ];
  return (
    <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-end' }}>
      {bands.map(b => {
        const size = b.val !== null ? Math.max(6, Math.min(20, 30 - b.val)) : 6;
        return (
          <div key={b.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
            <div style={{
              width: `${size}px`, height: `${size}px`, borderRadius: '50%',
              background: b.color, opacity: b.val !== null ? 0.9 : 0.2,
              boxShadow: b.val !== null ? `0 0 ${size / 2}px ${b.color}` : 'none',
            }} />
            <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>{b.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ── Main Component ────────────────────────────────────────────────── */
export default function SpectroscopyLabPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [classFilter, setClassFilter] = useState<ClassFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('snr');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchData = useCallback(async (search?: string, cls?: ClassFilter) => {
    const isSearch = !!search;
    if (isSearch) setSearching(true); else setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (cls && cls !== 'ALL') params.set('class', cls);
      const paramStr = params.toString();
      const url = `/api/spectroscopy-lab${paramStr ? '?' + paramStr : ''}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error) throw new Error(json.error);
      setData(json);
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSearch = useCallback(() => {
    fetchData(searchQuery.trim() || undefined, classFilter);
  }, [fetchData, searchQuery, classFilter]);

  const handleClassFilter = useCallback((cls: ClassFilter) => {
    setClassFilter(cls);
    fetchData(searchQuery.trim() || undefined, cls);
  }, [fetchData, searchQuery]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  }, [handleSearch]);

  const sortedSpectra = useMemo(() => {
    if (!data?.spectra) return [];
    const arr = [...data.spectra];
    switch (sortKey) {
      case 'snr': arr.sort((a, b) => b.sn_ratio - a.sn_ratio); break;
      case 'redshift': arr.sort((a, b) => b.redshift - a.redshift); break;
      case 'temperature': arr.sort((a, b) => (b.temperature_k ?? 0) - (a.temperature_k ?? 0)); break;
    }
    return arr;
  }, [data, sortKey]);

  const stats = data?.stats;

  /* ── Loading state ─────────────────────────────────────────────── */
  if (loading) return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
      <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: '#00d4ff' }} />
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  /* ── Error state ───────────────────────────────────────────────── */
  if (error && !data) return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: 'var(--text-primary)', gap: '16px' }}>
      <AlertTriangle size={40} color="#ef4444" />
      <p style={{ color: '#ef4444', maxWidth: '400px', textAlign: 'center' }}>{error}</p>
      <button onClick={() => fetchData()} style={{ padding: '8px 24px', borderRadius: '8px', border: '1px solid #00d4ff', background: 'transparent', color: '#00d4ff', cursor: 'pointer', fontSize: '14px' }}>Retry</button>
    </div>
  );

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        input::placeholder { color: var(--text-muted); }
      `}</style>

      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>

        {/* ── Header ─────────────────────────────────────────────── */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
            <FlaskConical size={28} color="#00d4ff" />
            <h1 style={{ fontSize: isMobile ? '22px' : '28px', fontWeight: 700, margin: 0, background: 'linear-gradient(135deg, #00d4ff, #7c3aed)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              AI Spectroscopy Lab
            </h1>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, marginLeft: '40px' }}>
            Real SDSS stellar &amp; galaxy spectra with AI compositional analysis
          </p>
        </div>

        {/* ── Stats Row ──────────────────────────────────────────── */}
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
            <StatCard icon={<Telescope size={18} color="#00d4ff" />} label="Total Spectra" value={stats.total} color="#00d4ff" />
            <StatCard icon={<Star size={18} color="#00d4ff" />} label="Stars" value={stats.by_class.STAR ?? 0} color="#00d4ff" />
            <StatCard icon={<Atom size={18} color="#7c3aed" />} label="Galaxies" value={stats.by_class.GALAXY ?? 0} color="#7c3aed" />
            <StatCard icon={<Zap size={18} color="#f59e0b" />} label="Quasars" value={stats.by_class.QSO ?? 0} color="#f59e0b" />
          </div>
        )}

        {/* ── Search Bar ─────────────────────────────────────────── */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search by spectral class, subclass..."
              style={{
                width: '100%', padding: '10px 12px 10px 36px', borderRadius: '8px',
                border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: '14px', outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
          <button
            onClick={handleSearch}
            disabled={searching}
            style={{
              padding: '10px 20px', borderRadius: '8px', border: 'none',
              background: '#00d4ff', color: '#0a0a0f', fontWeight: 600,
              fontSize: '14px', cursor: searching ? 'wait' : 'pointer',
              opacity: searching ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '6px',
            }}
          >
            {searching ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Search size={16} />}
            Search
          </button>
        </div>

        {/* ── Class Filter Pills ─────────────────────────────────── */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Filter size={14} color="var(--text-muted)" />
          {(['ALL', 'STAR', 'GALAXY', 'QSO'] as ClassFilter[]).map(cls => (
            <button
              key={cls}
              onClick={() => handleClassFilter(cls)}
              style={{
                padding: '6px 14px', borderRadius: '20px', border: 'none', fontSize: '12px',
                fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
                background: classFilter === cls ? classBadgeColor(cls === 'ALL' ? 'STAR' : cls) : 'var(--bg-card)',
                color: classFilter === cls ? '#0a0a0f' : 'var(--text-secondary)',
              }}
            >
              {cls === 'ALL' ? 'All' : cls === 'QSO' ? 'Quasars' : cls === 'STAR' ? 'Stars' : 'Galaxies'}
            </button>
          ))}

          <div style={{ flex: 1 }} />

          {/* Sort pills */}
          <ArrowUpDown size={14} color="var(--text-muted)" />
          {([['snr', 'By SNR'], ['redshift', 'By Redshift'], ['temperature', 'By Temp']] as [SortKey, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSortKey(key)}
              style={{
                padding: '5px 12px', borderRadius: '16px', border: sortKey === key ? '1px solid #00d4ff' : '1px solid var(--border-color)',
                fontSize: '11px', cursor: 'pointer', background: 'transparent',
                color: sortKey === key ? '#00d4ff' : 'var(--text-muted)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ── Error banner ───────────────────────────────────────── */}
        {error && (
          <div style={{ padding: '10px 16px', borderRadius: '8px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', fontSize: '13px', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        {/* ── Spectra List ───────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {sortedSpectra.length === 0 && (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
              <Telescope size={48} style={{ marginBottom: '12px', opacity: 0.3 }} />
              <p>No spectra found. Try a different search or filter.</p>
            </div>
          )}

          {sortedSpectra.map(spec => {
            const expanded = expandedId === spec.spec_id;
            const badgeColor = classBadgeColor(spec.class);
            return (
              <div
                key={spec.spec_id}
                style={{
                  background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)',
                  overflow: 'hidden', transition: 'border-color 0.2s',
                  borderColor: expanded ? badgeColor + '60' : 'var(--border-color)',
                }}
              >
                {/* Card header - always visible */}
                <div
                  onClick={() => setExpandedId(expanded ? null : spec.spec_id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: isMobile ? '8px' : '16px',
                    padding: isMobile ? '10px 12px' : '12px 16px', cursor: 'pointer',
                    flexWrap: isMobile ? 'wrap' : 'nowrap',
                  }}
                >
                  {/* Class badge */}
                  <div style={{
                    padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 700,
                    background: badgeColor + '18', color: badgeColor, border: `1px solid ${badgeColor}40`,
                    whiteSpace: 'nowrap', letterSpacing: '0.5px',
                  }}>
                    {spec.class}
                  </div>

                  {/* SubClass */}
                  <div style={{ minWidth: isMobile ? '60px' : '100px' }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {spec.sub_class || spec.class}
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                      Plate {spec.plate} / Fiber {spec.fiber_id}
                    </div>
                  </div>

                  {/* Key metrics */}
                  <div style={{ display: 'flex', gap: isMobile ? '12px' : '20px', flex: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    <MetricChip label="z" value={spec.redshift.toFixed(4)} color="#00d4ff" />
                    <MetricChip label="SNR" value={spec.sn_ratio.toFixed(1)} color="#10b981" />
                    {spec.class === 'STAR' && spec.temperature_k && (
                      <MetricChip label="Temp" value={`${fmtNum(spec.temperature_k, 0)}K`} color={tempToColor(spec.temperature_k)} />
                    )}
                    {spec.class === 'GALAXY' && spec.distance_mpc && (
                      <MetricChip label="Dist" value={`${fmtNum(spec.distance_mpc, 1)} Mpc`} color="#7c3aed" />
                    )}
                    {spec.class === 'QSO' && spec.distance_mpc && (
                      <MetricChip label="Dist" value={`${fmtNum(spec.distance_mpc, 0)} Mpc`} color="#f59e0b" />
                    )}
                  </div>

                  {/* Magnitude dots */}
                  {!isMobile && <MagnitudeDots mags={spec.magnitudes} />}

                  {/* Expand chevron */}
                  {expanded ? <ChevronUp size={18} color="var(--text-muted)" /> : <ChevronDown size={18} color="var(--text-muted)" />}
                </div>

                {/* AI analysis preview (always show if exists, collapsed) */}
                {spec.ai_analysis && !expanded && (
                  <div style={{ padding: '0 16px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sparkles size={12} color="#7c3aed" />
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {spec.ai_analysis.length > 120 ? spec.ai_analysis.slice(0, 120) + '...' : spec.ai_analysis}
                    </span>
                  </div>
                )}

                {/* ── Expanded detail ────────────────────────────── */}
                {expanded && (
                  <div style={{ padding: '0 16px 16px', borderTop: '1px solid var(--border-color)' }}>

                    {/* Details grid */}
                    <div style={{
                      display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                      gap: '12px', marginTop: '14px',
                    }}>
                      <DetailCell label="RA" value={spec.ra.toFixed(5) + '\u00B0'} />
                      <DetailCell label="Dec" value={spec.dec.toFixed(5) + '\u00B0'} />
                      <DetailCell label="Redshift" value={spec.redshift.toFixed(6) + ' \u00B1 ' + spec.redshift_err.toFixed(6)} />
                      <DetailCell label="Radial Velocity" value={fmtNum(spec.radial_velocity_km_s, 1) + ' km/s'} />
                      <DetailCell label="Plate / MJD" value={`${spec.plate} / ${spec.mjd}`} />
                      <DetailCell label="Fiber ID" value={String(spec.fiber_id)} />
                      <DetailCell label="S/N Ratio" value={spec.sn_ratio.toFixed(2)} />
                      {spec.temperature_k && <DetailCell label="Temperature" value={`${fmtNum(spec.temperature_k, 0)} K`} />}
                      {spec.distance_mpc && <DetailCell label="Distance" value={`${fmtNum(spec.distance_mpc, 2)} Mpc`} />}
                    </div>

                    {/* Magnitudes row */}
                    <div style={{ marginTop: '14px' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>Photometric Magnitudes</div>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        {Object.entries(spec.magnitudes).map(([band, val]) => (
                          <div key={band} style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '6px 12px', textAlign: 'center' }}>
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{band}</div>
                            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>{val !== null ? val.toFixed(2) : '--'}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Color indices row */}
                    <div style={{ marginTop: '14px' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>Color Indices</div>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        {Object.entries(spec.color_indices).map(([idx, val]) => (
                          <div key={idx} style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '6px 12px', textAlign: 'center' }}>
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{idx.replace('_', '-')}</div>
                            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>{val !== null ? val.toFixed(3) : '--'}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Magnitude dots (mobile) */}
                    {isMobile && (
                      <div style={{ marginTop: '14px' }}>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>Brightness Profile</div>
                        <MagnitudeDots mags={spec.magnitudes} />
                      </div>
                    )}

                    {/* AI Analysis box */}
                    {spec.ai_analysis && (
                      <div style={{
                        marginTop: '16px', padding: '14px 16px', borderRadius: '10px',
                        background: 'rgba(124,58,237,0.06)', borderLeft: '3px solid #7c3aed',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                          <Sparkles size={14} color="#7c3aed" />
                          <span style={{ fontSize: '11px', fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.5px' }}>AI Analysis</span>
                        </div>
                        <p style={{ fontSize: '13px', lineHeight: '1.6', color: 'var(--text-secondary)', margin: 0 }}>{spec.ai_analysis}</p>
                      </div>
                    )}

                    {/* SDSS link */}
                    <div style={{ marginTop: '12px', display: 'flex', gap: '8px' }}>
                      <a
                        href={`https://skyserver.sdss.org/dr18/VisualTools/explore/summary?sid=${spec.spec_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: '12px', color: '#00d4ff', textDecoration: 'none',
                          padding: '4px 12px', borderRadius: '6px', border: '1px solid #00d4ff30',
                          background: 'rgba(0,212,255,0.05)',
                        }}
                      >
                        View on SDSS Explorer
                      </a>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── Footer ─────────────────────────────────────────────── */}
        {data?.last_updated && (
          <div style={{ textAlign: 'center', padding: '24px 0 32px', color: 'var(--text-muted)', fontSize: '11px' }}>
            Data from SDSS DR18 SkyServer | Updated {new Date(data.last_updated).toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Sub-components ──────────────────────────────────────────────── */

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number | string; color: string }) {
  return (
    <div style={{
      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px 16px',
      border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px',
    }}>
      <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</div>
        <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>{typeof value === 'number' ? value.toLocaleString() : value}</div>
      </div>
    </div>
  );
}

function MetricChip({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
      <span style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ fontSize: '13px', fontWeight: 600, color }}>{value}</span>
    </div>
  );
}

function DetailCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '3px' }}>{label}</div>
      <div style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 500 }}>{value}</div>
    </div>
  );
}
