'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Loader2, AlertTriangle, Sun, ChevronDown, ChevronUp, Search, ArrowUpDown } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ───────────────────────────────────────────────────────────

interface StarData {
  name: string;
  ra: number | null;
  dec: number | null;
  spectral_type: string;
  spectral_class: string;
  luminosity_class: string | null;
  distance_pc: number | null;
  apparent_magnitude: number | null;
  absolute_magnitude: number | null;
  luminosity_solar: number | null;
  temperature_k: number | null;
  mass_solar: number | null;
  radius_solar: number | null;
  b_v_color: number | null;
  radial_velocity_km_s: number | null;
  log_g: number | null;
  main_sequence_lifetime_yr: number | null;
  evolutionary_stage: string;
  stellar_fate: string;
  fate_description: string;
  remnant: string;
  fate_color: string;
  remaining_lifetime_yr: number | null;
  spectral_color: string;
  ai_analysis: string | null;
}

interface HRPoint {
  name: string;
  temperature_k: number;
  luminosity_solar: number;
  spectral_class: string;
  evolutionary_stage: string;
  mass_solar: number | null;
  color: string;
}

interface StellarStats {
  total: number;
  by_spectral_class: Record<string, number>;
  by_fate: Record<string, number>;
  avg_temperature: number | null;
  avg_mass: number | null;
  hottest: { name: string; temperature_k: number } | null;
  coolest: { name: string; temperature_k: number } | null;
  most_luminous: { name: string; luminosity_solar: number } | null;
  most_massive: { name: string; mass_solar: number } | null;
  closest: { name: string; distance_pc: number } | null;
}

interface StellarResponse {
  stars: StarData[];
  hr_diagram: HRPoint[];
  stats: StellarStats;
  last_updated: string;
  error?: string;
}

// ── Constants ───────────────────────────────────────────────────────

const SPECTRAL_CLASSES = ['All', 'O', 'B', 'A', 'F', 'G', 'K', 'M'] as const;

const SPECTRAL_COLORS: Record<string, string> = {
  O: '#5599ff',
  B: '#aaccff',
  A: '#ffffff',
  F: '#ffffcc',
  G: '#ffff44',
  K: '#ffaa33',
  M: '#ff4422',
};

const SPECTRAL_LABELS: Record<string, string> = {
  O: 'O (Blue)',
  B: 'B (Blue-White)',
  A: 'A (White)',
  F: 'F (Yellow-White)',
  G: 'G (Yellow)',
  K: 'K (Orange)',
  M: 'M (Red)',
};

const FATE_COLORS: Record<string, string> = {
  'White Dwarf': '#00d4ff',
  'Neutron Star': '#7c3aed',
  'Black Hole': '#ef4444',
  'Brown Dwarf': '#8b6914',
  'Unknown': '#606070',
};

type SortKey = 'temperature' | 'mass' | 'luminosity' | 'distance' | 'name';

const SORT_OPTIONS: { label: string; value: SortKey }[] = [
  { label: 'Temperature', value: 'temperature' },
  { label: 'Mass', value: 'mass' },
  { label: 'Luminosity', value: 'luminosity' },
  { label: 'Distance', value: 'distance' },
  { label: 'Name', value: 'name' },
];

// ── Helpers ─────────────────────────────────────────────────────────

function formatYears(yr: number | null): string {
  if (yr == null) return '—';
  if (yr >= 1e12) return `${(yr / 1e12).toFixed(1)} trillion yr`;
  if (yr >= 1e9) return `${(yr / 1e9).toFixed(1)} Gyr`;
  if (yr >= 1e6) return `${(yr / 1e6).toFixed(1)} Myr`;
  if (yr >= 1e3) return `${(yr / 1e3).toFixed(0)} kyr`;
  return `${yr.toFixed(0)} yr`;
}

function formatNumber(n: number | null | undefined, decimals = 2): string {
  if (n == null) return '—';
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toFixed(decimals);
}

function formatTemp(k: number | null): string {
  if (k == null) return '—';
  if (k >= 10000) return `${(k / 1000).toFixed(0)}K K`;
  return `${k.toFixed(0)} K`;
}

// ── HR Diagram Component ────────────────────────────────────────────

