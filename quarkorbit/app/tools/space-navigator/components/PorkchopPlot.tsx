'use client';

import { useRef, useEffect } from 'react';

interface PorkchopPlotProps {
  departureDates: string[];
  arrivalDates: string[];
  dvGrid: (number | null)[][];
  best: { departure_date: string; arrival_date: string; dv_km_s: number };
  onSelectWindow: (depDate: string, arrDate: string) => void;
}

export default function PorkchopPlot({
  departureDates, arrivalDates, dvGrid, best, onSelectWindow,
}: PorkchopPlotProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const SIZE = 300;
  const MARGIN = 40;
  const PLOT = SIZE - MARGIN * 2;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, SIZE, SIZE);

    let minDV = Infinity, maxDV = 0;
    for (const row of dvGrid) {
      for (const v of row) {
        if (v !== null) {
          minDV = Math.min(minDV, v);
          maxDV = Math.max(maxDV, v);
        }
      }
    }

    const cellW = PLOT / dvGrid[0].length;
    const cellH = PLOT / dvGrid.length;

    for (let i = 0; i < dvGrid.length; i++) {
      for (let j = 0; j < dvGrid[i].length; j++) {
        const v = dvGrid[i][j];
        if (v === null) continue;
        const norm = (v - minDV) / (maxDV - minDV + 0.01);
        const r = Math.round(norm * 255);
        const g = Math.round((1 - Math.abs(norm - 0.5) * 2) * 100);
        const b = Math.round((1 - norm) * 255);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(MARGIN + j * cellW, MARGIN + i * cellH, cellW, cellH);
      }
    }

    const bestI = departureDates.indexOf(best.departure_date);
    const bestJ = arrivalDates.indexOf(best.arrival_date);
    if (bestI >= 0 && bestJ >= 0) {
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(MARGIN + bestJ * cellW, MARGIN + bestI * cellH, cellW, cellH);
    }

    ctx.fillStyle = '#888';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Arrival Date \u2192', SIZE / 2, SIZE - 5);
    ctx.save();
    ctx.translate(10, SIZE / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Departure Date \u2192', 0, 0);
    ctx.restore();

    ctx.fillStyle = '#00d4ff';
    ctx.font = '10px monospace';
    ctx.fillText(`Best: ${best.dv_km_s} km/s`, SIZE / 2, MARGIN - 8);
  }, [dvGrid, departureDates, arrivalDates, best, SIZE, MARGIN, PLOT]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left - MARGIN;
    const y = e.clientY - rect.top - MARGIN;
    const cellW = PLOT / arrivalDates.length;
    const cellH = PLOT / departureDates.length;
    const j = Math.floor(x / cellW);
    const i = Math.floor(y / cellH);
    if (i >= 0 && i < departureDates.length && j >= 0 && j < arrivalDates.length) {
      onSelectWindow(departureDates[i], arrivalDates[j]);
    }
  };

  return (
    <div style={{ textAlign: 'center' }}>
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        onClick={handleClick}
        style={{ cursor: 'crosshair', borderRadius: '8px', border: '1px solid var(--border-color)' }}
      />
    </div>
  );
}
