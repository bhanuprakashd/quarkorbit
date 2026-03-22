import { NextResponse, NextRequest } from 'next/server';

const BACKEND_URL =
  process.env.BACKEND_URL ??
  'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  try {
    const res = await fetch(
      `${BACKEND_URL}/api/porkchop?${searchParams}`,
      { next: { revalidate: 0 } },
    );
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    const raw = await res.json();
    if (raw.error) return NextResponse.json(raw);

    // Reshape backend flat response to the nested structure the frontend expects
    // Backend grid is [dep_idx][arr_idx], frontend expects [arr_idx][dep_idx]
    const rawGrid: (number | null)[][] = raw.delta_v_grid_km_s ?? [];
    const nDep = rawGrid.length;
    const nArr = nDep > 0 ? (rawGrid[0]?.length ?? 0) : 0;
    const transposed: (number | null)[][] = [];
    for (let ai = 0; ai < nArr; ai++) {
      const row: (number | null)[] = [];
      for (let di = 0; di < nDep; di++) {
        row.push(rawGrid[di]?.[ai] ?? null);
      }
      transposed.push(row);
    }

    const allDv = transposed.flat().filter((v: any) => v != null) as number[];
    const minDv = allDv.length > 0 ? Math.min(...allDv) : 0;
    const maxDv = allDv.length > 0 ? Math.max(...allDv) : 1;

    const opt = raw.optimal_transfer;
    const shaped = {
      departure_body: raw.departure_body,
      arrival_body: raw.arrival_body,
      grid: {
        departure_dates: raw.departure_dates ?? [],
        arrival_dates: raw.arrival_dates ?? [],
        delta_v: transposed,
      },
      optimal: opt ? {
        departure_date: opt.departure_date,
        arrival_date: opt.arrival_date,
        delta_v_kms: opt.delta_v_km_s,
        transfer_days: Math.round(opt.transfer_time_days ?? 0),
      } : null,
      min_delta_v: minDv,
      max_delta_v: maxDv,
    };
    return NextResponse.json(shaped);
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
