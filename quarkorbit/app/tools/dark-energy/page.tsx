'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Expand, Loader2, AlertTriangle, RefreshCw, ChevronDown, ChevronUp, Sparkles, ArrowUpDown } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────────

interface Supernova {
  name: string;
  redshift: number;
  distance_modulus: number;
  luminosity_distance_mpc: number | null;
  peak_magnitude: number | null;
  host_galaxy: string | null;
  discovery_date: string | null;
}

interface DataPoint {
  z: number;
  distance_modulus: number;
  name: string;
}

interface CurvePoint {
  z: number;
  mu: number;
}

interface DarkEnergyEvidence {
  avg_residual_mag: number;
  significance: string;
  n_high_z: number;
  description: string;
}

interface CosmologicalParams {
  h0_measured: number;
  h0_uncertainty: number;
  h0_unit: string;
  h0_planck: number;
  h0_shoes: number;
  omega_matter: number;
  omega_lambda: number;
  dark_energy_evidence: DarkEnergyEvidence;
}

interface GalaxyRedshift {
  z: number;
  magnitude_r: number | null;
  ra: number | null;
  dec: number | null;
}

interface DarkEnergyResponse {
  supernovae: Supernova[];
  hubble_diagram: {
    data_points: DataPoint[];
    model_curves: {
      empty_universe: CurvePoint[];
      matter_only: CurvePoint[];
      standard_model: CurvePoint[];
    };
  };
  cosmological_parameters: CosmologicalParams;
  galaxy_redshifts: GalaxyRedshift[];
  ai_analysis: string | null;
  stats: {
    total_sne: number;
    total_data_points: number;
    redshift_range: string;
    h0_measured: string;
    dark_energy_significance: string;
  };
  last_updated: string;
  error?: string;
}

type SortField = 'redshift' | 'distance_modulus' | 'name';
type SortDir = 'asc' | 'desc';

// ── Hubble Diagram SVG Component ─────────────────────────────────────────

