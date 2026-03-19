import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const src = searchParams.get('src') || 'earth';
    const dest = searchParams.get('dest') || 'mars';
    const year = searchParams.get('year') || '2026';
    const response = await fetch(
      `${BACKEND_URL}/api/navigator/porkchop?src=${src}&dest=${dest}&year=${year}`,
      { cache: 'no-store' },
    );

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Navigator porkchop proxy error:', error);
    return NextResponse.json(
      { error: 'Porkchop endpoint temporarily unavailable', dv_grid: [], best: null },
      { status: 503 }
    );
  }
}
