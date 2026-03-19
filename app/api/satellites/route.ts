// quarkorbit/app/api/satellites/route.ts
// Fetches TLE data directly from Celestrak pub files (no Railway backend needed).
// Next.js revalidates once per hour so Celestrak isn't hammered per-user.
import { NextResponse } from 'next/server';

const CATEGORIES = ['stations', 'starlink', 'weather', 'gps-ops', 'active'] as const;
type Category = typeof CATEGORIES[number];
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
  const fetchHeaders = {
    'User-Agent': 'Mozilla/5.0 (compatible; QuarkOrbit/1.0; +https://quarkorbit.in)',
    'Accept': 'text/plain',
  };

  const results = await Promise.allSettled(
    CATEGORIES.map(cat =>
      fetch(`https://celestrak.org/pub/TLE/${cat}.txt`, {
        headers: fetchHeaders,
        next: { revalidate: 3600 },
      }).then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.text().then(text => ({ cat, text }));
      })
    )
  );

  const best: Record<number, Satellite> = {};
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    const { cat, text } = r.value;
    for (const sat of parseTleText(text, cat)) {
      const existing = best[sat.id];
      const newPri = CATEGORY_PRIORITY[sat.category] ?? 999;
      const oldPri = existing ? (CATEGORY_PRIORITY[existing.category] ?? 999) : 999;
      if (!existing || newPri < oldPri) best[sat.id] = sat;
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
