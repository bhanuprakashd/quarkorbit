import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://beautiful-possibility-production-1f54.up.railway.app';

export async function GET(request: NextRequest) {
  const openalex_id = request.nextUrl.searchParams.get('openalex_id');

  if (!openalex_id) {
    return NextResponse.json({ error: 'openalex_id is required' }, { status: 400 });
  }

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/related?openalex_id=${encodeURIComponent(openalex_id)}`,
      { next: { revalidate: 3600 } }
    );

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching related papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch related papers', papers: [] },
      { status: 500 }
    );
  }
}