function HubbleDiagram({
  dataPoints,
  modelCurves,
  isMobile,
}: {
  dataPoints: DataPoint[];
  modelCurves: { empty_universe: CurvePoint[]; matter_only: CurvePoint[]; standard_model: CurvePoint[] };
  isMobile: boolean;
}) {
  const [hoveredPoint, setHoveredPoint] = useState<DataPoint | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  // Chart dimensions
  const width = isMobile ? 360 : 800;
  const height = isMobile ? 280 : 450;
  const margin = { top: 30, right: isMobile ? 20 : 60, bottom: 50, left: isMobile ? 45 : 60 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  // Axis ranges
  const zMin = 0;
  const zMax = 2.0;
  const muMin = 32;
  const muMax = 46;

  // Scale functions
  const scaleX = (z: number) => margin.left + ((z - zMin) / (zMax - zMin)) * plotW;
  const scaleY = (mu: number) => margin.top + plotH - ((mu - muMin) / (muMax - muMin)) * plotH;

  // Generate grid lines
  const xTicks = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0];
  const yTicks = [32, 34, 36, 38, 40, 42, 44, 46];

  // Build SVG path from curve points
  const buildPath = (points: CurvePoint[]): string => {
    if (points.length === 0) return '';
    const filtered = points.filter((p) => p.z >= zMin && p.z <= zMax && p.mu >= muMin && p.mu <= muMax);
    if (filtered.length === 0) return '';
    return filtered.map((p, i) => `${i === 0 ? 'M' : 'L'}${scaleX(p.z).toFixed(1)},${scaleY(p.mu).toFixed(1)}`).join(' ');
  };

  // Filter visible data points
  const visiblePoints = dataPoints.filter(
    (p) => p.z > zMin && p.z <= zMax && p.distance_modulus >= muMin && p.distance_modulus <= muMax
  );

  return (
    <div
      style={{
        position: 'relative',
        background: '#0d0d14',
        borderRadius: 12,
        border: '1px solid #2a2a3a',
        padding: isMobile ? '8px 4px' : '16px',
        overflow: 'hidden',
      }}
    >
      {/* Title */}
      <div style={{ textAlign: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: isMobile ? 14 : 18, fontWeight: 700, color: '#f0f0f5' }}>
          The Hubble Diagram
        </span>
        <span style={{ display: 'block', fontSize: 11, color: '#606070', marginTop: 2 }}>
          Type Ia Supernovae — Proof of Accelerating Expansion
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ display: 'block' }}
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Background gradient */}
        <defs>
          <linearGradient id="plotBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0a0a14" />
            <stop offset="100%" stopColor="#0d0d1a" />
          </linearGradient>
          <radialGradient id="pointGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          {/* Dark energy region highlight */}
          <linearGradient id="deBand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Plot background */}
        <rect x={margin.left} y={margin.top} width={plotW} height={plotH} fill="url(#plotBg)" />

        {/* Dark energy evidence region (z > 0.3) */}
        <rect
          x={scaleX(0.3)}
          y={margin.top}
          width={scaleX(zMax) - scaleX(0.3)}
          height={plotH}
          fill="url(#deBand)"
        />
        {!isMobile && (
          <text
            x={scaleX(1.15)}
            y={margin.top + 18}
            fill="#7c3aed"
            fontSize="10"
            textAnchor="middle"
            opacity="0.6"
          >
            Dark Energy Dominates
          </text>
        )}

        {/* Grid lines */}
        {xTicks.map((z) => (
          <line
            key={`gx-${z}`}
            x1={scaleX(z)}
            y1={margin.top}
            x2={scaleX(z)}
            y2={margin.top + plotH}
            stroke="#1a1a2a"
            strokeWidth="0.5"
          />
        ))}
        {yTicks.map((mu) => (
          <line
            key={`gy-${mu}`}
            x1={margin.left}
            y1={scaleY(mu)}
            x2={margin.left + plotW}
            y2={scaleY(mu)}
            stroke="#1a1a2a"
            strokeWidth="0.5"
          />
        ))}

        {/* Axes */}
        <line x1={margin.left} y1={margin.top + plotH} x2={margin.left + plotW} y2={margin.top + plotH} stroke="#2a2a3a" strokeWidth="1" />
        <line x1={margin.left} y1={margin.top} x2={margin.left} y2={margin.top + plotH} stroke="#2a2a3a" strokeWidth="1" />

        {/* X axis labels */}
        {xTicks.filter((_, i) => isMobile ? i % 2 === 0 : true).map((z) => (
          <text key={`xl-${z}`} x={scaleX(z)} y={margin.top + plotH + 18} fill="#606070" fontSize={isMobile ? 9 : 11} textAnchor="middle">
            {z.toFixed(1)}
          </text>
        ))}
        <text x={margin.left + plotW / 2} y={height - 6} fill="#a0a0b0" fontSize={isMobile ? 11 : 13} textAnchor="middle" fontWeight="500">
          Redshift z
        </text>

        {/* Y axis labels */}
        {yTicks.filter((_, i) => isMobile ? i % 2 === 0 : true).map((mu) => (
          <text key={`yl-${mu}`} x={margin.left - 8} y={scaleY(mu) + 4} fill="#606070" fontSize={isMobile ? 9 : 11} textAnchor="end">
            {mu}
          </text>
        ))}
        <text
          x={12}
          y={margin.top + plotH / 2}
          fill="#a0a0b0"
          fontSize={isMobile ? 11 : 13}
          textAnchor="middle"
          fontWeight="500"
          transform={`rotate(-90 12 ${margin.top + plotH / 2})`}
        >
          Distance Modulus {'\u03BC'}
        </text>

        {/* Model Curves */}
        {/* Empty universe — dashed gray */}
        {modelCurves.empty_universe.length > 0 && (
          <path
            d={buildPath(modelCurves.empty_universe)}
            fill="none"
            stroke="#4b5563"
            strokeWidth={isMobile ? 1.5 : 2}
            strokeDasharray="6,4"
            opacity="0.7"
          />
        )}

        {/* Matter-only — solid cyan */}
        {modelCurves.matter_only.length > 0 && (
          <path
            d={buildPath(modelCurves.matter_only)}
            fill="none"
            stroke="#00d4ff"
            strokeWidth={isMobile ? 1.5 : 2.5}
            opacity="0.9"
          />
        )}

        {/* Standard model (with dark energy) — solid green */}
        {modelCurves.standard_model.length > 0 && (
          <path
            d={buildPath(modelCurves.standard_model)}
            fill="none"
            stroke="#10b981"
            strokeWidth={isMobile ? 2 : 3}
            opacity="1"
          />
        )}

        {/* Data Points (Type Ia Supernovae) */}
        {visiblePoints.map((p, i) => {
          const cx = scaleX(p.z);
          const cy = scaleY(p.distance_modulus);
          const isHovered = hoveredPoint?.name === p.name;
          return (
            <g key={i}>
              {/* Glow */}
              <circle cx={cx} cy={cy} r={isHovered ? 12 : 8} fill="url(#pointGlow)" opacity={isHovered ? 0.6 : 0.3} />
              {/* Point */}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5 : isMobile ? 2.5 : 3.5}
                fill="#f59e0b"
                stroke={isHovered ? '#fff' : '#f59e0b'}
                strokeWidth={isHovered ? 1.5 : 0.5}
                opacity={0.9}
                style={{ cursor: 'pointer', transition: 'r 0.15s' }}
                onMouseEnter={(e) => {
                  setHoveredPoint(p);
                  const svg = e.currentTarget.ownerSVGElement;
                  if (svg) {
                    const rect = svg.getBoundingClientRect();
                    const svgWidth = width;
                    const svgHeight = height;
                    const scaleFactorX = rect.width / svgWidth;
                    const scaleFactorY = rect.height / svgHeight;
                    setTooltipPos({
                      x: cx * scaleFactorX + rect.left - (rect.left),
                      y: cy * scaleFactorY,
                    });
                  }
                }}
                onMouseLeave={() => setHoveredPoint(null)}
              />
            </g>
          );
        })}

        {/* Legend */}
        {!isMobile && (
          <g transform={`translate(${margin.left + plotW - 180}, ${margin.top + 12})`}>
            <rect x="0" y="0" width="175" height="82" rx="6" fill="#0a0a14" stroke="#2a2a3a" strokeWidth="0.5" opacity="0.9" />
            {/* Standard model */}
            <line x1="10" y1="18" x2="35" y2="18" stroke="#10b981" strokeWidth="2.5" />
            <text x="42" y="22" fill="#10b981" fontSize="11" fontWeight="500">{'\u039B'}CDM ({'\u03A9'}{'\u039B'}=0.7)</text>
            {/* Matter only */}
            <line x1="10" y1="38" x2="35" y2="38" stroke="#00d4ff" strokeWidth="2" />
            <text x="42" y="42" fill="#00d4ff" fontSize="11" fontWeight="500">Matter Only</text>
            {/* Empty */}
            <line x1="10" y1="58" x2="35" y2="58" stroke="#4b5563" strokeWidth="1.5" strokeDasharray="6,4" />
            <text x="42" y="62" fill="#6b7280" fontSize="11">Empty Universe</text>
            {/* Data */}
            <circle cx="22" cy="75" r="3.5" fill="#f59e0b" />
            <text x="42" y="78" fill="#f59e0b" fontSize="11">Type Ia SNe</text>
          </g>
        )}

        {/* Mobile legend */}
        {isMobile && (
          <g transform={`translate(${margin.left + 4}, ${margin.top + 4})`}>
            <rect x="0" y="0" width="130" height="58" rx="4" fill="#0a0a14" stroke="#2a2a3a" strokeWidth="0.5" opacity="0.9" />
            <line x1="6" y1="12" x2="22" y2="12" stroke="#10b981" strokeWidth="2" />
            <text x="26" y="15" fill="#10b981" fontSize="8">{'\u039B'}CDM</text>
            <line x1="6" y1="26" x2="22" y2="26" stroke="#00d4ff" strokeWidth="1.5" />
            <text x="26" y="29" fill="#00d4ff" fontSize="8">Matter Only</text>
            <line x1="6" y1="40" x2="22" y2="40" stroke="#4b5563" strokeWidth="1" strokeDasharray="4,3" />
            <text x="26" y="43" fill="#6b7280" fontSize="8">Empty</text>
            <circle cx="14" cy="52" r="2.5" fill="#f59e0b" />
            <text x="26" y="55" fill="#f59e0b" fontSize="8">Type Ia SNe</text>
          </g>
        )}
      </svg>

      {/* Tooltip */}
      {hoveredPoint && (
        <div
          style={{
            position: 'absolute',
            left: Math.min(tooltipPos.x + 16, (isMobile ? 200 : 600)),
            top: tooltipPos.y - 10,
            background: '#1a1a2a',
            border: '1px solid #f59e0b44',
            borderRadius: 8,
            padding: '8px 12px',
            fontSize: 12,
            color: '#f0f0f5',
            pointerEvents: 'none',
            zIndex: 10,
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
          }}
        >
          <div style={{ fontWeight: 600, color: '#f59e0b', marginBottom: 4 }}>{hoveredPoint.name}</div>
          <div>z = {hoveredPoint.z.toFixed(4)}</div>
          <div>{'\u03BC'} = {hoveredPoint.distance_modulus.toFixed(2)} mag</div>
        </div>
      )}
    </div>
  );
}

