'use client';

import React, { useState } from 'react';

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

const PAD = { top: 50, right: 20, bottom: 40, left: 50 };
const SVG_WIDTH = 800;
const SVG_HEIGHT = 360;
const PLOT_W = SVG_WIDTH - PAD.left - PAD.right;
const PLOT_H = SVG_HEIGHT - PAD.top - PAD.bottom;

function riskColor(score: number) {
  if (score > 50) return '#ef4444';
  if (score > 30) return '#f59e0b';
  return '#22c55e';
}

function formatDate(d: Date) {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function parseDate(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export default function CloseApproachTimeline({ debris, selectedId, onSelect }: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!debris.length) {
    return (
      <div style={{ width: '100%', height: '100%', padding: '16px', color: 'var(--text-primary)' }}>
        No debris data available.
      </div>
    );
  }

  // Compute date range
  const dates = debris.map((d) => parseDate(d.close_approach_date).getTime());
  const minDate = new Date(Math.min(...dates));
  const maxDatePlusOne = new Date(Math.max(...dates));
  maxDatePlusOne.setDate(maxDatePlusOne.getDate() + 1);

  const dateRange = maxDatePlusOne.getTime() - minDate.getTime();

  function xScale(dateStr: string) {
    const t = parseDate(dateStr).getTime() - minDate.getTime();
    return PAD.left + (t / dateRange) * PLOT_W;
  }

  function yScale(risk: number) {
    return PAD.top + PLOT_H - (risk / 100) * PLOT_H;
  }

  // Generate x-axis tick dates
  const tickDates: Date[] = [];
  const cursor = new Date(minDate);
  while (cursor <= maxDatePlusOne) {
    tickDates.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  const yTicks = [0, 25, 50, 75, 100];

  // Danger zone bands
  const bands = [
    { y0: 50, y1: 100, fill: 'rgba(239,68,68,0.08)', label: 'HIGH RISK' },
    { y0: 30, y1: 50, fill: 'rgba(245,158,11,0.08)', label: 'MEDIUM' },
    { y0: 0, y1: 30, fill: 'rgba(34,197,94,0.08)', label: 'LOW' },
  ];

  const hoveredItem = debris.find((d) => d.id === hoveredId);

  return (
    <div style={{ width: '100%', height: '100%', padding: '16px', background: 'var(--bg-primary)' }}>
      <svg
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        style={{ width: '100%', height: '100%', display: 'block' }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <filter id="glow-pulse">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Title */}
        <text
          x={PAD.left}
          y={20}
          fill="var(--text-primary)"
          fontSize="14"
          fontWeight="600"
          fontFamily="inherit"
        >
          Close Approach Timeline
        </text>
        <text
          x={PAD.left}
          y={36}
          fill="var(--text-primary)"
          fontSize="10"
          opacity={0.5}
          fontFamily="inherit"
        >
          {formatDate(minDate)} — {formatDate(maxDatePlusOne)}
        </text>

        {/* Danger zone bands */}
        {bands.map((b) => (
          <g key={b.label}>
            <rect
              x={PAD.left}
              y={yScale(b.y1)}
              width={PLOT_W}
              height={yScale(b.y0) - yScale(b.y1)}
              fill={b.fill}
            />
            <text
              x={SVG_WIDTH - PAD.right - 4}
              y={yScale((b.y0 + b.y1) / 2) + 3}
              fill="var(--text-primary)"
              fontSize="9"
              opacity={0.3}
              textAnchor="end"
              fontFamily="inherit"
            >
              {b.label}
            </text>
          </g>
        ))}

        {/* Horizontal grid lines */}
        {yTicks
          .filter((t) => t > 0 && t < 100)
          .map((t) => (
            <line
              key={t}
              x1={PAD.left}
              y1={yScale(t)}
              x2={SVG_WIDTH - PAD.right}
              y2={yScale(t)}
              stroke="rgba(255,255,255,0.05)"
              strokeDasharray="4 4"
            />
          ))}

        {/* X axis line */}
        <line
          x1={PAD.left}
          y1={PAD.top + PLOT_H}
          x2={SVG_WIDTH - PAD.right}
          y2={PAD.top + PLOT_H}
          stroke="rgba(255,255,255,0.1)"
        />

        {/* Y axis line */}
        <line
          x1={PAD.left}
          y1={PAD.top}
          x2={PAD.left}
          y2={PAD.top + PLOT_H}
          stroke="rgba(255,255,255,0.1)"
        />

        {/* X axis labels */}
        {tickDates.map((d) => {
          const x = PAD.left + ((d.getTime() - minDate.getTime()) / dateRange) * PLOT_W;
          return (
            <text
              key={d.toISOString()}
              x={x}
              y={PAD.top + PLOT_H + 20}
              fill="var(--text-primary)"
              fontSize="9"
              opacity={0.5}
              textAnchor="middle"
              fontFamily="inherit"
            >
              {formatDate(d)}
            </text>
          );
        })}

        {/* Y axis labels */}
        {yTicks.map((t) => (
          <text
            key={t}
            x={PAD.left - 8}
            y={yScale(t) + 3}
            fill="var(--text-primary)"
            fontSize="9"
            opacity={0.5}
            textAnchor="end"
            fontFamily="inherit"
          >
            {t}
          </text>
        ))}

        {/* Vertical dashed lines + circles */}
        {debris.map((d) => {
          const cx = xScale(d.close_approach_date);
          const cy = yScale(d.risk_score);
          const r = Math.max(4, Math.min(16, d.diameter_m / 30));
          const isSelected = d.id === selectedId;
          const isHovered = d.id === hoveredId;
          const color = riskColor(d.risk_score);

          return (
            <g key={d.id}>
              {/* Vertical dashed line from x-axis to circle */}
              <line
                x1={cx}
                y1={PAD.top + PLOT_H}
                x2={cx}
                y2={cy}
                stroke={color}
                strokeDasharray="3 3"
                opacity={0.25}
              />

              {/* Circle */}
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? r + 3 : r}
                fill={color}
                fillOpacity={0.7}
                stroke={isSelected ? '#ffffff' : 'none'}
                strokeWidth={isSelected ? 2 : 0}
                filter={isSelected ? 'url(#glow-pulse)' : undefined}
                style={{ cursor: 'pointer', transition: 'r 0.2s, fill-opacity 0.2s' }}
                onClick={() => onSelect(d)}
                onMouseEnter={() => setHoveredId(d.id)}
                onMouseLeave={() => setHoveredId(null)}
              />

              {/* Hover highlight ring */}
              {isHovered && !isSelected && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 2}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={1}
                  opacity={0.4}
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}

        {/* Tooltip */}
        {hoveredItem && (() => {
          const cx = xScale(hoveredItem.close_approach_date);
          const cy = yScale(hoveredItem.risk_score);
          const tooltipW = 180;
          const tooltipH = 82;
          // Position tooltip to the right of the circle, or left if near the edge
          const tx = cx + 20 + tooltipW > SVG_WIDTH ? cx - tooltipW - 12 : cx + 12;
          const ty = Math.max(PAD.top, Math.min(cy - tooltipH / 2, SVG_HEIGHT - PAD.bottom - tooltipH));

          return (
            <g pointerEvents="none">
              <rect
                x={tx}
                y={ty}
                width={tooltipW}
                height={tooltipH}
                rx={6}
                fill="rgba(15,15,20,0.95)"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth={1}
              />
              <text x={tx + 10} y={ty + 16} fill="#ffffff" fontSize="11" fontWeight="600" fontFamily="inherit">
                {hoveredItem.name.length > 24 ? hoveredItem.name.slice(0, 22) + '...' : hoveredItem.name}
              </text>
              <text x={tx + 10} y={ty + 32} fill={riskColor(hoveredItem.risk_score)} fontSize="10" fontFamily="inherit">
                Risk: {hoveredItem.risk_score.toFixed(1)}
              </text>
              <text x={tx + 10} y={ty + 47} fill="rgba(255,255,255,0.6)" fontSize="10" fontFamily="inherit">
                Date: {formatDate(parseDate(hoveredItem.close_approach_date))}
              </text>
              <text x={tx + 10} y={ty + 62} fill="rgba(255,255,255,0.6)" fontSize="10" fontFamily="inherit">
                Diameter: {hoveredItem.diameter_m.toFixed(0)}m
              </text>
              <text x={tx + 10} y={ty + 77} fill="rgba(255,255,255,0.6)" fontSize="10" fontFamily="inherit">
                Miss: {hoveredItem.miss_distance_km.toLocaleString()}km
              </text>
            </g>
          );
        })()}
      </svg>
    </div>
  );
}
