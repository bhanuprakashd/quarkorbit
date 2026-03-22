import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/nasa-dashboard`, { next: { revalidate: 300 } });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed to fetch dashboard data: ${err}` }, { status: 502 });
  }
}
