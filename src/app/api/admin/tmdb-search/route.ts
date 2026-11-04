import { NextResponse } from 'next/server';

const TMDB_BASE = 'https://api.tmdb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p';
const API_KEY = process.env.TMDB_API_KEY || '2dca580c2a14b55200e784d157207b4d';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q');
  const type = searchParams.get('type') || 'MOVIE'; // 'MOVIE', 'SERIES', 'COLLECTION'

  if (!q) {
    return NextResponse.json([]);
  }

  try {
    let endpoint = '/search/movie';
    if (type === 'SERIES') endpoint = '/search/tv';
    if (type === 'COLLECTION') endpoint = '/search/collection';

    const res = await fetch(
      `${TMDB_BASE}${endpoint}?api_key=${API_KEY}&query=${encodeURIComponent(q)}&include_adult=false`,
      { next: { revalidate: 1800 } }
    );

    if (!res.ok) {
      return NextResponse.json([]);
    }

    const data = await res.json();
    const results = (data.results || []).slice(0, 12).map((item: any) => ({
      id: item.id,
      title: item.title || item.name,
      releaseDate: item.release_date || item.first_air_date || null,
      poster: item.poster_path ? `${TMDB_IMAGE}/w500${item.poster_path}` : null,
      backdrop: item.backdrop_path ? `${TMDB_IMAGE}/original${item.backdrop_path}` : null,
      overview: item.overview || '',
      type: type,
    }));

    return NextResponse.json(results);
  } catch (err) {
    console.error('TMDB Search error:', err);
    return NextResponse.json([], { status: 500 });
  }
}
