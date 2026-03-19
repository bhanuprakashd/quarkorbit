import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date') || '2026-06-15';
    const response = await fetch(`${BACKEND_URL}/api/navigator/bodies?date=${date}`, {
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Navigator bodies proxy error:', error);
    return NextResponse.json(
      { error: 'Bodies endpoint temporarily unavailable', bodies: [] },
      { status: 503 }
    );
  }
}
