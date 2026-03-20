import { NextResponse, NextRequest } from 'next/server';
const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = searchParams.get('lat') || '40.7';
  const lon = searchParams.get('lon') || '-74.0';
  try {
    const res = await fetch(`${BACKEND_URL}/api/starwhisper/plan?lat=${lat}&lon=${lon}`, { next: { revalidate: 60 } });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
