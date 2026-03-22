'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Loader2, AlertTriangle, Eye, ChevronDown, ChevronUp, MapPin, Calculator, List, Zap } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ───────────────────────────────────────────────────────────

interface KnownLens {
  name: string;
  ra: number | null;
  dec: number | null;
  type: string;
  redshift: number | null;
  source_redshift?: number | null;
  apparent_mag_v?: number | null;
  einstein_radius_arcsec: number | null;
  einstein_radius_kpc: number | null;
  assumed_mass_solar?: number;
  estimated_mass_solar?: number;
  assumed_source_z?: number;
  lens_mass_note?: string;
  source: string;
}

interface MagnificationPoint {
  offset_theta_E: number;
  magnification: number;
}

interface CalculatorResult {
  lens_mass_solar: number;
  lens_mass_kg: number;
  lens_redshift: number;
  source_redshift: number;
  distances: { d_L_mpc: number; d_S_mpc: number; d_LS_mpc: number };
  einstein_radius_arcsec: number;
  einstein_radius_kpc: number;
  magnification_profile: MagnificationPoint[];
  image_positions_arcsec: { theta_plus: number; theta_minus: number; source_offset_arcsec: number };
  time_delay_days: number;
  critical_surface_density_kg_m2: number;
  error?: string;
}

interface LensingStats {
  total_known_lenses: number;
  with_redshift: number;
  with_einstein_radius: number;
  avg_einstein_radius_arcsec: number | null;
  avg_redshift: number | null;
  min_redshift: number | null;
  max_redshift: number | null;
}

interface LensingResponse {
  known_lenses: KnownLens[];
  calculator: CalculatorResult | null;
  stats: LensingStats;
  last_updated: string;
  error?: string;
}

// ── Helpers ─────────────────────────────────────────────────────────

function formatNumber(n: number | null | undefined, decimals = 2): string {
  if (n == null) return '—';
  if (Math.abs(n) >= 1e12) return (n / 1e12).toFixed(1) + 'T';
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return n.toFixed(decimals);
}

function formatScientific(n: number | null | undefined): string {
  if (n == null) return '—';
  if (n === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(n)));
  const mantissa = n / Math.pow(10, exp);
  return `${mantissa.toFixed(2)} × 10^${exp}`;
}

function formatCoord(ra: number | null, dec: number | null): string {
  if (ra == null || dec == null) return '—';
  return `${ra.toFixed(3)}°, ${dec >= 0 ? '+' : ''}${dec.toFixed(3)}°`;
}

// ── Mass Presets ────────────────────────────────────────────────────

const MASS_PRESETS = [
  { label: 'Star (1 M☉)', value: 1 },
  { label: 'Heavy Star (10 M☉)', value: 10 },
  { label: 'IMBH (10⁴ M☉)', value: 1e4 },
  { label: 'Galaxy (10¹¹ M☉)', value: 1e11 },
  { label: 'Massive Galaxy (10¹² M☉)', value: 1e12 },
  { label: 'Galaxy Cluster (10¹⁴ M☉)', value: 1e14 },
];

// ── Main Component ──────────────────────────────────────────────────

