import { NextResponse, NextRequest } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action') || 'featured';
  const q = searchParams.get('q') || '';
  const target = searchParams.get('target') || '';

  try {
    let endpoint: string;
    switch (action) {
      case 'search':
        endpoint = `${BACKEND_URL}/api/exoplanet-transit/search?q=${encodeURIComponent(q)}`;
        break;
      case 'light-curve':
        endpoint = `${BACKEND_URL}/api/exoplanet-transit/light-curve?target=${encodeURIComponent(target)}`;
        break;
      case 'analyze':
        endpoint = `${BACKEND_URL}/api/exoplanet-transit/analyze?target=${encodeURIComponent(target)}`;
        break;
      default:
        endpoint = `${BACKEND_URL}/api/exoplanet-transit/featured`;
        break;
    }
    const res = await fetch(endpoint, { next: { revalidate: 300 } });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