const HR_WIDTH = 400;
const HR_HEIGHT = 400;
const HR_PAD = 40;
const T_MIN_LOG = Math.log10(2000);
const T_MAX_LOG = Math.log10(50000);
const L_MIN_LOG = Math.log10(0.0001);
const L_MAX_LOG = Math.log10(1000000);

function hrX(tempK: number): number {
  // Reversed: high temp on left
  const logT = Math.log10(Math.max(tempK, 2000));
  return HR_PAD + (HR_WIDTH - 2 * HR_PAD) * (1 - (logT - T_MIN_LOG) / (T_MAX_LOG - T_MIN_LOG));
}

function hrY(lumSolar: number): number {
  const logL = Math.log10(Math.max(lumSolar, 0.0001));
  return HR_PAD + (HR_HEIGHT - 2 * HR_PAD) * (1 - (logL - L_MIN_LOG) / (L_MAX_LOG - L_MIN_LOG));
}

function HRDiagram({
  points,
  selectedStar,
  onSelectStar,
  isMobile,
}: {
  points: HRPoint[];
  selectedStar: string | null;
  onSelectStar: (name: string) => void;
  isMobile: boolean;
}) {
  const size = isMobile ? 320 : 400;
  const scale = size / HR_WIDTH;

  return (
    <div style={{
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: '12px',
      padding: '16px',
      marginBottom: '24px',
    }}>
      <h3 style={{
        fontSize: '16px',
        fontWeight: 700,
        margin: '0 0 12px 0',
        color: '#f0f0f5',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
      }}>
        <Sun size={18} color="#ffff44" /> Hertzsprung-Russell Diagram
      </h3>
      <div style={{
        width: `${size}px`,
        height: `${size}px`,
        position: 'relative',
        margin: '0 auto',
        background: '#0a0a0f',
        borderRadius: '8px',
        border: '1px solid #2a2a3a',
        overflow: 'hidden',
      }}>
        {/* Main Sequence band */}
        <div style={{
          position: 'absolute',
          top: `${(HR_PAD - 20) * scale}px`,
          left: `${(HR_PAD - 20) * scale}px`,
          width: `${(HR_WIDTH - 2 * HR_PAD + 40) * scale}px`,
          height: `${(HR_HEIGHT - 2 * HR_PAD + 40) * scale}px`,
          background: 'linear-gradient(135deg, transparent 0%, #3b82f608 30%, #ffff4408 60%, #ff442208 90%, transparent 100%)',
          pointerEvents: 'none',
        }} />

        {/* Zone labels */}
        <div style={{
          position: 'absolute',
          top: `${30 * scale}px`,
          left: `${20 * scale}px`,
          fontSize: '9px',
          color: '#3b82f640',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}>Supergiants</div>
        <div style={{
          position: 'absolute',
          top: `${120 * scale}px`,
          left: `${20 * scale}px`,
          fontSize: '9px',
          color: '#ffaa3340',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}>Giants</div>
        <div style={{
          position: 'absolute',
          top: `${200 * scale}px`,
          right: `${20 * scale}px`,
          fontSize: '9px',
          color: '#ffffff30',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          textAlign: 'right',
        }}>Main Sequence</div>
        <div style={{
          position: 'absolute',
          bottom: `${30 * scale}px`,
          left: `${20 * scale}px`,
          fontSize: '9px',
          color: '#00d4ff30',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}>White Dwarfs</div>

        {/* Axis labels */}
        <div style={{
          position: 'absolute',
          bottom: '4px',
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: '10px',
          color: '#606070',
        }}>Temperature (K) — Hot ← → Cool</div>
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '2px',
          transform: 'translateY(-50%) rotate(-90deg)',
          fontSize: '10px',
          color: '#606070',
          whiteSpace: 'nowrap',
        }}>Luminosity (L☉)</div>

        {/* Temperature labels on bottom */}
        {[50000, 10000, 5000, 3000].map(t => (
          <div key={t} style={{
            position: 'absolute',
            bottom: `${14 * scale}px`,
            left: `${hrX(t) * scale - 12}px`,
            fontSize: '8px',
            color: '#606070',
          }}>{t >= 10000 ? `${t / 1000}K` : t}</div>
        ))}

        {/* Luminosity labels on left */}
        {[0.01, 1, 100, 10000, 1000000].map(l => (
          <div key={l} style={{
            position: 'absolute',
            top: `${hrY(l) * scale - 6}px`,
            left: '2px',
            fontSize: '8px',
            color: '#606070',
          }}>{l >= 1000 ? `${l / 1000}K` : l < 1 ? l.toString() : l}</div>
        ))}

        {/* Star dots */}
        {points.map((p, i) => {
          const x = hrX(p.temperature_k) * scale;
          const y = hrY(p.luminosity_solar) * scale;
          const dotSize = Math.max(4, Math.min(12, (p.mass_solar || 1) * 2));
          const isSelected = selectedStar === p.name;

          return (
            <div
              key={i}
              onClick={(e) => { e.stopPropagation(); onSelectStar(p.name); }}
              style={{
                position: 'absolute',
                left: `${x - dotSize / 2}px`,
                top: `${y - dotSize / 2}px`,
                width: `${dotSize}px`,
                height: `${dotSize}px`,
                borderRadius: '50%',
                background: p.color || '#ffffff',
                border: isSelected ? '2px solid #ffffff' : 'none',
                boxShadow: isSelected
                  ? `0 0 12px ${p.color || '#ffffff'}, 0 0 24px ${p.color || '#ffffff'}60`
                  : `0 0 4px ${p.color || '#ffffff'}60`,
                cursor: 'pointer',
                zIndex: isSelected ? 10 : 1,
                transition: 'box-shadow 0.2s, border 0.2s',
              }}
              title={`${p.name} — ${p.temperature_k.toFixed(0)}K, ${p.luminosity_solar.toFixed(2)}L☉`}
            />
          );
        })}
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '8px',
        marginTop: '12px',
        justifyContent: 'center',
      }}>
        {Object.entries(SPECTRAL_COLORS).map(([cls, color]) => (
          <div key={cls} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px' }}>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: color,
              boxShadow: `0 0 4px ${color}60`,
            }} />
            <span style={{ color: '#a0a0b0' }}>{cls}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────

export default function StellarEvolutionPage() {
  const isMobile = useIsMobile();

  const [stars, setStars] = useState<StarData[]>([]);
  const [hrDiagram, setHrDiagram] = useState<HRPoint[]>([]);
  const [stats, setStats] = useState<StellarStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [classFilter, setClassFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('temperature');
  const [sortDesc, setSortDesc] = useState(true);
  const [expandedStar, setExpandedStar] = useState<string | null>(null);
  const [selectedHRStar, setSelectedHRStar] = useState<string | null>(null);

  // Fetch data
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/stellar-evolution');
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data: StellarResponse = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setStars(data.stars ?? []);
        setHrDiagram(data.hr_diagram ?? []);
        setStats(data.stats ?? null);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Filtered and sorted stars
  const filteredStars = useMemo(() => {
    let result = [...stars];

    // Class filter
    if (classFilter !== 'All') {
      result = result.filter(s => s.spectral_class === classFilter);
    }

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(s =>
        s.name.toLowerCase().includes(q) ||
        s.spectral_type.toLowerCase().includes(q) ||
        s.evolutionary_stage.toLowerCase().includes(q)
      );
    }

    // Sort
    result.sort((a, b) => {
      let va: number, vb: number;
      switch (sortBy) {
        case 'temperature':
          va = a.temperature_k ?? 0; vb = b.temperature_k ?? 0; break;
        case 'mass':
          va = a.mass_solar ?? 0; vb = b.mass_solar ?? 0; break;
        case 'luminosity':
          va = a.luminosity_solar ?? 0; vb = b.luminosity_solar ?? 0; break;
        case 'distance':
          va = a.distance_pc ?? 99999; vb = b.distance_pc ?? 99999; break;
        case 'name':
          return sortDesc ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name);
        default:
          va = 0; vb = 0;
      }
      return sortDesc ? vb - va : va - vb;
    });

    return result;
  }, [stars, classFilter, searchQuery, sortBy, sortDesc]);

  // HR diagram points (always show all for context, highlight filtered)
  const filteredHR = useMemo(() => {
    if (classFilter === 'All' && !searchQuery.trim()) return hrDiagram;
    const filteredNames = new Set(filteredStars.map(s => s.name));
    return hrDiagram.filter(p => filteredNames.has(p.name));
  }, [hrDiagram, filteredStars, classFilter, searchQuery]);

  // Handle HR star selection
  const handleHRSelect = useCallback((name: string) => {
    setSelectedHRStar(prev => prev === name ? null : name);
    setExpandedStar(name);
    // Scroll to star card
    const el = document.getElementById(`star-${name}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  // ── Styles ──────────────────────────────────────────────────────

  const styles = {
    page: {
      minHeight: '100vh',
      paddingTop: '72px',
      background: '#0a0a0f',
      color: '#f0f0f5',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      padding: isMobile ? '16px' : '32px 48px',
    } as React.CSSProperties,
    header: {
      marginBottom: '32px',
    } as React.CSSProperties,
    titleRow: {
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      marginBottom: '8px',
    } as React.CSSProperties,
    title: {
      fontSize: isMobile ? '24px' : '32px',
      fontWeight: 800,
      background: 'linear-gradient(135deg, #ffff44, #ffaa33, #ff4422)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      margin: 0,
    } as React.CSSProperties,
    iconCircle: {
      width: '48px',
      height: '48px',
      borderRadius: '50%',
      background: 'linear-gradient(135deg, #ffaa33, #ff4422)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    } as React.CSSProperties,
    subtitle: {
      color: '#a0a0b0',
      fontSize: '14px',
      margin: 0,
    } as React.CSSProperties,
    statsGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
      gap: '12px',
      marginBottom: '24px',
    } as React.CSSProperties,
    statCard: (color: string) => ({
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: '12px',
      padding: '14px',
      borderTop: `3px solid ${color}`,
    }) as React.CSSProperties,
    statLabel: {
      fontSize: '11px',
      color: '#606070',
      textTransform: 'uppercase' as const,
      letterSpacing: '0.5px',
      marginBottom: '4px',
    } as React.CSSProperties,
    statValue: (color: string) => ({
      fontSize: '22px',
      fontWeight: 700,
      color: color,
    }) as React.CSSProperties,
    filterRow: {
      display: 'flex',
      flexWrap: 'wrap' as const,
      gap: '8px',
      marginBottom: '16px',
      alignItems: 'center',
    } as React.CSSProperties,
    filterPill: (active: boolean, color: string) => ({
      padding: '6px 14px',
      borderRadius: '20px',
      border: `1px solid ${active ? color : '#2a2a3a'}`,
      background: active ? `${color}20` : 'transparent',
      color: active ? color : '#a0a0b0',
      fontSize: '12px',
      fontWeight: 600,
      cursor: 'pointer',
      transition: 'all 0.2s',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
    }) as React.CSSProperties,
    searchInput: {
      flex: 1,
      minWidth: '200px',
      padding: '8px 14px 8px 36px',
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: '20px',
      color: '#f0f0f5',
      fontSize: '13px',
      outline: 'none',
    } as React.CSSProperties,
    searchWrapper: {
      position: 'relative' as const,
      flex: 1,
      minWidth: '200px',
    } as React.CSSProperties,
    sortRow: {
      display: 'flex',
      gap: '6px',
      marginBottom: '20px',
      alignItems: 'center',
      flexWrap: 'wrap' as const,
    } as React.CSSProperties,
    sortBtn: (active: boolean) => ({
      padding: '4px 12px',
      borderRadius: '8px',
      border: `1px solid ${active ? '#ffaa33' : '#2a2a3a'}`,
      background: active ? '#ffaa3320' : 'transparent',
      color: active ? '#ffaa33' : '#606070',
      fontSize: '11px',
      fontWeight: 600,
      cursor: 'pointer',
    }) as React.CSSProperties,
    card: (borderColor: string) => ({
      background: '#15151f',
      border: `1px solid ${borderColor}`,
      borderRadius: '12px',
      padding: '16px',
      marginBottom: '12px',
      cursor: 'pointer',
      transition: 'border-color 0.2s',
    }) as React.CSSProperties,
    cardHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    } as React.CSSProperties,
    starName: {
      fontSize: '16px',
      fontWeight: 700,
      color: '#f0f0f5',
      marginBottom: '2px',
    } as React.CSSProperties,
    classBadge: (color: string) => ({
      display: 'inline-block',
      padding: '2px 10px',
      borderRadius: '6px',
      fontSize: '11px',
      fontWeight: 700,
      background: `${color}25`,
      color: color,
      border: `1px solid ${color}50`,
      marginRight: '6px',
    }) as React.CSSProperties,
    metricsGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)',
      gap: '8px',
      marginTop: '10px',
    } as React.CSSProperties,
    metricBox: {
      background: '#12121a',
      borderRadius: '6px',
      padding: '6px 10px',
    } as React.CSSProperties,
    metricLabel: {
      fontSize: '10px',
      color: '#606070',
    } as React.CSSProperties,
    metricValue: {
      fontSize: '13px',
      fontWeight: 600,
      color: '#f0f0f5',
    } as React.CSSProperties,
    fateBox: (color: string) => ({
      marginTop: '12px',
      padding: '12px',
      background: '#12121a',
      borderRadius: '8px',
      borderLeft: `3px solid ${color}`,
    }) as React.CSSProperties,
    expandedSection: {
      marginTop: '12px',
      padding: '12px',
      background: '#12121a',
      borderRadius: '8px',
      border: '1px solid #2a2a3a',
    } as React.CSSProperties,
    aiBox: {
      marginTop: '12px',
      padding: '12px',
      background: '#1a0f2e',
      borderRadius: '8px',
      border: '1px solid #7c3aed40',
    } as React.CSSProperties,
    loadingOverlay: {
      display: 'flex',
      flexDirection: 'column' as const,
      alignItems: 'center',
      justifyContent: 'center',
      padding: '80px 20px',
      gap: '16px',
    } as React.CSSProperties,
    errorBox: {
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '16px',
      background: '#1a0a0a',
      border: '1px solid #ef444440',
      borderRadius: '12px',
      color: '#ef4444',
      marginBottom: '20px',
    } as React.CSSProperties,
  };

  // ── Loading ────────────────────────────────────────────────────

  if (loading) {
    return (
      <div style={styles.page}>
        <div style={styles.loadingOverlay}>
          <Loader2 size={32} style={{ color: '#ffaa33', animation: 'spin 1s linear infinite' }} />
          <p style={{ color: '#a0a0b0' }}>Loading stellar catalog from SIMBAD...</p>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── Error ──────────────────────────────────────────────────────

  if (error && stars.length === 0) {
    return (
      <div style={styles.page}>
        <div style={styles.errorBox}>
          <AlertTriangle size={20} />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.titleRow}>
          <div style={styles.iconCircle}>
            <Sun size={24} color="#ffffff" />
          </div>
          <div>
            <h1 style={styles.title}>Stellar Evolution Engine</h1>
            <p style={styles.subtitle}>Real star data with lifecycle prediction and fate determination</p>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div style={styles.statsGrid}>
        <div style={styles.statCard('#f0f0f5')}>
          <div style={styles.statLabel}>Total Stars</div>
          <div style={styles.statValue('#f0f0f5')}>{stats?.total ?? stars.length}</div>
        </div>
        <div style={styles.statCard('#5599ff')}>
          <div style={styles.statLabel}>O/B (Hot)</div>
          <div style={styles.statValue('#5599ff')}>
            {(stats?.by_spectral_class?.O ?? 0) + (stats?.by_spectral_class?.B ?? 0)}
          </div>
        </div>
        <div style={styles.statCard('#ffffcc')}>
          <div style={styles.statLabel}>A/F (Warm)</div>
          <div style={styles.statValue('#ffffcc')}>
            {(stats?.by_spectral_class?.A ?? 0) + (stats?.by_spectral_class?.F ?? 0)}
          </div>
        </div>
        <div style={styles.statCard('#ffff44')}>
          <div style={styles.statLabel}>G/K (Solar)</div>
          <div style={styles.statValue('#ffff44')}>
            {(stats?.by_spectral_class?.G ?? 0) + (stats?.by_spectral_class?.K ?? 0)}
          </div>
        </div>
        <div style={styles.statCard('#ff4422')}>
          <div style={styles.statLabel}>M (Cool)</div>
          <div style={styles.statValue('#ff4422')}>{stats?.by_spectral_class?.M ?? 0}</div>
        </div>
      </div>

      {/* Spectral Class Filter Pills */}
      <div style={styles.filterRow}>
        {SPECTRAL_CLASSES.map(cls => {
          const color = cls === 'All' ? '#f0f0f5' : (SPECTRAL_COLORS[cls] || '#f0f0f5');
          const count = cls === 'All' ? stars.length : (stats?.by_spectral_class?.[cls] ?? 0);
          return (
            <button
              key={cls}
              style={styles.filterPill(classFilter === cls, color)}
              onClick={() => setClassFilter(cls)}
            >
              {cls === 'All' ? (
                <>All ({count})</>
              ) : (
                <>
                  <div style={{
                    width: '8px', height: '8px', borderRadius: '50%',
                    background: color, boxShadow: `0 0 4px ${color}60`,
                  }} />
                  {cls} ({count})
                </>
              )}
            </button>
          );
        })}

        {/* Search */}
        <div style={styles.searchWrapper}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#606070' }} />
          <input
            type="text"
            placeholder="Search stars..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={styles.searchInput}
          />
        </div>
      </div>

      {/* Sort Options */}
      <div style={styles.sortRow}>
        <span style={{ fontSize: '11px', color: '#606070', marginRight: '4px' }}>Sort by:</span>
        {SORT_OPTIONS.map(opt => (
          <button
            key={opt.value}
            style={styles.sortBtn(sortBy === opt.value)}
            onClick={() => {
              if (sortBy === opt.value) {
                setSortDesc(!sortDesc);
              } else {
                setSortBy(opt.value);
                setSortDesc(true);
              }
            }}
          >
            {opt.label}
            {sortBy === opt.value && (
              <ArrowUpDown size={10} style={{ display: 'inline', marginLeft: '4px' }} />
            )}
          </button>
        ))}
      </div>

      {/* HR Diagram */}
      <HRDiagram
        points={filteredHR}
        selectedStar={selectedHRStar}
        onSelectStar={handleHRSelect}
        isMobile={isMobile}
      />

      {/* Star Cards */}
      <div style={{ fontSize: '13px', color: '#606070', marginBottom: '12px' }}>
        Showing {filteredStars.length} of {stars.length} stars
      </div>

      {filteredStars.map((star) => {
        const isExpanded = expandedStar === star.name;
        const sColor = star.spectral_color || '#ffffff';
        const fateColor = FATE_COLORS[star.remnant] || star.fate_color || '#606070';

        return (
          <div
            key={star.name}
            id={`star-${star.name}`}
            style={styles.card(isExpanded || selectedHRStar === star.name ? sColor : '#2a2a3a')}
            onClick={() => {
              setExpandedStar(isExpanded ? null : star.name);
              setSelectedHRStar(star.name);
            }}
          >
            <div style={styles.cardHeader}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={styles.classBadge(sColor)}>{star.spectral_class}</span>
                  <span style={styles.starName}>{star.name}</span>
                </div>
                <div style={{ fontSize: '12px', color: '#a0a0b0', marginTop: '2px' }}>
                  {star.spectral_type} — {star.evolutionary_stage}
                </div>
              </div>
              <div style={{ color: '#606070' }}>
                {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </div>

            {/* Key Metrics */}
            <div style={styles.metricsGrid}>
              <div style={styles.metricBox}>
                <div style={styles.metricLabel}>Temperature</div>
                <div style={{ ...styles.metricValue, color: sColor }}>
                  {star.temperature_k != null ? `${formatNumber(star.temperature_k, 0)} K` : '—'}
                </div>
              </div>
              <div style={styles.metricBox}>
                <div style={styles.metricLabel}>Mass</div>
                <div style={styles.metricValue}>
                  {star.mass_solar != null ? `${star.mass_solar.toFixed(2)} M☉` : '—'}
                </div>
              </div>
              <div style={styles.metricBox}>
                <div style={styles.metricLabel}>Radius</div>
                <div style={styles.metricValue}>
                  {star.radius_solar != null ? `${star.radius_solar.toFixed(2)} R☉` : '—'}
                </div>
              </div>
              <div style={styles.metricBox}>
                <div style={styles.metricLabel}>Luminosity</div>
                <div style={styles.metricValue}>
                  {star.luminosity_solar != null ? `${formatNumber(star.luminosity_solar)} L☉` : '—'}
                </div>
              </div>
              <div style={styles.metricBox}>
                <div style={styles.metricLabel}>Distance</div>
                <div style={styles.metricValue}>
                  {star.distance_pc != null ? `${star.distance_pc.toFixed(1)} pc` : '—'}
                </div>
              </div>
              <div style={styles.metricBox}>
                <div style={styles.metricLabel}>MS Lifetime</div>
                <div style={styles.metricValue}>
                  {formatYears(star.main_sequence_lifetime_yr)}
                </div>
              </div>
            </div>

            {/* Fate Box */}
            <div style={styles.fateBox(fateColor)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Stellar Fate</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: fateColor }}>
                    {star.stellar_fate}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Remaining</div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#a0a0b0' }}>
                    {formatYears(star.remaining_lifetime_yr)}
                  </div>
                </div>
              </div>
            </div>

            {/* Expanded Details */}
            {isExpanded && (
              <div style={styles.expandedSection}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr',
                  gap: '12px',
                  marginBottom: '12px',
                }}>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Spectral Type</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>{star.spectral_type}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Luminosity Class</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>{star.luminosity_class || '—'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Evolutionary Stage</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>{star.evolutionary_stage}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Apparent Magnitude</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      {star.apparent_magnitude != null ? star.apparent_magnitude.toFixed(2) : '—'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Absolute Magnitude</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      {star.absolute_magnitude != null ? star.absolute_magnitude.toFixed(2) : '—'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>B-V Color Index</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      {star.b_v_color != null ? star.b_v_color.toFixed(3) : '—'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Radial Velocity</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      {star.radial_velocity_km_s != null ? `${star.radial_velocity_km_s.toFixed(1)} km/s` : '—'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Surface Gravity (log g)</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      {star.log_g != null ? star.log_g.toFixed(2) : '—'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: '#606070' }}>Coordinates</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      {star.ra != null && star.dec != null
                        ? `${star.ra.toFixed(3)}°, ${star.dec >= 0 ? '+' : ''}${star.dec.toFixed(3)}°`
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Fate description */}
                <div style={{
                  padding: '10px',
                  background: `${fateColor}10`,
                  borderRadius: '6px',
                  borderLeft: `3px solid ${fateColor}`,
                  marginBottom: '8px',
                }}>
                  <div style={{ fontSize: '11px', color: '#606070', marginBottom: '4px' }}>Fate Description</div>
                  <div style={{ fontSize: '13px', color: '#a0a0b0', lineHeight: 1.5 }}>
                    {star.fate_description}
                  </div>
                </div>

                {/* Remnant badge */}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <div style={{
                    padding: '4px 12px',
                    borderRadius: '20px',
                    background: `${fateColor}20`,
                    color: fateColor,
                    fontSize: '12px',
                    fontWeight: 700,
                    border: `1px solid ${fateColor}40`,
                  }}>
                    Remnant: {star.remnant}
                  </div>
                  <div style={{
                    padding: '4px 12px',
                    borderRadius: '20px',
                    background: `${sColor}20`,
                    color: sColor,
                    fontSize: '12px',
                    fontWeight: 600,
                    border: `1px solid ${sColor}40`,
                  }}>
                    Class {star.spectral_class}
                  </div>
                </div>

                {/* AI Analysis */}
                {star.ai_analysis && (
                  <div style={styles.aiBox}>
                    <div style={{ fontSize: '11px', color: '#7c3aed', fontWeight: 600, marginBottom: '6px' }}>
                      AI Analysis
                    </div>
                    <div style={{ fontSize: '13px', color: '#c4b5fd', lineHeight: 1.6 }}>
                      {star.ai_analysis}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {filteredStars.length === 0 && !loading && (
        <div style={{ textAlign: 'center', padding: '40px', color: '#606070' }}>
          No stars match the current filters.
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