// ── H0 Comparison Bar ────────────────────────────────────────────────────

function H0ComparisonBar({
  measured,
  uncertainty,
  planck,
  shoes,
  isMobile,
}: {
  measured: number;
  uncertainty: number;
  planck: number;
  shoes: number;
  isMobile: boolean;
}) {
  const barMin = 60;
  const barMax = 80;
  const range = barMax - barMin;
  const toPercent = (v: number) => Math.max(0, Math.min(100, ((v - barMin) / range) * 100));

  return (
    <div style={{ padding: isMobile ? '12px' : '16px 20px' }}>
      <div style={{ fontSize: 12, color: '#606070', marginBottom: 10 }}>H{'\u2080'} Comparison (km/s/Mpc)</div>
      <div style={{ position: 'relative', height: 60, marginBottom: 8 }}>
        {/* Background bar */}
        <div
          style={{
            position: 'absolute',
            top: 24,
            left: 0,
            right: 0,
            height: 12,
            background: '#1a1a2a',
            borderRadius: 6,
          }}
        />
        {/* Measured range */}
        <div
          style={{
            position: 'absolute',
            top: 22,
            left: `${toPercent(measured - uncertainty)}%`,
            width: `${toPercent(measured + uncertainty) - toPercent(measured - uncertainty)}%`,
            height: 16,
            background: '#7c3aed33',
            border: '1px solid #7c3aed',
            borderRadius: 4,
          }}
        />
        {/* Measured center */}
        <div
          style={{
            position: 'absolute',
            top: 20,
            left: `${toPercent(measured)}%`,
            width: 3,
            height: 20,
            background: '#7c3aed',
            borderRadius: 2,
            transform: 'translateX(-1px)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 2,
            left: `${toPercent(measured)}%`,
            transform: 'translateX(-50%)',
            fontSize: 10,
            fontWeight: 600,
            color: '#a78bfa',
            whiteSpace: 'nowrap',
          }}
        >
          Measured: {measured.toFixed(1)}
        </div>
        {/* Planck marker */}
        <div
          style={{
            position: 'absolute',
            top: 20,
            left: `${toPercent(planck)}%`,
            width: 2,
            height: 20,
            background: '#06b6d4',
            transform: 'translateX(-1px)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 44,
            left: `${toPercent(planck)}%`,
            transform: 'translateX(-50%)',
            fontSize: 9,
            color: '#06b6d4',
            whiteSpace: 'nowrap',
          }}
        >
          Planck {planck}
        </div>
        {/* SH0ES marker */}
        <div
          style={{
            position: 'absolute',
            top: 20,
            left: `${toPercent(shoes)}%`,
            width: 2,
            height: 20,
            background: '#f59e0b',
            transform: 'translateX(-1px)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 44,
            left: `${toPercent(shoes)}%`,
            transform: 'translateX(-50%)',
            fontSize: 9,
            color: '#f59e0b',
            whiteSpace: 'nowrap',
          }}
        >
          SH0ES {shoes}
        </div>
      </div>
      {/* Scale */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#606070' }}>
        <span>{barMin}</span>
        <span>{barMax}</span>
      </div>
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────

export default function DarkEnergySurveyPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<DarkEnergyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>('redshift');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [showAllSNe, setShowAllSNe] = useState(false);
  const [expandedSN, setExpandedSN] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/dark-energy');
      if (!res.ok) throw new Error(`Failed to fetch: ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setData(json);
    } catch (e: any) {
      setError(e.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const sortedSNe = useMemo(() => {
    if (!data) return [];
    const sorted = [...data.supernovae];
    sorted.sort((a, b) => {
      let va: any, vb: any;
      if (sortField === 'redshift') {
        va = a.redshift;
        vb = b.redshift;
      } else if (sortField === 'distance_modulus') {
        va = a.distance_modulus;
        vb = b.distance_modulus;
      } else {
        va = a.name;
        vb = b.name;
      }
      if (typeof va === 'string') {
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return sorted;
  }, [data, sortField, sortDir]);

  const displaySNe = showAllSNe ? sortedSNe : sortedSNe.slice(0, 30);

  // ── Styles ─────────────────────────────────────────────────────────────

  const styles = {
    page: {
      minHeight: '100vh',
      paddingTop: '100px',
      backgroundColor: '#0a0a0f',
      color: '#f0f0f5',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    } as React.CSSProperties,
    container: {
      maxWidth: 1200,
      margin: '0 auto',
      padding: isMobile ? '16px 12px' : '32px 24px',
    } as React.CSSProperties,
    header: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      marginBottom: 8,
      flexWrap: 'wrap' as const,
    } as React.CSSProperties,
    title: {
      fontSize: isMobile ? 24 : 36,
      fontWeight: 800,
      background: 'linear-gradient(135deg, #7c3aed, #10b981, #00d4ff)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      margin: 0,
    } as React.CSSProperties,
    subtitle: {
      color: '#a0a0b0',
      fontSize: isMobile ? 13 : 15,
      marginBottom: 24,
      lineHeight: 1.5,
    } as React.CSSProperties,
    statsGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
      gap: isMobile ? 8 : 12,
      marginBottom: 24,
    } as React.CSSProperties,
    statCard: {
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: 12,
      padding: isMobile ? '12px 10px' : '16px 20px',
    } as React.CSSProperties,
    statLabel: {
      fontSize: 11,
      color: '#606070',
      textTransform: 'uppercase' as const,
      letterSpacing: '0.5px',
      marginBottom: 6,
    } as React.CSSProperties,
    statValue: {
      fontSize: isMobile ? 20 : 26,
      fontWeight: 700,
      color: '#f0f0f5',
    } as React.CSSProperties,
    aiCard: {
      background: 'linear-gradient(135deg, #15151f, #1a1025)',
      border: '1px solid #7c3aed44',
      borderRadius: 12,
      padding: isMobile ? 16 : 24,
      marginBottom: 24,
    } as React.CSSProperties,
    sectionTitle: {
      fontSize: isMobile ? 16 : 20,
      fontWeight: 600,
      color: '#f0f0f5',
      marginBottom: 16,
      display: 'flex',
      alignItems: 'center',
      gap: 8,
    } as React.CSSProperties,
    paramsGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
      gap: 16,
      marginBottom: 24,
    } as React.CSSProperties,
    paramCard: {
      background: '#15151f',
      border: '1px solid #2a2a3a',
      borderRadius: 12,
      overflow: 'hidden',
    } as React.CSSProperties,
    paramHeader: {
      padding: '12px 16px',
      borderBottom: '1px solid #2a2a3a',
      fontSize: 13,
      fontWeight: 600,
      color: '#a0a0b0',
    } as React.CSSProperties,
    paramRow: {
      display: 'flex',
      justifyContent: 'space-between',
      padding: '10px 16px',
      borderBottom: '1px solid #1a1a25',
      fontSize: 13,
    } as React.CSSProperties,
    tableContainer: {
      background: '#12121a',
      border: '1px solid #2a2a3a',
      borderRadius: 12,
      overflow: 'hidden',
      marginBottom: 24,
    } as React.CSSProperties,
    tableHeader: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '2fr 1fr 1fr' : '2fr 1fr 1.2fr 1.5fr 1.5fr',
      padding: '12px 16px',
      background: '#15151f',
      borderBottom: '1px solid #2a2a3a',
      fontSize: 12,
      fontWeight: 600,
      color: '#a0a0b0',
    } as React.CSSProperties,
    tableRow: (i: number) => ({
      display: 'grid',
      gridTemplateColumns: isMobile ? '2fr 1fr 1fr' : '2fr 1fr 1.2fr 1.5fr 1.5fr',
      padding: '10px 16px',
      borderBottom: '1px solid #1a1a25',
      fontSize: 13,
      color: '#f0f0f5',
      cursor: 'pointer',
      background: i % 2 === 0 ? 'transparent' : '#15151f08',
      transition: 'background 0.15s',
    }),
    sortBtn: (active: boolean) => ({
      background: 'transparent',
      border: 'none',
      color: active ? '#00d4ff' : '#a0a0b0',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      fontSize: 12,
      fontWeight: active ? 600 : 500,
      padding: 0,
    }),
    loadingContainer: {
      display: 'flex',
      flexDirection: 'column' as const,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      gap: 16,
    } as React.CSSProperties,
    errorContainer: {
      display: 'flex',
      flexDirection: 'column' as const,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '40vh',
      gap: 12,
      textAlign: 'center' as const,
    } as React.CSSProperties,
    refreshBtn: {
      background: 'transparent',
      border: '1px solid #2a2a3a',
      borderRadius: 8,
      color: '#a0a0b0',
      padding: '6px 12px',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      fontSize: 12,
      marginLeft: 'auto',
    } as React.CSSProperties,
    evidenceCard: {
      background: '#15151f',
      border: '1px solid #7c3aed33',
      borderRadius: 12,
      padding: isMobile ? 14 : 20,
      marginBottom: 24,
    } as React.CSSProperties,
  };

  // ── Loading ────────────────────────────────────────────────────────────

  if (loading && !data) {
    return (
      <div style={styles.page}>
        <div style={styles.loadingContainer}>
          <Loader2 size={36} color="#7c3aed" style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ color: '#a0a0b0', fontSize: 15 }}>Measuring the expansion of the universe...</p>
          <p style={{ color: '#606070', fontSize: 12 }}>Fetching Type Ia supernovae and galaxy redshifts</p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────

  if (error && !data) {
    return (
      <div style={styles.page}>
        <div style={styles.errorContainer}>
          <AlertTriangle size={36} color="#ef4444" />
          <p style={{ color: '#ef4444', fontSize: 16, fontWeight: 600 }}>Dark Energy Survey Offline</p>
          <p style={{ color: '#a0a0b0', fontSize: 14, maxWidth: 400 }}>{error}</p>
          <button onClick={fetchData} style={{ ...styles.refreshBtn, marginLeft: 0, marginTop: 8 }}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { cosmological_parameters: cosmo, hubble_diagram, stats, ai_analysis } = data;
  const evidence = cosmo?.dark_energy_evidence;

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <Expand size={isMobile ? 24 : 30} color="#7c3aed" />
          <h1 style={styles.title}>Dark Energy Survey</h1>
          <button onClick={fetchData} style={styles.refreshBtn} disabled={loading}>
            <RefreshCw size={14} style={loading ? { animation: 'spin 1s linear infinite' } : {}} />
            {loading ? 'Updating...' : 'Refresh'}
          </button>
        </div>
        <p style={styles.subtitle}>
          Type Ia supernova Hubble diagram and cosmic expansion measurement
        </p>

        {/* Stats */}
        <div style={styles.statsGrid}>
          <div style={styles.statCard}>
            <div style={styles.statLabel}>Type Ia Supernovae</div>
            <div style={styles.statValue}>{stats?.total_sne ?? 0}</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statLabel}>Measured H{'\u2080'}</div>
            <div style={{ ...styles.statValue, color: '#a78bfa' }}>
              {cosmo?.h0_measured?.toFixed(1) ?? '?'}
              <span style={{ fontSize: 12, color: '#606070', fontWeight: 400 }}>
                {' '}{'\u00B1'} {cosmo?.h0_uncertainty?.toFixed(1) ?? '?'}
              </span>
            </div>
            <div style={{ fontSize: 10, color: '#606070' }}>km/s/Mpc</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statLabel}>Dark Energy</div>
            <div style={{ ...styles.statValue, color: '#10b981' }}>
              {stats?.dark_energy_significance ?? 'N/A'}
            </div>
            <div style={{ fontSize: 10, color: '#606070' }}>detection significance</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statLabel}>Redshift Range</div>
            <div style={{ ...styles.statValue, fontSize: isMobile ? 16 : 20 }}>
              {stats?.redshift_range ?? 'N/A'}
            </div>
          </div>
        </div>

        {/* AI Analysis */}
        {ai_analysis && (
          <div style={styles.aiCard}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Sparkles size={18} color="#a78bfa" />
              <span style={{ fontSize: 14, fontWeight: 600, color: '#a78bfa' }}>AI Cosmological Analysis</span>
            </div>
            <p style={{ fontSize: 14, color: '#d0d0e0', lineHeight: 1.7, margin: 0 }}>{ai_analysis}</p>
          </div>
        )}

        {/* THE HUBBLE DIAGRAM */}
        <div style={{ marginBottom: 32 }}>
          <HubbleDiagram
            dataPoints={hubble_diagram?.data_points ?? []}
            modelCurves={
              hubble_diagram?.model_curves ?? {
                empty_universe: [],
                matter_only: [],
                standard_model: [],
              }
            }
            isMobile={isMobile}
          />
          <div style={{ textAlign: 'center', marginTop: 10, fontSize: 12, color: '#606070', lineHeight: 1.6 }}>
            Data points follow the green {'\u039B'}CDM curve (with dark energy), not the cyan matter-only curve.
            <br />
            At high redshift (z {'>'} 0.3), supernovae are <span style={{ color: '#f59e0b' }}>dimmer than expected</span> without dark energy — the universe is accelerating.
          </div>
        </div>

        {/* Dark Energy Evidence */}
        {evidence && (
          <div style={styles.evidenceCard}>
            <h3 style={{ ...styles.sectionTitle, marginBottom: 12, color: '#a78bfa' }}>
              Evidence for Accelerating Expansion
            </h3>
            <p style={{ fontSize: 14, color: '#d0d0e0', lineHeight: 1.7, marginBottom: 16 }}>
              {evidence.description}
            </p>
            <div style={{ display: 'flex', gap: isMobile ? 12 : 24, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 11, color: '#606070' }}>Avg. Residual from Matter-Only</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#f59e0b' }}>
                  {evidence.avg_residual_mag > 0 ? '+' : ''}{evidence.avg_residual_mag?.toFixed(3)} mag
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#606070' }}>Detection Significance</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#10b981' }}>
                  {evidence.significance}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#606070' }}>High-z SNe Used</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#00d4ff' }}>
                  {evidence.n_high_z}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Cosmological Parameters */}
        <h2 style={styles.sectionTitle}>Cosmological Parameters</h2>
        <div style={styles.paramsGrid}>
          {/* H0 Measurement */}
          <div style={styles.paramCard}>
            <div style={styles.paramHeader}>Hubble Constant H{'\u2080'}</div>
            <div style={{ padding: '16px' }}>
              <div style={{ fontSize: isMobile ? 24 : 32, fontWeight: 800, color: '#a78bfa', textAlign: 'center', marginBottom: 4 }}>
                {cosmo?.h0_measured?.toFixed(1) ?? '?'} {'\u00B1'} {cosmo?.h0_uncertainty?.toFixed(1) ?? '?'}
              </div>
              <div style={{ fontSize: 12, color: '#606070', textAlign: 'center', marginBottom: 12 }}>
                km/s/Mpc
              </div>
            </div>
            {cosmo && (
              <H0ComparisonBar
                measured={cosmo.h0_measured}
                uncertainty={cosmo.h0_uncertainty}
                planck={cosmo.h0_planck}
                shoes={cosmo.h0_shoes}
                isMobile={isMobile}
              />
            )}
          </div>

          {/* Density Parameters */}
          <div style={styles.paramCard}>
            <div style={styles.paramHeader}>Density Parameters</div>
            <div style={styles.paramRow}>
              <span style={{ color: '#606070' }}>{'\u03A9'}m (Matter)</span>
              <span style={{ fontWeight: 600 }}>{cosmo?.omega_matter ?? '?'}</span>
            </div>
            <div style={styles.paramRow}>
              <span style={{ color: '#606070' }}>{'\u03A9'}{'\u039B'} (Dark Energy)</span>
              <span style={{ fontWeight: 600, color: '#7c3aed' }}>{cosmo?.omega_lambda ?? '?'}</span>
            </div>
            <div style={styles.paramRow}>
              <span style={{ color: '#606070' }}>{'\u03A9'}total</span>
              <span style={{ fontWeight: 600 }}>
                {cosmo?.omega_matter != null && cosmo?.omega_lambda != null ? (cosmo.omega_matter + cosmo.omega_lambda).toFixed(1) : '?'}
              </span>
            </div>
            <div style={{ padding: '12px 16px' }}>
              {/* Visual pie-like representation */}
              <div style={{ display: 'flex', height: 24, borderRadius: 6, overflow: 'hidden', marginBottom: 8 }}>
                <div
                  style={{
                    width: `${(cosmo?.omega_lambda ?? 0.7) * 100}%`,
                    background: 'linear-gradient(90deg, #7c3aed, #a78bfa)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10,
                    fontWeight: 600,
                    color: '#fff',
                  }}
                >
                  Dark Energy {((cosmo?.omega_lambda ?? 0.7) * 100).toFixed(0)}%
                </div>
                <div
                  style={{
                    width: `${(cosmo?.omega_matter ?? 0.3) * 100}%`,
                    background: 'linear-gradient(90deg, #06b6d4, #22d3ee)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10,
                    fontWeight: 600,
                    color: '#000',
                  }}
                >
                  Matter {((cosmo?.omega_matter ?? 0.3) * 100).toFixed(0)}%
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#606070', textAlign: 'center' }}>
                The universe is ~70% dark energy, ~30% matter
              </div>
            </div>
          </div>
        </div>

        {/* Supernova Data Table */}
        <h2 style={styles.sectionTitle}>
          Type Ia Supernova Catalog
          <span style={{ fontSize: 13, color: '#606070', fontWeight: 400 }}>
            ({sortedSNe.length} standard candles)
          </span>
        </h2>

        <div style={styles.tableContainer}>
          {/* Header */}
          <div style={styles.tableHeader}>
            <button
              style={styles.sortBtn(sortField === 'name')}
              onClick={() => {
                if (sortField === 'name') setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
                else { setSortField('name'); setSortDir('asc'); }
              }}
            >
              Name <ArrowUpDown size={10} />
            </button>
            <button
              style={styles.sortBtn(sortField === 'redshift')}
              onClick={() => {
                if (sortField === 'redshift') setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
                else { setSortField('redshift'); setSortDir('asc'); }
              }}
            >
              z <ArrowUpDown size={10} />
            </button>
            <button
              style={styles.sortBtn(sortField === 'distance_modulus')}
              onClick={() => {
                if (sortField === 'distance_modulus') setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
                else { setSortField('distance_modulus'); setSortDir('asc'); }
              }}
            >
              {'\u03BC'} (mag) <ArrowUpDown size={10} />
            </button>
            {!isMobile && <span>Host Galaxy</span>}
            {!isMobile && <span>Discovery</span>}
          </div>

          {/* Rows */}
          {displaySNe.map((sn, i) => (
            <div
              key={sn.name}
              style={styles.tableRow(i)}
              onClick={() => setExpandedSN(expandedSN === sn.name ? null : sn.name)}
            >
              <span style={{ fontWeight: 500, color: '#f0f0f5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {sn.name}
              </span>
              <span style={{ color: '#00d4ff' }}>{sn.redshift.toFixed(4)}</span>
              <span style={{ color: '#f59e0b' }}>{sn.distance_modulus.toFixed(2)}</span>
              {!isMobile && (
                <span style={{ color: '#a0a0b0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {sn.host_galaxy || '—'}
                </span>
              )}
              {!isMobile && (
                <span style={{ color: '#606070' }}>{sn.discovery_date || '—'}</span>
              )}
            </div>
          ))}

          {/* Show more */}
          {sortedSNe.length > 30 && (
            <button
              onClick={() => setShowAllSNe(!showAllSNe)}
              style={{
                width: '100%',
                padding: '12px',
                background: '#15151f',
                border: 'none',
                color: '#00d4ff',
                fontSize: 13,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              {showAllSNe ? (
                <>
                  <ChevronUp size={14} /> Show Less
                </>
              ) : (
                <>
                  <ChevronDown size={14} /> Show All {sortedSNe.length} Supernovae
                </>
              )}
            </button>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            marginTop: 32,
            padding: '16px 20px',
            background: '#12121a',
            borderRadius: 10,
            border: '1px solid #2a2a3a',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
            fontSize: 13,
          }}
        >
          <div>
            <span style={{ color: '#606070' }}>Data: </span>
            <span style={{ color: '#a0a0b0' }}>Open Supernova Catalog, SDSS DR18</span>
          </div>
          <div>
            <span style={{ color: '#606070' }}>Standard Candle M = </span>
            <span style={{ color: '#f59e0b' }}>-19.3 mag</span>
          </div>
          <div>
            <span style={{ color: '#606070' }}>Cosmology: </span>
            <span style={{ color: '#10b981' }}>{'\u039B'}CDM ({'\u03A9'}m=0.3, {'\u03A9'}{'\u039B'}=0.7)</span>
          </div>
        </div>

        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    </div>
  );
}
