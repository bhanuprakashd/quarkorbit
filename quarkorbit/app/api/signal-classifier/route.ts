import { NextResponse, NextRequest } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action') || 'database';

  try {
    let url: string;
    if (action === 'classify') {
      const q = searchParams.get('q') || '';
      url = `${BACKEND_URL}/api/signal-classifier/classify?q=${encodeURIComponent(q)}`;
    } else {
      const category = searchParams.get('category') || 'all';
      url = `${BACKEND_URL}/api/signal-classifier/database?category=${encodeURIComponent(category)}`;
    }

    const res = await fetch(url, { next: { revalidate: 0 } });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
