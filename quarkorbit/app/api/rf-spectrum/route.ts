import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const min_mhz = searchParams.get('min_mhz') ?? '0';
    const max_mhz = searchParams.get('max_mhz') ?? '40000';
    const res = await fetch(
      `${BACKEND_URL}/api/rf-spectrum?min_mhz=${min_mhz}&max_mhz=${max_mhz}`,
      { next: { revalidate: 86400 } },
    );
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
