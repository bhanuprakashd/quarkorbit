import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'https://quarkorbit-backend-production.up.railway.app';

export async function GET() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/debris`, {
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    if (!res.ok) {
      throw new Error(`Backend responded with ${res.status}`);
    }
    
    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Failed to fetch debris data:', error);
    return NextResponse.json(
      { error: 'Failed to fetch debris data', debris: [], summary: { total_objects: 0, high_risk: 0, medium_risk: 0, low_risk: 0, next_close_approach: 'N/A' } },
      { status: 500 }
    );
  }
}
