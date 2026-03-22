import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://quarkorbit-backend-production.up.railway.app';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const response = await fetch(`${BACKEND_URL}/api/mission-planner/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Mission planner proxy error:', error);
    return NextResponse.json(
      { error: 'Mission planner temporarily unavailable', response: '', tool_calls: [] },
      { status: 503 }
    );
  }
}
