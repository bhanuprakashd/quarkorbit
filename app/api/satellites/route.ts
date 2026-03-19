// quarkorbit/app/api/satellites/route.ts
// Edge runtime — runs on Cloudflare edge nodes (different IPs from standard Vercel serverless)
export const runtime = 'edge';

import { NextResponse } from 'next/server';

const CATEGORIES = ['stations', 'starlink', 'weather', 'gps-ops', 'active'] as const;
const CATEGORY_PRIORITY: Record<string, number> = Object.fromEntries(CATEGORIES.map((c, i) => [c, i]));

interface Satellite { id: number; name: string; category: string; line1: string; line2: string; }

function parseTleText(text: string, category: string): Satellite[] {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const satellites: Satellite[] = [];
  for (let i = 0; i + 2 < lines.length; ) {
    const name = lines[i], line1 = lines[i + 1], line2 = lines[i + 2];
    if (!line1.startsWith('1 ') || !line2.startsWith('2 ')) { i++; continue; }
    const id = parseInt(line1.slice(2, 7).trim(), 10);
    if (isNaN(id)) { i += 3; continue; }
    satellites.push({ id, name, category, line1, line2 });
    i += 3;
  }
  return satellites;
}

export async function GET() {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (compatible; QuarkOrbit/1.0; +https://quarkorbit.in)',
    'Accept': 'text/plain',
  };

  const results = await Promise.allSettled(
    CATEGORIES.map(cat =>
      fetch(`https://celestrak.org/pub/TLE/${cat}.txt`, { headers })
        .then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.text(); })
        .then(text => ({ cat, text }))
    )
  );

  const best: Record<number, Satellite> = {};
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const sat of parseTleText(r.value.text, r.value.cat)) {
      const existing = best[sat.id];
      if (!existing || (CATEGORY_PRIORITY[sat.category] ?? 999) < (CATEGORY_PRIORITY[existing.category] ?? 999)) {
        best[sat.id] = sat;
      }
    }
  }

  const satellites = Object.values(best);
  if (!satellites.length) {
    return NextResponse.json(
      { error: 'Celestrak unavailable', satellites: [], count: 0 },
      { status: 503 }
    );
  }

  return NextResponse.json({
    satellites,
    count: satellites.length,
    cached_at: new Date().toISOString(),
  });
}
