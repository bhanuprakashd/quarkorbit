'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Circle, Search, Loader2, AlertTriangle, ChevronDown, ChevronUp, ArrowUpDown } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────
interface BlackHole {
  name: string;
  ra: number | null;
  dec: number | null;
  type: 'stellar' | 'merger' | 'supermassive';
  subtype: string;
  mass_solar: number;
  mass_display: string;
  mass_1?: number;
  mass_2?: number;
  final_mass?: number;
  energy_radiated_solar?: number;
  schwarzschild_radius_km: number;
  hawking_temperature_k: number;
  evaporation_time_yr: number;
  event_horizon_area_km2: number;
  distance_mpc: number | null;
  redshift: number | null;
  comparison: string;
  source: string;
  otype?: string;
  magnitude_v?: number;
  catalog?: string;
  ai_analysis: string | null;
}

interface Stats {
  total: number;
  by_type: Record<string, number>;
  most_massive: { name: string; mass_solar: number; type: string } | null;
  closest: { name: string; distance_mpc: number } | null;
  most_distant: { name: string; distance_mpc: number } | null;
  total_mass_solar: number;
  largest_schwarzschild_km: number;
}

interface AtlasData {
  black_holes: BlackHole[];
  stats: Stats;
  last_updated: string;
  error?: string;
}

// ── CSS Variables ────────────────────────────────────────────────────
const cssVars = {
  '--bg-primary': '#07060d',
  '--bg-secondary': '#0e0c18',
  '--bg-card': '#13111f',
  '--accent-primary': '#7c3aed',
  '--accent-secondary': '#a855f7',
  '--accent-tertiary': '#c084fc',
  '--accent-cyan': '#00d4ff',
  '--accent-amber': '#f59e0b',
  '--text-primary': '#f0f0f5',
  '--text-secondary': '#a0a0b0',
  '--text-muted': '#606070',
  '--border-color': '#2a2a3a',
} as React.CSSProperties;

// ── Type colors ──────────────────────────────────────────────────────
const TYPE_COLORS: Record<string, string> = {
  stellar: '#00d4ff',
  merger: '#7c3aed',
  supermassive: '#f59e0b',
};

const TYPE_LABELS: Record<string, string> = {
  stellar: 'Stellar Mass',
  merger: 'Merger Remnant',
  supermassive: 'Supermassive',
};

// ── Formatting helpers ───────────────────────────────────────────────
function formatScientific(val: number, digits = 2): string {
  if (val === 0) return '0';
  if (val < 0.001 || val > 1e9) {
    return val.toExponential(digits);
  }
  if (val < 1) return val.toFixed(digits + 2);
  if (val < 1000) return val.toFixed(digits);
  if (val < 1e6) return (val / 1e3).toFixed(1) + 'K';
  if (val < 1e9) return (val / 1e6).toFixed(1) + 'M';
  return (val / 1e9).toFixed(1) + 'B';
}

function formatMass(mass: number): string {
  if (mass < 1000) return mass.toFixed(1);
  if (mass < 1e6) return (mass / 1e3).toFixed(1) + 'K';
  if (mass < 1e9) return (mass / 1e6).toFixed(1) + 'M';
  return (mass / 1e9).toFixed(1) + 'B';
}

function formatEvapTime(years: number): string {
  if (years < 1e10) return formatScientific(years) + ' yr';
  if (years < 1e20) return formatScientific(years / 1e10) + ' x 10^10 yr';
  const exp = Math.floor(Math.log10(years));
  const mantissa = years / Math.pow(10, exp);
  return `${mantissa.toFixed(1)} x 10^${exp} yr`;
}

