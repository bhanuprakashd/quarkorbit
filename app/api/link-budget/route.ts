import { NextResponse, NextRequest } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action') || 'presets';

  try {
    let url: string;
    if (action === 'calculate') {
      const params = new URLSearchParams();
      for (const [key, value] of searchParams.entries()) {
        if (key !== 'action') params.set(key, value);
      }
      url = `${BACKEND_URL}/api/link-budget/calculate?${params}`;
    } else if (action === 'ai') {
      const q = searchParams.get('q') || '';
      url = `${BACKEND_URL}/api/link-budget/ai?q=${encodeURIComponent(q)}`;
    } else {
      url = `${BACKEND_URL}/api/link-budget/presets`;
    }

    const res = await fetch(url, { next: { revalidate: 0 } });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
