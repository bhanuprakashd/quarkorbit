import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const res = await fetch(`${BACKEND_URL}/api/nasa-dashboard/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return NextResponse.json({ response: 'Sorry, something went wrong.' }, { status: res.status });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ response: 'Sorry, something went wrong.' }, { status: 500 });
  }
}
