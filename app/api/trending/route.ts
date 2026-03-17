import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://beautiful-possibility-production-1f54.up.railway.app';

export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get('domain') || 'quantum';

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/trending?domain=${domain}`,
      { next: { revalidate: 1800 } }
    );

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching trending papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch trending papers', papers: [] },
      { status: 500 }
    );
  }
}
