'use client';

import React, { useMemo } from 'react';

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
  debris: DebrisObject;
}

function getRiskColor(score: number): string {
  if (score >= 0.7) return '#ff4444';
  if (score >= 0.4) return '#ffaa00';
  return '#44cc66';
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export default function ApproachProfile({ debris }: Props) {
  const riskColor = useMemo(() => getRiskColor(debris.risk_score), [debris.risk_score]);

  // Section 1: Compute distances from Earth at [1,0,0] AU
  const distances = useMemo(() => {
    return debris.trajectory.map((p) => {
      return Math.sqrt((p[0] - 1) ** 2 + p[1] ** 2 + p[2] ** 2);
    });
  }, [debris.trajectory]);

  const minDistance = useMemo(() => Math.min(...distances), [distances]);
  const maxDistance = useMemo(() => Math.max(...distances), [distances]);
  const minIndex = useMemo(() => distances.indexOf(minDistance), [distances, minDistance]);
  const minDistanceKm = useMemo(() => minDistance * 149597870.7, [minDistance]);

  // Section 2: Size comparison data
  const sizeData = useMemo(() => {
    const items = [
      { name: debris.name, value: debris.diameter_m, highlight: true },
      { name: 'Football Field', value: 100, highlight: false },
      { name: 'Statue of Liberty', value: 93, highlight: false },
      { name: 'Eiffel Tower', value: 330, highlight: false },
      { name: 'Empire State', value: 443, highlight: false },
    ];
    const maxVal = Math.max(...items.map((i) => i.value));
    return { items, maxVal };
  }, [debris.name, debris.diameter_m]);

  // Section 4: Countdown
  const countdown = useMemo(() => {
    const now = new Date();
    const approach = new Date(debris.close_approach_date);
    const diff = approach.getTime() - now.getTime();
    if (diff <= 0) return null;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return { days, hours, minutes };
  }, [debris.close_approach_date]);

  // SVG chart dimensions for approach profile
  const chartW = 500;
  const chartH = 180;
  const padL = 50;
  const padR = 20;
  const padT = 10;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const approachPath = useMemo(() => {
    if (distances.length === 0) return { line: '', area: '' };
    const yMin = 0;
    const yMax = maxDistance * 1.1 || 1;
    const pts = distances.map((d, i) => {
      const x = padL + (i / (distances.length - 1)) * plotW;
      const y = padT + plotH - ((d - yMin) / (yMax - yMin)) * plotH;
      return { x, y };
    });
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
    const area =
      line +
      ` L${pts[pts.length - 1].x},${padT + plotH} L${pts[0].x},${padT + plotH} Z`;
    const minPt = pts[minIndex];
    const minY = padT + plotH - ((minDistance - yMin) / (yMax - yMin)) * plotH;
    return { line, area, pts, yMax, yMin, minPt: { x: minPt.x, y: minPt.y }, minY };
  }, [distances, maxDistance, minDistance, minIndex, plotW, plotH]);

  // Grid lines for approach chart
  const gridLines = useMemo(() => {
    const lines: { y: number; label: string }[] = [];
    const yMax = maxDistance * 1.1 || 1;
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const val = (yMax / steps) * i;
      const y = padT + plotH - (val / yMax) * plotH;
      lines.push({ y, label: val.toFixed(3) });
    }
    return lines;
  }, [maxDistance, plotH]);

  // Size chart dimensions
  const sizeChartH = 180;
  const sizeBarH = 24;
  const sizeGap = 12;
  const sizePadL = 120;
  const sizePadR = 60;
  const sizeChartW = 500;
  const sizeBarW = sizeChartW - sizePadL - sizePadR;

  const gradientId = `risk-gradient-${debris.id}`;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflow: 'auto',
        padding: '20px',
      }}
    >
      {/* Section 1: Approach Distance Curve */}
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--text-primary, #fff)' }}>
          Approach Profile
        </h2>
        <p style={{ margin: '4px 0 14px', fontSize: 13, color: 'var(--text-muted, #888)' }}>
          {debris.name}
        </p>
        <svg
          viewBox={`0 0 ${chartW} ${chartH + 20}`}
          width="100%"
          height={220}
          style={{ display: 'block' }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={riskColor} stopOpacity={0.5} />
              <stop offset="100%" stopColor={riskColor} stopOpacity={0} />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {gridLines.map((gl, i) => (
            <g key={i}>
              <line
                x1={padL}
                x2={padL + plotW}
                y1={gl.y}
                y2={gl.y}
                stroke="var(--border-color, #333)"
                strokeWidth={0.5}
                strokeDasharray="4 4"
              />
              <text
                x={padL - 6}
                y={gl.y + 4}
                textAnchor="end"
                fontSize={9}
                fill="var(--text-muted, #666)"
              >
                {gl.label}
              </text>
            </g>
          ))}

          {/* Area fill */}
          {approachPath.area && (
            <path d={approachPath.area} fill={`url(#${gradientId})`} />
          )}

          {/* Line */}
          {approachPath.line && (
            <path
              d={approachPath.line}
              fill="none"
              stroke={riskColor}
              strokeWidth={2}
            />
          )}

          {/* Min distance dashed line */}
          {approachPath.minPt && (
            <>
              <line
                x1={padL}
                x2={padL + plotW}
                y1={approachPath.minY}
                y2={approachPath.minY}
                stroke={riskColor}
                strokeWidth={1}
                strokeDasharray="6 3"
                opacity={0.6}
              />
              <text
                x={padL + plotW + 2}
                y={approachPath.minY + 3}
                fontSize={8}
                fill={riskColor}
              >
                Closest
              </text>
            </>
          )}

          {/* Closest approach dot */}
          {approachPath.minPt && (
            <>
              <circle
                cx={approachPath.minPt.x}
                cy={approachPath.minPt.y}
                r={6}
                fill={riskColor}
                opacity={0.3}
              />
              <circle
                cx={approachPath.minPt.x}
                cy={approachPath.minPt.y}
                r={3}
                fill={riskColor}
              />
              <text
                x={approachPath.minPt.x}
                y={approachPath.minPt.y - 10}
                textAnchor="middle"
                fontSize={9}
                fontWeight={700}
                fill={riskColor}
              >
                {formatNumber(Math.round(minDistanceKm))} km
              </text>
            </>
          )}

          {/* X axis label */}
          <text
            x={padL + plotW / 2}
            y={chartH + 14}
            textAnchor="middle"
            fontSize={10}
            fill="var(--text-muted, #888)"
          >
            Orbit Progress
          </text>

          {/* X axis tick labels */}
          {[0, 25, 50, 75, 100].map((pct) => (
            <text
              key={pct}
              x={padL + (pct / 100) * plotW}
              y={padT + plotH + 16}
              textAnchor="middle"
              fontSize={9}
              fill="var(--text-muted, #666)"
            >
              {pct}%
            </text>
          ))}

          {/* Y axis label */}
          <text
            x={12}
            y={padT + plotH / 2}
            textAnchor="middle"
            fontSize={9}
            fill="var(--text-muted, #888)"
            transform={`rotate(-90, 12, ${padT + plotH / 2})`}
          >
            Distance (AU)
          </text>
        </svg>
      </div>

      {/* Section 2: Size Comparison */}
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ margin: '0 0 14px', fontSize: 18, fontWeight: 700, color: 'var(--text-primary, #fff)' }}>
          Size Comparison
        </h2>
        <svg
          viewBox={`0 0 ${sizeChartW} ${sizeChartH}`}
          width="100%"
          height={sizeChartH}
          style={{ display: 'block' }}
        >
          {sizeData.items.map((item, i) => {
            const barWidth = (item.value / sizeData.maxVal) * sizeBarW;
            const y = 10 + i * (sizeBarH + sizeGap);
            const color = item.highlight ? riskColor : '#555';
            return (
              <g key={item.name}>
                <text
                  x={sizePadL - 8}
                  y={y + sizeBarH / 2 + 4}
                  textAnchor="end"
                  fontSize={11}
                  fill={item.highlight ? riskColor : 'var(--text-muted, #aaa)'}
                  fontWeight={item.highlight ? 700 : 400}
                >
                  {item.name.length > 16 ? item.name.slice(0, 15) + '\u2026' : item.name}
                </text>
                <rect
                  x={sizePadL}
                  y={y}
                  width={barWidth}
                  height={sizeBarH}
                  rx={4}
                  fill={color}
                  opacity={item.highlight ? 1 : 0.5}
                />
                {item.highlight && (
                  <rect
                    x={sizePadL}
                    y={y}
                    width={barWidth}
                    height={sizeBarH}
                    rx={4}
                    fill="none"
                    stroke={riskColor}
                    strokeWidth={1.5}
                    filter="url(#glow)"
                  />
                )}
                <text
                  x={sizePadL + barWidth + 6}
                  y={y + sizeBarH / 2 + 4}
                  fontSize={11}
                  fill={item.highlight ? '#fff' : 'var(--text-muted, #aaa)'}
                  fontWeight={item.highlight ? 700 : 400}
                >
                  {formatNumber(Math.round(item.value))}m
                </text>
              </g>
            );
          })}
          <defs>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
        </svg>
      </div>

      {/* Section 3: Key Statistics Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 12,
          marginBottom: 28,
        }}
      >
        {[
          {
            label: 'Miss Distance',
            value: `${formatNumber(Math.round(debris.miss_distance_km))} km`,
            color: riskColor,
          },
          {
            label: 'Velocity',
            value: `${debris.velocity_km_s.toFixed(1)} km/s`,
            color: '#4ea8de',
          },
          {
            label: 'Diameter',
            value: `${formatNumber(Math.round(debris.diameter_m))} m`,
            color: '#fff',
          },
          {
            label: 'Orbit Class',
            value: debris.orbit_class,
            color: '#c084fc',
          },
          {
            label: 'Abs. Magnitude',
            value: debris.h_mag.toFixed(1),
            color: '#fbbf24',
          },
          {
            label: 'Close Approach',
            value: formatDate(debris.close_approach_date),
            color: 'var(--text-primary, #fff)',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            style={{
              background: 'var(--bg-card, #1a1a2e)',
              border: '1px solid var(--border-color, #333)',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div
              style={{
                fontSize: 11,
                color: 'var(--text-muted, #888)',
                marginBottom: 6,
              }}
            >
              {stat.label}
            </div>
            <div
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: stat.color,
              }}
            >
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Section 4: Countdown */}
      <div
        style={{
          background: `linear-gradient(135deg, ${riskColor}22, ${riskColor}08)`,
          borderRadius: 16,
          padding: 20,
          border: `1px solid ${riskColor}33`,
        }}
      >
        {countdown ? (
          <>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: 1.5,
                color: riskColor,
                marginBottom: 14,
                textTransform: 'uppercase',
              }}
            >
              Time to Close Approach
            </div>
            <div style={{ display: 'flex', gap: 24 }}>
              {[
                { val: countdown.days, unit: 'Days' },
                { val: countdown.hours, unit: 'Hours' },
                { val: countdown.minutes, unit: 'Minutes' },
              ].map((t) => (
                <div key={t.unit} style={{ textAlign: 'center' }}>
                  <div
                    style={{
                      fontSize: 36,
                      fontWeight: 700,
                      color: 'var(--text-primary, #fff)',
                      lineHeight: 1,
                    }}
                  >
                    {t.val}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--text-muted, #888)',
                      marginTop: 4,
                    }}
                  >
                    {t.unit}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: 1.5,
                color: riskColor,
                marginBottom: 8,
                textTransform: 'uppercase',
              }}
            >
              Approach Occurred
            </div>
            <div
              style={{
                fontSize: 16,
                color: 'var(--text-primary, #fff)',
              }}
            >
              {formatDate(debris.close_approach_date)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
