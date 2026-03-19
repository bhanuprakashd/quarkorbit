import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function POST(req: NextRequest) {
  try {
    const { name, noradId } = await req.json() as { name: string; noradId: number };
    const res = await fetch(`${BACKEND_URL}/api/satellites/ai-info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, norad_id: noradId }),
    });
    if (!res.ok) return NextResponse.json({ description: '' });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ description: '' });
  }
}
