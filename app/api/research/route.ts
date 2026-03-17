import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://beautiful-possibility-production-1f54.up.railway.app';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get('q') || '';
  const domain = searchParams.get('domain') || 'quantum';
  const maxResults = searchParams.get('max_results') || '20';
  const yearFrom = searchParams.get('year_from');
  const yearTo = searchParams.get('year_to');

  if (!query) {
    return NextResponse.json({ error: 'Query is required' }, { status: 400 });
  }

  try {
    let url = `${BACKEND_URL}/api/search?q=${encodeURIComponent(query)}&domain=${domain}&max_results=${maxResults}`;
    if (yearFrom) url += `&year_from=${yearFrom}`;
    if (yearTo) url += `&year_to=${yearTo}`;

    const response = await fetch(url, { next: { revalidate: 300 } });

    if (!response.ok) {
      throw new Error('Failed to fetch from backend');
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching from backend:', error);
    return NextResponse.json({ error: 'Failed to fetch papers', papers: [] }, { status: 500 });
  }
}