export default function LensingLabPage() {
  const isMobile = useIsMobile();

  // Catalog state
  const [lenses, setLenses] = useState<KnownLens[]>([]);
  const [stats, setStats] = useState<LensingStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedLens, setExpandedLens] = useState<string | null>(null);

  // Tab state
  const [activeTab, setActiveTab] = useState<'catalog' | 'calculator'>('catalog');

  // Calculator state
  const [calcMass, setCalcMass] = useState<string>('100000000000');
  const [calcLensZ, setCalcLensZ] = useState<string>('0.5');
  const [calcSourceZ, setCalcSourceZ] = useState<string>('2.0');
  const [calcResult, setCalcResult] = useState<CalculatorResult | null>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  // Fetch catalog
  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/lensing-lab');
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data: LensingResponse = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setLenses(data.known_lenses ?? []);
        setStats(data.stats ?? null);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCatalog(); }, [fetchCatalog]);

  // Calculate lensing
  const handleCalculate = useCallback(async () => {
    const mass = parseFloat(calcMass);
    const lz = parseFloat(calcLensZ);
    const sz = parseFloat(calcSourceZ);
    if (isNaN(mass) || isNaN(lz) || isNaN(sz)) {
      setCalcError('Please enter valid numbers');
      return;
    }
    if (lz >= sz) {
      setCalcError('Lens redshift must be less than source redshift');
      return;
    }
    if (lz <= 0 || sz <= 0 || mass <= 0) {
      setCalcError('All values must be positive');
      return;
    }

    setCalcLoading(true);
    setCalcError(null);
    setCalcResult(null);
    try {
      const params = new URLSearchParams({
        lens_mass: String(mass),
        source_z: String(sz),
        lens_z: String(lz),
      });
      const res = await fetch(`/api/lensing-lab?${params}`);
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data: LensingResponse = await res.json();
      if (data.calculator?.error) {
        setCalcError(data.calculator.error);
      } else if (data.calculator) {
        setCalcResult(data.calculator);
      } else {
        setCalcError('No calculator result returned');
      }
    } catch (e) {
      setCalcError(String(e));
    } finally {
      setCalcLoading(false);
    }
  }, [calcMass, calcLensZ, calcSourceZ]);

  // Lenses with Einstein radius
  const lensesWithRadius = useMemo(
    () => lenses.filter(l => l.einstein_radius_arcsec != null && l.einstein_radius_arcsec > 0),
    [lenses]
  );

  // ── Styles ──────────────────────────────────────────────────────

  const styles = {
    page: {
      minHeight: '100vh',
      background: '#0a0a0f',
      color: '#f0f0f5',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      padding: isMobile ? '100px 16px 16px' : '100px 48px 32px',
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
      background: 'linear-gradient(135deg, #3b82f6, #6366f1, #4f46e5)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      margin: 0,
    } as React.CSSProperties,
    iconCircle: {
      width: '48px',
      height: '48px',
      borderRadius: '50%',
      background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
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
    tabs: {
      display: 'flex',
      gap: '4px',
      background: '#12121a',
      borderRadius: '12px',
      padding: '4px',
      marginBottom: '24px',
      width: 'fit-content',
    } as React.CSSProperties,
    tab: (active: boolean) => ({
      padding: '10px 24px',
      borderRadius: '10px',
      border: 'none',
      cursor: 'pointer',
      fontSize: '14px',
      fontWeight: 600,
      background: active ? 'linear-gradient(135deg, #3b82f6, #6366f1)' : 'transparent',
      color: active ? '#ffffff' : '#a0a0b0',
      transition: 'all 0.2s',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    }) as React.CSSProperties,
    statsGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
      gap: '16px',
      marginBottom: '24px',
    } as React.CSSProperties,
    statCard: {
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: '12px',
      padding: '16px',
    } as React.CSSProperties,
    statLabel: {
      fontSize: '11px',
      color: '#606070',
      textTransform: 'uppercase' as const,
      letterSpacing: '0.5px',
      marginBottom: '4px',
    } as React.CSSProperties,
    statValue: {
      fontSize: '24px',
      fontWeight: 700,
      color: '#3b82f6',
    } as React.CSSProperties,
    card: {
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: '12px',
      padding: '16px',
      marginBottom: '12px',
      cursor: 'pointer',
      transition: 'border-color 0.2s',
    } as React.CSSProperties,
    cardHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    } as React.CSSProperties,
    lensName: {
      fontSize: '16px',
      fontWeight: 700,
      color: '#f0f0f5',
      marginBottom: '4px',
    } as React.CSSProperties,
    badge: (color: string) => ({
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: '6px',
      fontSize: '10px',
      fontWeight: 600,
      background: `${color}20`,
      color: color,
      border: `1px solid ${color}40`,
    }) as React.CSSProperties,
    metricsRow: {
      display: 'flex',
      flexWrap: 'wrap' as const,
      gap: '8px',
      marginTop: '8px',
    } as React.CSSProperties,
    metric: {
      background: '#12121a',
      borderRadius: '6px',
      padding: '4px 10px',
      fontSize: '11px',
    } as React.CSSProperties,
    metricLabel: {
      color: '#606070',
    } as React.CSSProperties,
    metricValue: {
      color: '#f0f0f5',
      fontWeight: 600,
    } as React.CSSProperties,
    expandedSection: {
      marginTop: '12px',
      padding: '12px',
      background: '#12121a',
      borderRadius: '8px',
      border: '1px solid #2a2a3a',
    } as React.CSSProperties,
    // Calculator styles
    calcForm: {
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: '12px',
      padding: '24px',
      marginBottom: '24px',
    } as React.CSSProperties,
    inputGroup: {
      marginBottom: '20px',
    } as React.CSSProperties,
    inputLabel: {
      display: 'block',
      fontSize: '13px',
      fontWeight: 600,
      color: '#a0a0b0',
      marginBottom: '8px',
    } as React.CSSProperties,
    input: {
      width: '100%',
      padding: '10px 14px',
      background: '#0a0a0f',
      border: '1px solid #2a2a3a',
      borderRadius: '8px',
      color: '#f0f0f5',
      fontSize: '14px',
      outline: 'none',
      boxSizing: 'border-box' as const,
    } as React.CSSProperties,
    presetRow: {
      display: 'flex',
      flexWrap: 'wrap' as const,
      gap: '6px',
      marginTop: '8px',
    } as React.CSSProperties,
    presetBtn: (active: boolean) => ({
      padding: '4px 10px',
      borderRadius: '6px',
      border: `1px solid ${active ? '#3b82f6' : '#2a2a3a'}`,
      background: active ? '#3b82f620' : 'transparent',
      color: active ? '#3b82f6' : '#a0a0b0',
      fontSize: '11px',
      cursor: 'pointer',
      fontWeight: 500,
    }) as React.CSSProperties,
    slider: {
      width: '100%',
      marginTop: '8px',
      accentColor: '#6366f1',
    } as React.CSSProperties,
    calcButton: {
      width: '100%',
      padding: '14px',
      borderRadius: '10px',
      border: 'none',
      background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
      color: '#ffffff',
      fontSize: '16px',
      fontWeight: 700,
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
    } as React.CSSProperties,
    resultSection: {
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: '12px',
      padding: '24px',
      marginBottom: '16px',
    } as React.CSSProperties,
    resultTitle: {
      fontSize: '18px',
      fontWeight: 700,
      color: '#f0f0f5',
      marginBottom: '16px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    } as React.CSSProperties,
    bigNumber: {
      fontSize: isMobile ? '32px' : '48px',
      fontWeight: 800,
      background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      textAlign: 'center' as const,
      marginBottom: '4px',
    } as React.CSSProperties,
    bigLabel: {
      textAlign: 'center' as const,
      color: '#606070',
      fontSize: '12px',
    } as React.CSSProperties,
    distanceDiagram: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '20px',
      position: 'relative' as const,
    } as React.CSSProperties,
    diagramNode: {
      display: 'flex',
      flexDirection: 'column' as const,
      alignItems: 'center',
      gap: '4px',
      zIndex: 1,
    } as React.CSSProperties,
    diagramDot: (color: string) => ({
      width: '16px',
      height: '16px',
      borderRadius: '50%',
      background: color,
      border: `2px solid ${color}`,
      boxShadow: `0 0 12px ${color}60`,
    }) as React.CSSProperties,
    diagramLine: {
      position: 'absolute' as const,
      top: '50%',
      left: '60px',
      right: '60px',
      height: '2px',
      background: 'linear-gradient(90deg, #3b82f6, #6366f1, #4f46e5)',
      zIndex: 0,
    } as React.CSSProperties,
    magBar: (height: number, maxHeight: number) => ({
      width: isMobile ? '20px' : '32px',
      height: `${Math.min((height / maxHeight) * 120, 120)}px`,
      background: 'linear-gradient(to top, #3b82f6, #6366f1)',
      borderRadius: '4px 4px 0 0',
      minHeight: '4px',
    }) as React.CSSProperties,
    // Lensing SVG diagram
    svgContainer: {
      width: '100%',
      maxWidth: '400px',
      margin: '0 auto',
      aspectRatio: '1',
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

  // ── Loading State ──────────────────────────────────────────────

  if (loading) {
    return (
      <div style={styles.page}>
        <div style={styles.loadingOverlay}>
          <Loader2 size={32} style={{ color: '#3b82f6', animation: 'spin 1s linear infinite' }} />
          <p style={{ color: '#a0a0b0' }}>Loading gravitational lens catalog...</p>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── Error State ────────────────────────────────────────────────

  if (error && lenses.length === 0) {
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
            <Eye size={24} color="#ffffff" />
          </div>
          <div>
            <h1 style={styles.title}>Gravitational Lensing Lab</h1>
            <p style={styles.subtitle}>Einstein ring calculator and known lens system catalog</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={styles.tabs}>
        <button style={styles.tab(activeTab === 'catalog')} onClick={() => setActiveTab('catalog')}>
          <List size={16} /> Known Lenses
        </button>
        <button style={styles.tab(activeTab === 'calculator')} onClick={() => setActiveTab('calculator')}>
          <Calculator size={16} /> Lensing Calculator
        </button>
      </div>

      {/* ── CATALOG TAB ─────────────────────────────────────────── */}
      {activeTab === 'catalog' && (
        <>
          {/* Stats */}
          <div style={styles.statsGrid}>
            <div style={styles.statCard}>
              <div style={styles.statLabel}>Total Known</div>
              <div style={styles.statValue}>{stats?.total_known_lenses ?? lenses.length}</div>
            </div>
            <div style={styles.statCard}>
              <div style={styles.statLabel}>With Redshift</div>
              <div style={styles.statValue}>{stats?.with_redshift ?? '—'}</div>
            </div>
            <div style={styles.statCard}>
              <div style={styles.statLabel}>Avg Einstein Radius</div>
              <div style={{ ...styles.statValue, fontSize: '20px' }}>
                {stats?.avg_einstein_radius_arcsec != null ? `${stats.avg_einstein_radius_arcsec.toFixed(2)}″` : '—'}
              </div>
            </div>
            <div style={styles.statCard}>
              <div style={styles.statLabel}>Redshift Range</div>
              <div style={{ ...styles.statValue, fontSize: '18px' }}>
                {stats?.min_redshift != null && stats?.max_redshift != null
                  ? `${stats.min_redshift.toFixed(2)} — ${stats.max_redshift.toFixed(2)}`
                  : '—'}
              </div>
            </div>
          </div>

          {/* Lens Cards */}
          {lenses.map((lens) => {
            const isExpanded = expandedLens === lens.name;
            return (
              <div
                key={lens.name}
                style={{
                  ...styles.card,
                  borderColor: isExpanded ? '#3b82f6' : '#2a2a3a',
                }}
                onClick={() => setExpandedLens(isExpanded ? null : lens.name)}
              >
                <div style={styles.cardHeader}>
                  <div>
                    <div style={styles.lensName}>{lens.name}</div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={styles.badge('#6366f1')}>{lens.type}</span>
                      <span style={styles.badge('#3b82f6')}>{lens.source}</span>
                    </div>
                  </div>
                  <div style={{ color: '#606070' }}>
                    {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                </div>

                {/* Metrics row */}
                <div style={styles.metricsRow}>
                  {lens.redshift != null && (
                    <div style={styles.metric}>
                      <span style={styles.metricLabel}>z = </span>
                      <span style={styles.metricValue}>{lens.redshift.toFixed(4)}</span>
                    </div>
                  )}
                  {lens.einstein_radius_arcsec != null && (
                    <div style={styles.metric}>
                      <span style={styles.metricLabel}>Einstein Radius: </span>
                      <span style={styles.metricValue}>{lens.einstein_radius_arcsec.toFixed(3)}″</span>
                    </div>
                  )}
                  {lens.einstein_radius_kpc != null && (
                    <div style={styles.metric}>
                      <span style={styles.metricLabel}>Physical Size: </span>
                      <span style={styles.metricValue}>{lens.einstein_radius_kpc.toFixed(2)} kpc</span>
                    </div>
                  )}
                  {lens.ra != null && lens.dec != null && (
                    <div style={styles.metric}>
                      <MapPin size={10} style={{ display: 'inline', marginRight: '4px', color: '#606070' }} />
                      <span style={styles.metricValue}>{formatCoord(lens.ra, lens.dec)}</span>
                    </div>
                  )}
                </div>

                {/* Expanded details */}
                {isExpanded && (
                  <div style={styles.expandedSection}>
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                      gap: '12px',
                    }}>
                      <div>
                        <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Right Ascension</div>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>{lens.ra != null ? `${lens.ra.toFixed(4)}°` : '—'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Declination</div>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>{lens.dec != null ? `${lens.dec.toFixed(4)}°` : '—'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Redshift</div>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>{lens.redshift != null ? lens.redshift.toFixed(6) : '—'}</div>
                      </div>
                      {(lens as any).source_redshift != null && (
                        <div>
                          <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Source Redshift</div>
                          <div style={{ fontSize: '14px', fontWeight: 600 }}>{(lens as any).source_redshift.toFixed(4)}</div>
                        </div>
                      )}
                      <div>
                        <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Einstein Radius</div>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>
                          {lens.einstein_radius_arcsec != null ? `${lens.einstein_radius_arcsec.toFixed(4)}″` : '—'}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Physical Einstein Radius</div>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>
                          {lens.einstein_radius_kpc != null ? `${lens.einstein_radius_kpc.toFixed(3)} kpc` : '—'}
                        </div>
                      </div>
                      {lens.apparent_mag_v != null && (
                        <div>
                          <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Apparent Mag (V)</div>
                          <div style={{ fontSize: '14px', fontWeight: 600 }}>{lens.apparent_mag_v.toFixed(2)}</div>
                        </div>
                      )}
                      {lens.lens_mass_note && (
                        <div style={{ gridColumn: isMobile ? '1' : '1 / -1' }}>
                          <div style={{ fontSize: '11px', color: '#606070', marginBottom: '2px' }}>Lens Mass Estimate</div>
                          <div style={{ fontSize: '14px', fontWeight: 600, color: '#6366f1' }}>{lens.lens_mass_note}</div>
                        </div>
                      )}
                    </div>

                    {/* Visual Einstein ring representation */}
                    {lens.einstein_radius_arcsec != null && lens.einstein_radius_arcsec > 0 && (
                      <div style={{ marginTop: '16px', textAlign: 'center' }}>
                        <div style={{ fontSize: '11px', color: '#606070', marginBottom: '8px' }}>Einstein Ring (proportional)</div>
                        <div style={{
                          width: '120px',
                          height: '120px',
                          borderRadius: '50%',
                          border: '2px solid #6366f1',
                          boxShadow: '0 0 20px #6366f140, inset 0 0 20px #6366f110',
                          margin: '0 auto',
                          position: 'relative',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          <div style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            background: '#3b82f6',
                            boxShadow: '0 0 8px #3b82f6',
                          }} />
                          <div style={{
                            position: 'absolute',
                            bottom: '-20px',
                            fontSize: '10px',
                            color: '#a0a0b0',
                          }}>
                            {lens.einstein_radius_arcsec.toFixed(3)}″
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {lenses.length === 0 && !loading && (
            <div style={{ textAlign: 'center', padding: '40px', color: '#606070' }}>
              No gravitational lens systems found.
            </div>
          )}
        </>
      )}

      {/* ── CALCULATOR TAB ──────────────────────────────────────── */}
      {activeTab === 'calculator' && (
        <>
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
            gap: '24px',
          }}>
            {/* Input form */}
            <div style={styles.calcForm}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginTop: 0, marginBottom: '20px', color: '#f0f0f5' }}>
                Lensing Configuration
              </h3>

              {/* Mass input */}
              <div style={styles.inputGroup}>
                <label style={styles.inputLabel}>Lens Mass (Solar Masses)</label>
                <input
                  type="number"
                  value={calcMass}
                  onChange={(e) => setCalcMass(e.target.value)}
                  style={styles.input}
                  placeholder="e.g. 1e11"
                />
                <div style={styles.presetRow}>
                  {MASS_PRESETS.map((p) => (
                    <button
                      key={p.value}
                      style={styles.presetBtn(calcMass === String(p.value))}
                      onClick={() => setCalcMass(String(p.value))}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lens redshift */}
              <div style={styles.inputGroup}>
                <label style={styles.inputLabel}>
                  Lens Redshift (z<sub>L</sub>): {parseFloat(calcLensZ).toFixed(2)}
                </label>
                <input
                  type="range"
                  min="0.01"
                  max="5.0"
                  step="0.01"
                  value={calcLensZ}
                  onChange={(e) => setCalcLensZ(e.target.value)}
                  style={styles.slider}
                />
                <input
                  type="number"
                  value={calcLensZ}
                  onChange={(e) => setCalcLensZ(e.target.value)}
                  min="0.01"
                  max="5.0"
                  step="0.01"
                  style={{ ...styles.input, marginTop: '6px' }}
                />
              </div>

              {/* Source redshift */}
              <div style={styles.inputGroup}>
                <label style={styles.inputLabel}>
                  Source Redshift (z<sub>S</sub>): {parseFloat(calcSourceZ).toFixed(2)}
                </label>
                <input
                  type="range"
                  min="0.01"
                  max="10.0"
                  step="0.01"
                  value={calcSourceZ}
                  onChange={(e) => setCalcSourceZ(e.target.value)}
                  style={styles.slider}
                />
                <input
                  type="number"
                  value={calcSourceZ}
                  onChange={(e) => setCalcSourceZ(e.target.value)}
                  min="0.01"
                  max="10.0"
                  step="0.01"
                  style={{ ...styles.input, marginTop: '6px' }}
                />
              </div>

              {/* Calculate button */}
              <button
                style={{
                  ...styles.calcButton,
                  opacity: calcLoading ? 0.7 : 1,
                }}
                onClick={handleCalculate}
                disabled={calcLoading}
              >
                {calcLoading ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Calculator size={18} />}
                {calcLoading ? 'Calculating...' : 'Calculate Lensing'}
              </button>

              {calcError && (
                <div style={{ ...styles.errorBox, marginTop: '12px', marginBottom: 0 }}>
                  <AlertTriangle size={16} />
                  <span style={{ fontSize: '13px' }}>{calcError}</span>
                </div>
              )}
            </div>

            {/* Einstein Ring SVG Diagram */}
            <div style={styles.calcForm}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginTop: 0, marginBottom: '16px', color: '#f0f0f5' }}>
                Lensing Diagram
              </h3>
              <div style={styles.svgContainer}>
                <svg viewBox="0 0 400 400" style={{ width: '100%', height: '100%' }}>
                  {/* Background grid */}
                  <defs>
                    <radialGradient id="ringGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity="0.05" />
                      <stop offset="80%" stopColor="#6366f1" stopOpacity="0.02" />
                      <stop offset="100%" stopColor="transparent" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <circle cx="200" cy="200" r="180" fill="url(#ringGlow)" />

                  {/* Axes */}
                  <line x1="200" y1="20" x2="200" y2="380" stroke="#2a2a3a" strokeWidth="1" strokeDasharray="4,4" />
                  <line x1="20" y1="200" x2="380" y2="200" stroke="#2a2a3a" strokeWidth="1" strokeDasharray="4,4" />

                  {/* Einstein ring */}
                  {calcResult && calcResult.einstein_radius_arcsec > 0 && (
                    <>
                      <circle
                        cx="200"
                        cy="200"
                        r="80"
                        fill="none"
                        stroke="#6366f1"
                        strokeWidth="2"
                        strokeDasharray="6,3"
                        opacity="0.8"
                      />
                      <text x="200" y="108" textAnchor="middle" fill="#6366f1" fontSize="11">
                        Einstein Ring ({calcResult.einstein_radius_arcsec.toFixed(3)}″)
                      </text>
                    </>
                  )}

                  {/* Lens (center) */}
                  <circle cx="200" cy="200" r="8" fill="#3b82f6" />
                  <circle cx="200" cy="200" r="14" fill="none" stroke="#3b82f6" strokeWidth="1" opacity="0.4" />
                  <text x="200" y="230" textAnchor="middle" fill="#a0a0b0" fontSize="11">Lens</text>

                  {/* Image positions */}
                  {calcResult && calcResult.image_positions_arcsec && (
                    <>
                      {/* Image + (right) */}
                      <circle cx="320" cy="200" r="6" fill="#10b981" />
                      <text x="320" y="185" textAnchor="middle" fill="#10b981" fontSize="10">
                        Image + ({calcResult.image_positions_arcsec.theta_plus.toFixed(3)}″)
                      </text>

                      {/* Image - (left) */}
                      <circle cx="80" cy="200" r="5" fill="#f59e0b" />
                      <text x="80" y="185" textAnchor="middle" fill="#f59e0b" fontSize="10">
                        Image − ({Math.abs(calcResult.image_positions_arcsec.theta_minus).toFixed(3)}″)
                      </text>

                      {/* Source (slightly off-center) */}
                      <circle cx="240" cy="200" r="5" fill="#ef4444" />
                      <text x="240" y="220" textAnchor="middle" fill="#ef4444" fontSize="10">Source</text>

                      {/* Lines from source to images */}
                      <line x1="200" y1="200" x2="320" y2="200" stroke="#10b98140" strokeWidth="1" strokeDasharray="3,3" />
                      <line x1="200" y1="200" x2="80" y2="200" stroke="#f59e0b40" strokeWidth="1" strokeDasharray="3,3" />
                    </>
                  )}

                  {/* Labels when no result */}
                  {!calcResult && (
                    <text x="200" y="350" textAnchor="middle" fill="#606070" fontSize="12">
                      Enter parameters and calculate to see diagram
                    </text>
                  )}
                </svg>
              </div>
            </div>
          </div>

          {/* ── Results Section ─────────────────────────────────── */}
          {calcResult && !calcResult.error && (
            <>
              {/* Einstein Radius - Hero Number */}
              <div style={styles.resultSection}>
                <div style={styles.bigNumber}>
                  {calcResult.einstein_radius_arcsec.toFixed(4)}″
                </div>
                <div style={styles.bigLabel}>Einstein Radius</div>
                <div style={{ textAlign: 'center', color: '#a0a0b0', fontSize: '14px', marginTop: '4px' }}>
                  {calcResult.einstein_radius_kpc.toFixed(3)} kpc physical size at lens plane
                </div>
              </div>

              {/* Distances */}
              <div style={styles.resultSection}>
                <div style={styles.resultTitle}>
                  <MapPin size={18} color="#3b82f6" /> Angular Diameter Distances
                </div>
                <div style={styles.distanceDiagram}>
                  <div style={styles.diagramLine} />
                  <div style={styles.diagramNode}>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Observer</div>
                    <div style={styles.diagramDot('#10b981')} />
                    <div style={{ fontSize: '10px', color: '#a0a0b0' }}>z = 0</div>
                  </div>
                  <div style={styles.diagramNode}>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Lens</div>
                    <div style={styles.diagramDot('#3b82f6')} />
                    <div style={{ fontSize: '10px', color: '#a0a0b0' }}>
                      z = {calcResult.lens_redshift.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '10px', color: '#3b82f6', fontWeight: 600 }}>
                      {calcResult.distances.d_L_mpc.toFixed(1)} Mpc
                    </div>
                  </div>
                  <div style={styles.diagramNode}>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Source</div>
                    <div style={styles.diagramDot('#ef4444')} />
                    <div style={{ fontSize: '10px', color: '#a0a0b0' }}>
                      z = {calcResult.source_redshift.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '10px', color: '#ef4444', fontWeight: 600 }}>
                      {calcResult.distances.d_S_mpc.toFixed(1)} Mpc
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'center', fontSize: '12px', color: '#a0a0b0', marginTop: '8px' }}>
                  d<sub>LS</sub> = {calcResult.distances.d_LS_mpc.toFixed(1)} Mpc
                </div>
              </div>

              {/* Magnification Profile */}
              <div style={styles.resultSection}>
                <div style={styles.resultTitle}>
                  <Zap size={18} color="#6366f1" /> Magnification Profile
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: isMobile ? '4px' : '8px', justifyContent: 'center', paddingTop: '16px' }}>
                  {calcResult.magnification_profile.map((p, i) => {
                    const maxMag = Math.max(...calcResult.magnification_profile.map(m => m.magnification));
                    return (
                      <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                        <div style={{ fontSize: '10px', color: '#a0a0b0', fontWeight: 600 }}>
                          {p.magnification > 100 ? '∞' : p.magnification.toFixed(1)}x
                        </div>
                        <div style={styles.magBar(Math.min(p.magnification, 20), Math.min(maxMag, 20))} />
                        <div style={{ fontSize: '9px', color: '#606070' }}>
                          {p.offset_theta_E}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div style={{ textAlign: 'center', fontSize: '11px', color: '#606070', marginTop: '8px' }}>
                  Offset (multiples of Einstein radius)
                </div>
              </div>

              {/* Physics details grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr',
                gap: '16px',
              }}>
                {/* Image Positions */}
                <div style={styles.resultSection}>
                  <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px', color: '#f0f0f5' }}>
                    Image Positions
                  </div>
                  <div style={{ marginBottom: '8px' }}>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Image + (same side as source)</div>
                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#10b981' }}>
                      {calcResult.image_positions_arcsec.theta_plus.toFixed(4)}″
                    </div>
                  </div>
                  <div style={{ marginBottom: '8px' }}>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Image − (opposite side)</div>
                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#f59e0b' }}>
                      {Math.abs(calcResult.image_positions_arcsec.theta_minus).toFixed(4)}″
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Source offset</div>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#a0a0b0' }}>
                      {calcResult.image_positions_arcsec.source_offset_arcsec.toFixed(4)}″
                    </div>
                  </div>
                </div>

                {/* Time Delay */}
                <div style={styles.resultSection}>
                  <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px', color: '#f0f0f5' }}>
                    Time Delay Between Images
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#6366f1', marginBottom: '4px' }}>
                    {calcResult.time_delay_days < 0.01
                      ? formatScientific(calcResult.time_delay_days)
                      : calcResult.time_delay_days < 1
                        ? `${(calcResult.time_delay_days * 24).toFixed(2)} hrs`
                        : `${calcResult.time_delay_days.toFixed(2)} days`}
                  </div>
                  <div style={{ fontSize: '11px', color: '#606070' }}>
                    Light from image − arrives later than image +
                  </div>
                </div>

                {/* Critical Surface Density */}
                <div style={styles.resultSection}>
                  <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px', color: '#f0f0f5' }}>
                    Critical Surface Density
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: '#4f46e5', wordBreak: 'break-all' }}>
                    {formatScientific(calcResult.critical_surface_density_kg_m2)}
                  </div>
                  <div style={{ fontSize: '11px', color: '#606070', marginTop: '4px' }}>
                    kg/m² — Surface density threshold for strong lensing
                  </div>
                </div>
              </div>

              {/* Lens Configuration Summary */}
              <div style={{
                ...styles.resultSection,
                background: '#12121a',
                border: '1px solid #3b82f640',
              }}>
                <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px', color: '#3b82f6' }}>
                  Configuration Summary
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
                  <div>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Lens Mass</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>{formatNumber(calcResult.lens_mass_solar)} M☉</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Lens Redshift</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>z = {calcResult.lens_redshift.toFixed(3)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Source Redshift</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>z = {calcResult.source_redshift.toFixed(3)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#606070' }}>Lens Mass (kg)</div>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>{formatScientific(calcResult.lens_mass_kg)}</div>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
