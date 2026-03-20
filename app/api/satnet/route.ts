import { NextResponse, NextRequest } from 'next/server';
const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const constellation = searchParams.get('constellation');
  try {
    const endpoint = constellation
      ? `${BACKEND_URL}/api/satnet/coverage?constellation=${encodeURIComponent(constellation)}`
      : `${BACKEND_URL}/api/satnet/constellations`;
    const res = await fetch(endpoint, { next: { revalidate: 300 } });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
