'use client';

import React, { useState, useMemo } from 'react';

interface DebrisObject {
  id: string;
  name: string;
  diameter_m: number;
  velocity_km_s: number;
  distance_au: number;
  miss_distance_km: number;
  impact_probability: number;
  risk_score: number;
  close_approach_date: string;
  orbit_class: string;
  h_mag: number;
  trajectory: [number, number, number][];
}

interface Props {
  debris: DebrisObject[];
  selectedId: string | null;
  onSelect: (d: DebrisObject) => void;
}

const PAD = { top: 40, right: 30, bottom: 50, left: 60 };

function formatDistance(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toFixed(0);
}

const ORBIT_COLORS: Record<string, string> = {
  Apollo: '#f97316',
  Aten: '#a78bfa',
  Amor: '#38bdf8',
  Atira: '#f472b6',
  Other: '#6b7280',
};

function orbitColor(cls: string): string {
  return ORBIT_COLORS[cls] || ORBIT_COLORS.Other;
}

export default function RiskAnalysis({ debris, selectedId, onSelect }: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const scatterData = useMemo(() => {
    if (!debris.length) return null;

    const logDists = debris.map((d) => Math.log10(Math.max(1, d.miss_distance_km)));
    const vels = debris.map((d) => d.velocity_km_s);

    const minLog = Math.floor(Math.min(...logDists) * 10) / 10 - 0.1;
    const maxLog = Math.ceil(Math.max(...logDists) * 10) / 10 + 0.1;
    const minVel = Math.max(0, Math.min(...vels) - 2);
    const maxVel = Math.max(...vels) + 2;

    const logTicks: number[] = [];
    for (let t = Math.ceil(minLog * 2) / 2; t <= maxLog; t += 0.5) {
      logTicks.push(t);
    }

    const velStep = Math.max(1, Math.round((maxVel - minVel) / 5));
    const velTicks: number[] = [];
    for (let t = Math.ceil(minVel / velStep) * velStep; t <= maxVel; t += velStep) {
      velTicks.push(t);
    }

    return { minLog, maxLog, minVel, maxVel, logTicks, velTicks };
  }, [debris]);

  const riskBuckets = useMemo(() => {
    const high = debris.filter((d) => d.risk_score > 50);
    const med = debris.filter((d) => d.risk_score > 30 && d.risk_score <= 50);
    const low = debris.filter((d) => d.risk_score <= 30);
    return { high, med, low };
  }, [debris]);

  const orbitCounts = useMemo(() => {
    const map: Record<string, number> = {};
    debris.forEach((d) => {
      const cls = d.orbit_class || 'Other';
      map[cls] = (map[cls] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [debris]);

  const hoveredItem = useMemo(
    () => debris.find((d) => d.id === hoveredId) || null,
    [debris, hoveredId],
  );

  if (!debris.length || !scatterData) {
    return (
      <div style={{ width: '100%', height: '100%', overflow: 'auto', padding: '16px' }}>
        <p style={{ color: 'var(--text-muted)' }}>No debris data available.</p>
      </div>
    );
  }

  const { minLog, maxLog, minVel, maxVel, logTicks, velTicks } = scatterData;
  const { high, med, low } = riskBuckets;
  const maxBucket = Math.max(high.length, med.length, low.length, 1);

  function xScale(logVal: number, w: number): number {
    return PAD.left + ((logVal - minLog) / (maxLog - minLog)) * (w - PAD.left - PAD.right);
  }

  function yScale(vel: number, h: number): number {
    return PAD.top + ((maxVel - vel) / (maxVel - minVel)) * (h - PAD.top - PAD.bottom);
  }

  return (
    <div style={{ width: '100%', height: '100%', overflow: 'auto', padding: '16px' }}>
      {/* Section 1: Scatter Plot */}
      <div style={{ position: 'relative', width: '100%', height: '65%', minHeight: 300 }}>
        <svg width="100%" height="100%" viewBox="0 0 700 400" preserveAspectRatio="xMidYMid meet">
          {/* Background */}
          <rect x="0" y="0" width="700" height="400" fill="var(--bg-primary)" rx="8" />

          {/* Title */}
          <text x="16" y="22" fill="var(--text-primary)" fontSize="14" fontWeight="700">
            Risk Matrix
          </text>
          <text x="16" y="36" fill="var(--text-muted)" fontSize="10">
            Miss Distance vs Velocity
          </text>

          {/* Grid lines */}
          {logTicks.map((t) => {
            const x = xScale(t, 700);
            return (
              <line
                key={`gx-${t}`}
                x1={x}
                y1={PAD.top}
                x2={x}
                y2={400 - PAD.bottom}
                stroke="rgba(255,255,255,0.05)"
                strokeDasharray="4 4"
              />
            );
          })}
          {velTicks.map((t) => {
            const y = yScale(t, 400);
            return (
              <line
                key={`gy-${t}`}
                x1={PAD.left}
                y1={y}
                x2={700 - PAD.right}
                y2={y}
                stroke="rgba(255,255,255,0.05)"
                strokeDasharray="4 4"
              />
            );
          })}

          {/* Quadrant labels */}
          {(() => {
            const cx = (PAD.left + 700 - PAD.right) / 2;
            const cy = (PAD.top + 400 - PAD.bottom) / 2;
            return (
              <>
                <text x={(PAD.left + cx) / 2} y={(PAD.top + cy) / 2} fill="rgba(239,68,68,0.2)" fontSize="11" textAnchor="middle" fontWeight="600">
                  {'⚡ Fast & Close'}
                </text>
                <text x={(cx + 700 - PAD.right) / 2} y={(PAD.top + cy) / 2} fill="rgba(234,179,8,0.2)" fontSize="11" textAnchor="middle" fontWeight="600">
                  Fast &amp; Far
                </text>
                <text x={(PAD.left + cx) / 2} y={(cy + 400 - PAD.bottom) / 2} fill="rgba(234,179,8,0.2)" fontSize="11" textAnchor="middle" fontWeight="600">
                  Slow &amp; Close
                </text>
                <text x={(cx + 700 - PAD.right) / 2} y={(cy + 400 - PAD.bottom) / 2} fill="rgba(34,197,94,0.2)" fontSize="11" textAnchor="middle" fontWeight="600">
                  Slow &amp; Far
                </text>
              </>
            );
          })()}

          {/* X axis labels */}
          {logTicks.map((t) => {
            const x = xScale(t, 700);
            const raw = Math.pow(10, t);
            return (
              <text key={`xl-${t}`} x={x} y={400 - PAD.bottom + 16} fill="var(--text-muted)" fontSize="9" textAnchor="middle">
                {formatDistance(raw)}
              </text>
            );
          })}
          <text
            x={(PAD.left + 700 - PAD.right) / 2}
            y={400 - 6}
            fill="var(--text-muted)"
            fontSize="10"
            textAnchor="middle"
          >
            Miss Distance (km)
          </text>

          {/* Y axis labels */}
          {velTicks.map((t) => {
            const y = yScale(t, 400);
            return (
              <text key={`yl-${t}`} x={PAD.left - 8} y={y + 3} fill="var(--text-muted)" fontSize="9" textAnchor="end">
                {t}
              </text>
            );
          })}
          <text
            x={14}
            y={(PAD.top + 400 - PAD.bottom) / 2}
            fill="var(--text-muted)"
            fontSize="10"
            textAnchor="middle"
            transform={`rotate(-90, 14, ${(PAD.top + 400 - PAD.bottom) / 2})`}
          >
            Velocity (km/s)
          </text>

          {/* Axes */}
          <line x1={PAD.left} y1={400 - PAD.bottom} x2={700 - PAD.right} y2={400 - PAD.bottom} stroke="var(--border-color)" />
          <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={400 - PAD.bottom} stroke="var(--border-color)" />

          {/* Data points */}
          {debris.map((d) => {
            const logDist = Math.log10(Math.max(1, d.miss_distance_km));
            const cx = xScale(logDist, 700);
            const cy = yScale(d.velocity_km_s, 400);
            const r = Math.max(5, Math.min(20, d.diameter_m / 25));
            const isSelected = d.id === selectedId;
            const isHovered = d.id === hoveredId;
            const fill = `hsl(${120 - d.risk_score * 1.2}, 80%, 50%)`;

            return (
              <circle
                key={d.id}
                cx={cx}
                cy={cy}
                r={isSelected ? r + 3 : r}
                fill={fill}
                opacity={isSelected || isHovered ? 1.0 : 0.75}
                stroke={isSelected ? '#fff' : 'none'}
                strokeWidth={isSelected ? 2 : 0}
                style={{ cursor: 'pointer', transition: 'r 0.2s, opacity 0.2s' }}
                onClick={() => onSelect(d)}
                onMouseEnter={() => setHoveredId(d.id)}
                onMouseLeave={() => setHoveredId(null)}
              />
            );
          })}

          {/* Tooltip */}
          {hoveredItem && (() => {
            const logDist = Math.log10(Math.max(1, hoveredItem.miss_distance_km));
            const tx = xScale(logDist, 700);
            const ty = yScale(hoveredItem.velocity_km_s, 400);
            const tooltipX = tx + 14;
            const tooltipY = Math.max(PAD.top, ty - 40);
            const lines = [
              hoveredItem.name,
              `Dist: ${formatDistance(hoveredItem.miss_distance_km)} km`,
              `Vel: ${hoveredItem.velocity_km_s.toFixed(1)} km/s`,
              `Dia: ${hoveredItem.diameter_m.toFixed(0)} m`,
              `Risk: ${hoveredItem.risk_score.toFixed(1)}`,
            ];
            return (
              <g>
                <rect
                  x={tooltipX}
                  y={tooltipY}
                  width="140"
                  height={lines.length * 16 + 8}
                  rx="4"
                  fill="var(--bg-card)"
                  stroke="var(--border-color)"
                  opacity="0.95"
                />
                {lines.map((l, i) => (
                  <text
                    key={i}
                    x={tooltipX + 8}
                    y={tooltipY + 16 + i * 16}
                    fill={i === 0 ? 'var(--text-primary)' : 'var(--text-muted)'}
                    fontSize={i === 0 ? '11' : '10'}
                    fontWeight={i === 0 ? '600' : '400'}
                  >
                    {l}
                  </text>
                ))}
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Section 2: Distribution */}
      <div style={{ width: '100%', height: '35%', minHeight: 180, marginTop: 8 }}>
        <div style={{ marginBottom: 8 }}>
          <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 14 }}>
            Risk Distribution
          </span>
        </div>

        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', height: 80 }}>
          {/* HIGH */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{high.length}</span>
            <div
              style={{
                width: '100%',
                height: `${(high.length / maxBucket) * 60 + 4}px`,
                background: '#ef4444',
                borderRadius: 4,
                transition: 'height 0.3s',
              }}
            />
            <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 600 }}>HIGH (&gt;50)</span>
            <div style={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'center' }}>
              {high.map((d) => (
                <span
                  key={d.id}
                  title={`${d.name} (${d.orbit_class})`}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: orbitColor(d.orbit_class),
                    display: 'inline-block',
                  }}
                />
              ))}
            </div>
          </div>

          {/* MEDIUM */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{med.length}</span>
            <div
              style={{
                width: '100%',
                height: `${(med.length / maxBucket) * 60 + 4}px`,
                background: '#eab308',
                borderRadius: 4,
                transition: 'height 0.3s',
              }}
            />
            <span style={{ color: '#eab308', fontSize: 11, fontWeight: 600 }}>MED (30-50)</span>
            <div style={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'center' }}>
              {med.map((d) => (
                <span
                  key={d.id}
                  title={`${d.name} (${d.orbit_class})`}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: orbitColor(d.orbit_class),
                    display: 'inline-block',
                  }}
                />
              ))}
            </div>
          </div>

          {/* LOW */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{low.length}</span>
            <div
              style={{
                width: '100%',
                height: `${(low.length / maxBucket) * 60 + 4}px`,
                background: '#22c55e',
                borderRadius: 4,
                transition: 'height 0.3s',
              }}
            />
            <span style={{ color: '#22c55e', fontSize: 11, fontWeight: 600 }}>LOW (&le;30)</span>
            <div style={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'center' }}>
              {low.map((d) => (
                <span
                  key={d.id}
                  title={`${d.name} (${d.orbit_class})`}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: orbitColor(d.orbit_class),
                    display: 'inline-block',
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Orbit Class Breakdown */}
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: 11, marginRight: 4 }}>Orbit Class:</span>
          {orbitCounts.map(([cls, count]) => (
            <span
              key={cls}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: 12,
                padding: '2px 8px',
                fontSize: 11,
                color: 'var(--text-muted)',
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: orbitColor(cls),
                  display: 'inline-block',
                }}
              />
              {cls} ({count})
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