// ── Mass Scale Visualization ─────────────────────────────────────────
function MassScale({ blackHoles, isMobile }: { blackHoles: BlackHole[]; isMobile: boolean }) {
  const width = isMobile ? 320 : 700;
  const height = isMobile ? 100 : 80;
  const padL = 50, padR = 20;
  const usable = width - padL - padR;

  // Log scale: 1 to 10^11 solar masses
  const logMin = 0;
  const logMax = 11;

  const xForMass = (m: number) => {
    const log = Math.log10(Math.max(m, 1));
    return padL + (Math.min(log, logMax) / logMax) * usable;
  };

  const ranges = [
    { label: 'Stellar', min: 5, max: 100, color: TYPE_COLORS.stellar },
    { label: 'Intermediate', min: 100, max: 1e5, color: '#10b981' },
    { label: 'Supermassive', min: 1e6, max: 1e11, color: TYPE_COLORS.supermassive },
  ];

  return (
    <div style={{
      background: 'var(--bg-card)',
      borderRadius: '12px',
      border: '1px solid var(--border-color)',
      padding: isMobile ? '12px' : '16px',
      marginBottom: '20px',
    }}>
      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px', fontWeight: 600 }}>
        BLACK HOLE MASS SCALE (Solar Masses)
      </div>
      <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ display: 'block' }}>
        {/* Background line */}
        <line x1={padL} y1={40} x2={width - padR} y2={40} stroke="#2a2a3a" strokeWidth={2} />
        {/* Range bars */}
        {ranges.map((r, i) => (
          <g key={i}>
            <rect
              x={xForMass(r.min)}
              y={30}
              width={xForMass(r.max) - xForMass(r.min)}
              height={20}
              rx={4}
              fill={r.color}
              opacity={0.2}
            />
            <text
              x={(xForMass(r.min) + xForMass(r.max)) / 2}
              y={25}
              textAnchor="middle"
              fill={r.color}
              fontSize={isMobile ? 8 : 10}
              fontWeight={600}
            >
              {r.label}
            </text>
          </g>
        ))}
        {/* Axis labels */}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(exp => (
          <g key={exp}>
            <line
              x1={padL + (exp / logMax) * usable}
              y1={52}
              x2={padL + (exp / logMax) * usable}
              y2={56}
              stroke="#606070"
              strokeWidth={1}
            />
            <text
              x={padL + (exp / logMax) * usable}
              y={68}
              textAnchor="middle"
              fill="#606070"
              fontSize={isMobile ? 7 : 9}
            >
              {exp === 0 ? '1' : `10^${exp}`}
            </text>
          </g>
        ))}
        {/* BH dots */}
        {blackHoles.slice(0, 80).map((bh, i) => (
          <circle
            key={i}
            cx={xForMass(bh.mass_solar)}
            cy={40}
            r={isMobile ? 2.5 : 3}
            fill={TYPE_COLORS[bh.type] || '#fff'}
            opacity={0.7}
          >
            <title>{bh.name}: {bh.mass_display}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

// ── Black Hole Card ──────────────────────────────────────────────────
function BHCard({ bh, isMobile }: { bh: BlackHole; isMobile: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const color = TYPE_COLORS[bh.type] || '#fff';

  return (
    <div style={{
      background: 'var(--bg-card)',
      borderRadius: '12px',
      border: `1px solid ${expanded ? color + '40' : 'var(--border-color)'}`,
      padding: isMobile ? '14px' : '18px',
      transition: 'border-color 0.3s',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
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
              {TYPE_LABELS[bh.type] || bh.type}
            </span>
            <span style={{
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              padding: '2px 8px',
              borderRadius: '8px',
              fontSize: '10px',
            }}>
              {bh.subtype}
            </span>
          </div>
          <div style={{ fontSize: isMobile ? '16px' : '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {bh.name}
          </div>
        </div>
        {/* Mass display */}
        <div style={{ textAlign: 'right', minWidth: '80px' }}>
          <div style={{ fontSize: isMobile ? '22px' : '26px', fontWeight: 800, color }}>
            {formatMass(bh.mass_solar)}
          </div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>M&#x2609;</div>
        </div>
      </div>

      {/* Key metrics */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr',
        gap: '10px',
        marginBottom: '10px',
      }}>
        <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>SCHWARZSCHILD R</div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
            {formatScientific(bh.schwarzschild_radius_km)} km
          </div>
        </div>
        <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>HAWKING TEMP</div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
            {bh.hawking_temperature_k > 0 ? formatScientific(bh.hawking_temperature_k) + ' K' : 'Negligible'}
          </div>
        </div>
        {bh.distance_mpc && (
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>DISTANCE</div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {formatScientific(bh.distance_mpc)} Mpc
            </div>
          </div>
        )}
        {bh.redshift !== null && bh.redshift !== undefined && (
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '8px 10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>REDSHIFT</div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              z = {bh.redshift.toFixed(4)}
            </div>
          </div>
        )}
      </div>

      {/* Comparison */}
      <div style={{
        fontSize: '12px',
        color: 'var(--text-secondary)',
        fontStyle: 'italic',
        marginBottom: '8px',
        padding: '4px 0',
      }}>
        {bh.comparison}
      </div>

      {/* Merger-specific info */}
      {bh.type === 'merger' && bh.mass_1 && bh.mass_2 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '12px',
          color: 'var(--text-secondary)',
          marginBottom: '8px',
          flexWrap: 'wrap',
        }}>
          <span style={{ background: color + '15', padding: '3px 8px', borderRadius: '6px' }}>
            {bh.mass_1} M&#x2609;
          </span>
          <span style={{ color: 'var(--text-muted)' }}>+</span>
          <span style={{ background: color + '15', padding: '3px 8px', borderRadius: '6px' }}>
            {bh.mass_2} M&#x2609;
          </span>
          {bh.final_mass && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>&rarr;</span>
              <span style={{ background: color + '25', padding: '3px 8px', borderRadius: '6px', fontWeight: 600 }}>
                {bh.final_mass} M&#x2609;
              </span>
            </>
          )}
          {bh.energy_radiated_solar && (
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              ({bh.energy_radiated_solar.toFixed(1)} M&#x2609; radiated)
            </span>
          )}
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
        {expanded ? 'Hide Details' : 'Full Physics & Analysis'}
      </button>

      {/* Expanded details */}
      {expanded && (
        <div style={{ marginTop: '12px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
            gap: '10px',
            marginBottom: '12px',
          }}>
            <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>EVENT HORIZON AREA</div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {formatScientific(bh.event_horizon_area_km2)} km&sup2;
              </div>
            </div>
            <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>EVAPORATION TIME</div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {formatEvapTime(bh.evaporation_time_yr)}
              </div>
            </div>
            {bh.ra !== null && bh.dec !== null && (
              <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>COORDINATES</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  RA {bh.ra?.toFixed(4)}&deg; / Dec {bh.dec?.toFixed(4)}&deg;
                </div>
              </div>
            )}
            <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '10px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>SOURCE</div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {bh.source}{bh.catalog ? ` (${bh.catalog})` : ''}
              </div>
            </div>
          </div>

          {/* AI Analysis */}
          {bh.ai_analysis && (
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
                {bh.ai_analysis}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────
export default function BlackHoleAtlasPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<AtlasData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'mass' | 'distance' | 'radius'>('mass');
  const [searching, setSearching] = useState(false);

  const fetchData = useCallback(async (search?: string, type?: string) => {
    const isSearch = !!search;
    if (isSearch) setSearching(true);
    else setLoading(true);

    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (type && type !== 'all') params.set('type', type);
      const qs = params.toString();
      const url = `/api/black-hole-atlas${qs ? '?' + qs : ''}`;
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
    setSearchQuery(searchInput.trim());
    fetchData(searchInput.trim() || undefined, typeFilter !== 'all' ? typeFilter : undefined);
  }, [searchInput, typeFilter, fetchData]);

  const handleTypeFilter = useCallback((type: string) => {
    setTypeFilter(type);
    fetchData(searchQuery || undefined, type !== 'all' ? type : undefined);
  }, [searchQuery, fetchData]);

  // Sort the black holes
  const sortedBHs = useMemo(() => {
    if (!data?.black_holes) return [];
    const bhs = [...data.black_holes];
    switch (sortBy) {
      case 'mass':
        bhs.sort((a, b) => b.mass_solar - a.mass_solar);
        break;
      case 'distance':
        bhs.sort((a, b) => (a.distance_mpc ?? Infinity) - (b.distance_mpc ?? Infinity));
        break;
      case 'radius':
        bhs.sort((a, b) => b.schwarzschild_radius_km - a.schwarzschild_radius_km);
        break;
    }
    return bhs;
  }, [data, sortBy]);

  const stats = data?.stats;
  const filterTypes = ['all', 'stellar', 'merger', 'supermassive'];

  // ── Render ─────────────────────────────────────────────────────────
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
              background: 'radial-gradient(circle at 30% 30%, #1a1a2e, #000)',
              border: '2px solid var(--accent-primary)',
              boxShadow: '0 0 20px rgba(124, 58, 237, 0.4), inset 0 0 15px rgba(0, 0, 0, 0.8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Circle size={20} color="#7c3aed" />
            </div>
            <h1 style={{ fontSize: isMobile ? '24px' : '32px', fontWeight: 800, margin: 0, background: 'linear-gradient(135deg, #a855f7, #7c3aed, #4c1d95)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Black Hole Atlas
            </h1>
          </div>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
            Comprehensive catalog of stellar, merger, and supermassive black holes
          </p>
        </div>

        {/* Loading */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0', gap: '16px' }}>
            <Loader2 size={36} color="#7c3aed" style={{ animation: 'spin 1s linear infinite' }} />
            <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Mapping the universe's darkest objects...</div>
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
              { label: 'TOTAL CATALOGED', value: stats.total, color: '#7c3aed' },
              { label: 'STELLAR MASS', value: stats.by_type?.stellar || 0, color: TYPE_COLORS.stellar },
              { label: 'MERGER REMNANTS', value: stats.by_type?.merger || 0, color: TYPE_COLORS.merger },
              { label: 'SUPERMASSIVE', value: stats.by_type?.supermassive || 0, color: TYPE_COLORS.supermassive },
              { label: 'TOTAL MASS', value: formatMass(stats.total_mass_solar) + ' M\u2609', color: '#c084fc' },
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
                  {typeof s.value === 'number' ? s.value.toLocaleString() : s.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Search & Filter */}
        {!loading && data && (
          <>
            {/* Type filter pills */}
            <div style={{
              display: 'flex',
              gap: '8px',
              marginBottom: '12px',
              flexWrap: 'wrap',
            }}>
              {filterTypes.map(t => {
                const active = typeFilter === t;
                const c = t === 'all' ? '#7c3aed' : TYPE_COLORS[t] || '#7c3aed';
                return (
                  <button
                    key={t}
                    onClick={() => handleTypeFilter(t)}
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
                    {t === 'all' ? 'All' : TYPE_LABELS[t]}
                  </button>
                );
              })}
            </div>

            {/* Search bar */}
            <div style={{
              display: 'flex',
              gap: '8px',
              marginBottom: '16px',
            }}>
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
                  placeholder="Search by name, type..."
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
                  background: 'var(--accent-primary)',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '0 20px',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  opacity: searching ? 0.7 : 1,
                }}
              >
                {searching ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Search'}
              </button>
            </div>

            {/* Sort selector */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '16px',
            }}>
              <ArrowUpDown size={14} color="var(--text-muted)" />
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sort:</span>
              {[
                { key: 'mass' as const, label: 'By Mass' },
                { key: 'distance' as const, label: 'By Distance' },
                { key: 'radius' as const, label: 'By Schwarzschild Radius' },
              ].map(s => (
                <button
                  key={s.key}
                  onClick={() => setSortBy(s.key)}
                  style={{
                    background: sortBy === s.key ? 'rgba(124, 58, 237, 0.15)' : 'var(--bg-card)',
                    border: `1px solid ${sortBy === s.key ? '#7c3aed' : 'var(--border-color)'}`,
                    borderRadius: '8px',
                    padding: '4px 12px',
                    fontSize: '11px',
                    color: sortBy === s.key ? '#a855f7' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontWeight: sortBy === s.key ? 600 : 400,
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Mass Scale */}
            {sortedBHs.length > 0 && <MassScale blackHoles={sortedBHs} isMobile={isMobile} />}

            {/* BH Cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
              gap: '14px',
            }}>
              {sortedBHs.map((bh, i) => (
                <BHCard key={`${bh.name}-${i}`} bh={bh} isMobile={isMobile} />
              ))}
            </div>

            {sortedBHs.length === 0 && !loading && !error && (
              <div style={{
                textAlign: 'center',
                padding: '40px',
                color: 'var(--text-muted)',
                fontSize: '14px',
              }}>
                No black holes found matching your criteria.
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
                Data from SIMBAD &amp; GWOSC | Updated {new Date(data.last_updated).toLocaleString()}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
