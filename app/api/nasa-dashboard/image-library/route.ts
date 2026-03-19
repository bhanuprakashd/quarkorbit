import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get('q') ?? 'space';
    const res = await fetch(`${BACKEND_URL}/api/nasa/image-library?q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
