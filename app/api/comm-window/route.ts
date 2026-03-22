import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const norad_id = searchParams.get('norad_id') ?? '25544';
    const lat = searchParams.get('lat') ?? '28.5';
    const lon = searchParams.get('lon') ?? '-80.6';
    const hours = searchParams.get('hours') ?? '48';
    const res = await fetch(
      `${BACKEND_URL}/api/comm-window?norad_id=${norad_id}&lat=${lat}&lon=${lon}&hours=${hours}`,
      { next: { revalidate: 60 } },
    );
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
