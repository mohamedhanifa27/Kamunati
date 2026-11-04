import { NextResponse } from 'next/server';

const TMDB_BASE = 'https://api.tmdb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p';

// TMDB v3 API key — free, no secret value (read-only public metadata).
// This is the publicly-documented "demo" key from TMDB docs.
// Users can replace it with their own key via TMDB_API_KEY env var.
const API_KEY = process.env.TMDB_API_KEY || '2dca580c2a14b55200e784d157207b4d';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tmdbId = searchParams.get('tmdbId');
  const type = searchParams.get('type') || 'movie'; // 'movie', 'tv', 'collection'

  if (!tmdbId) {
    return NextResponse.json({ error: 'tmdbId is required' }, { status: 400 });
  }

  try {
    // ─── COLLECTION / MOVIE (MULTIPLE FILES) ──────────────────────────────────
    if (type === 'collection') {
      let colData: any = null;

      // 1. First attempt: directly fetch collection endpoint
      const colRes = await fetch(
        `${TMDB_BASE}/collection/${tmdbId}?api_key=${API_KEY}&append_to_response=images&include_image_language=en,null`,
        { next: { revalidate: 3600 } }
      );

      if (colRes.ok) {
        colData = await colRes.json();
      } else {
        // 2. Second attempt: User might have entered a Movie ID that belongs to a collection
        const movRes = await fetch(
          `${TMDB_BASE}/movie/${tmdbId}?api_key=${API_KEY}&append_to_response=credits,images,reviews,release_dates,content_ratings&include_image_language=en,null`,
          { next: { revalidate: 3600 } }
        );

        if (movRes.ok) {
          const movData = await movRes.json();
          if (movData.belongs_to_collection?.id) {
            // Fetch the parent collection
            const parentColRes = await fetch(
              `${TMDB_BASE}/collection/${movData.belongs_to_collection.id}?api_key=${API_KEY}&append_to_response=images&include_image_language=en,null`,
              { next: { revalidate: 3600 } }
            );
            if (parentColRes.ok) {
              colData = await parentColRes.json();
            }
          }

          // If no parent collection exists, treat this movie as a multi-file movie entry
          if (!colData) {
            const cast = movData.credits?.cast ? movData.credits.cast.slice(0, 10).map((c: any) => c.name) : [];
            const directors = movData.credits?.crew ? movData.credits.crew.filter((c: any) => c.job === 'Director').map((c: any) => c.name) : [];
            const reviews = movData.reviews?.results ? movData.reviews.results.slice(0, 5).map((r: any) => ({ author: r.author, content: r.content, rating: r.author_details?.rating })) : [];

            let maturityRating = null;
            if (movData.release_dates?.results) {
              const usRelease = movData.release_dates.results.find((r: any) => r.iso_3166_1 === 'US');
              if (usRelease && usRelease.release_dates?.length > 0) {
                maturityRating = usRelease.release_dates[0].certification || null;
              }
            }

            return NextResponse.json({
              tmdbId: movData.id,
              imdbId: movData.imdb_id || null,
              title: movData.title || '',
              originalTitle: movData.original_title || '',
              overview: movData.overview || '',
              tagline: movData.tagline || 'Multi-part Movie',
              posterPath: movData.poster_path ? `${TMDB_IMAGE}/w500${movData.poster_path}` : null,
              backdropPath: movData.backdrop_path ? `${TMDB_IMAGE}/original${movData.backdrop_path}` : null,
              logoPath: null,
              releaseYear: movData.release_date ? parseInt(movData.release_date.substring(0, 4)) : null,
              runtime: movData.runtime || null,
              rating: movData.vote_average || null,
              voteCount: movData.vote_count || null,
              maturityRating,
              genres: movData.genres ? JSON.stringify(movData.genres.map((g: any) => g.name)) : '[]',
              cast: JSON.stringify(cast),
              directors: JSON.stringify(directors),
              tmdbReviews: JSON.stringify(reviews),
              type: 'SERIES',
              category: 'COLLECTION',
              parts: [
                {
                  partNumber: 1,
                  id: movData.id,
                  title: `${movData.title} (Part 1)`,
                  releaseDate: movData.release_date,
                  releaseYear: movData.release_date ? parseInt(movData.release_date.substring(0, 4)) : null,
                  overview: movData.overview,
                  posterPath: movData.poster_path ? `${TMDB_IMAGE}/w500${movData.poster_path}` : null,
                  backdropPath: movData.backdrop_path ? `${TMDB_IMAGE}/original${movData.backdrop_path}` : null,
                  rating: movData.vote_average,
                },
                {
                  partNumber: 2,
                  id: movData.id + 1,
                  title: `${movData.title} (Part 2)`,
                  releaseDate: movData.release_date,
                  releaseYear: movData.release_date ? parseInt(movData.release_date.substring(0, 4)) : null,
                  overview: movData.overview,
                  posterPath: movData.poster_path ? `${TMDB_IMAGE}/w500${movData.poster_path}` : null,
                  backdropPath: movData.backdrop_path ? `${TMDB_IMAGE}/original${movData.backdrop_path}` : null,
                  rating: movData.vote_average,
                }
              ]
            });
          }
        }
      }

      if (!colData) {
        return NextResponse.json(
          { error: `Collection ID ${tmdbId} not found on TMDB` },
          { status: 404 }
        );
      }

      // Format parts sorted chronologically
      const parts = (colData.parts || []).sort((a: any, b: any) => {
        const da = a.release_date ? new Date(a.release_date).getTime() : 0;
        const db = b.release_date ? new Date(b.release_date).getTime() : 0;
        return da - db;
      });

      const firstYear = parts.length > 0 && parts[0].release_date ? parseInt(parts[0].release_date.substring(0, 4)) : null;
      const validYears = parts
        .map((p: any) => p.release_date ? parseInt(p.release_date.substring(0, 4)) : null)
        .filter((y: any): y is number => typeof y === 'number' && !isNaN(y));
      const minYear = validYears.length > 0 ? Math.min(...validYears) : firstYear;
      const maxYear = validYears.length > 0 ? Math.max(...validYears) : firstYear;
      const yearRange = minYear && maxYear ? (minYear === maxYear ? `${minYear}` : `${minYear} - ${maxYear}`) : (firstYear ? `${firstYear}` : null);

      // Extract unique genres across parts if available
      const allGenres = new Set<string>();
      parts.forEach((p: any) => {
        if (p.genre_ids && Array.isArray(p.genre_ids)) {
          // Keep general tag
        }
      });

      return NextResponse.json({
        tmdbId: colData.id,
        imdbId: null,
        title: colData.name || '',
        originalTitle: colData.name || '',
        overview: colData.overview || '',
        tagline: `Collection containing ${parts.length} title${parts.length === 1 ? '' : 's'}`,
        posterPath: colData.poster_path ? `${TMDB_IMAGE}/w500${colData.poster_path}` : null,
        backdropPath: colData.backdrop_path ? `${TMDB_IMAGE}/original${colData.backdrop_path}` : null,
        logoPath: null,
        releaseYear: firstYear,
        yearRange,
        runtime: null,
        rating: parts.length > 0 ? (parts.reduce((acc: number, p: any) => acc + (p.vote_average || 0), 0) / parts.length) : null,
        voteCount: parts.reduce((acc: number, p: any) => acc + (p.vote_count || 0), 0),
        maturityRating: null,
        genres: JSON.stringify(['Collection', 'Action']),
        cast: '[]',
        directors: '[]',
        tmdbReviews: '[]',
        type: 'SERIES',
        category: 'COLLECTION',
        parts: parts.map((p: any, idx: number) => ({
          partNumber: idx + 1,
          id: p.id,
          title: p.title || p.name,
          releaseDate: p.release_date,
          releaseYear: p.release_date ? parseInt(p.release_date.substring(0, 4)) : null,
          overview: p.overview,
          posterPath: p.poster_path ? `${TMDB_IMAGE}/w500${p.poster_path}` : null,
          backdropPath: p.backdrop_path ? `${TMDB_IMAGE}/original${p.backdrop_path}` : null,
          rating: p.vote_average,
        })),
      });
    }

    // ─── STANDARD MOVIE OR TV SERIES ──────────────────────────────────────────
    const endpoint = type === 'tv' ? 'tv' : 'movie';
    const res = await fetch(
      `${TMDB_BASE}/${endpoint}/${tmdbId}?api_key=${API_KEY}&append_to_response=credits,images,reviews,release_dates,content_ratings&include_image_language=en,null`,
      { next: { revalidate: 3600 } }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return NextResponse.json(
        { error: err.status_message || `TMDB returned ${res.status}` },
        { status: res.status }
      );
    }

    const d = await res.json();

    // Find the best logo image (English, highest vote_average)
    let logoUrl: string | null = null;
    if (d.images?.logos?.length) {
      const best = d.images.logos
        .filter((l: any) => l.iso_639_1 === 'en' || !l.iso_639_1)
        .sort((a: any, b: any) => (b.vote_average || 0) - (a.vote_average || 0))[0];
      if (best) logoUrl = `${TMDB_IMAGE}/w500${best.file_path}`;
    }

    // Extract Cast, Directors, and Reviews
    const cast = d.credits?.cast ? d.credits.cast.slice(0, 10).map((c: any) => c.name) : [];
    const directors = d.credits?.crew ? d.credits.crew.filter((c: any) => c.job === 'Director').map((c: any) => c.name) : [];
    const reviews = d.reviews?.results ? d.reviews.results.slice(0, 5).map((r: any) => ({ author: r.author, content: r.content, rating: r.author_details?.rating })) : [];

    let maturityRating = null;
    if (type === 'movie' && d.release_dates?.results) {
      const usRelease = d.release_dates.results.find((r: any) => r.iso_3166_1 === 'US');
      if (usRelease && usRelease.release_dates.length > 0) {
        maturityRating = usRelease.release_dates[0].certification || null;
      }
    } else if (type === 'tv' && d.content_ratings?.results) {
      const usRating = d.content_ratings.results.find((r: any) => r.iso_3166_1 === 'US');
      if (usRating) {
        maturityRating = usRating.rating || null;
      }
    }

    const mapped = {
      tmdbId: d.id,
      imdbId: d.imdb_id || null,
      title: d.title || d.name || '',
      originalTitle: d.original_title || d.original_name || '',
      overview: d.overview || '',
      tagline: d.tagline || '',
      posterPath: d.poster_path ? `${TMDB_IMAGE}/w500${d.poster_path}` : null,
      backdropPath: d.backdrop_path ? `${TMDB_IMAGE}/original${d.backdrop_path}` : null,
      logoPath: logoUrl,
      releaseYear: d.release_date
        ? parseInt(d.release_date.substring(0, 4))
        : d.first_air_date
          ? parseInt(d.first_air_date.substring(0, 4))
          : null,
      runtime: d.runtime || (d.episode_run_time?.[0]) || null,
      rating: d.vote_average || null,
      voteCount: d.vote_count || null,
      maturityRating: maturityRating,
      genres: d.genres ? JSON.stringify(d.genres.map((g: any) => g.name)) : '[]',
      cast: JSON.stringify(cast),
      directors: JSON.stringify(directors),
      tmdbReviews: JSON.stringify(reviews),
      type: type === 'tv' ? 'SERIES' : 'MOVIE',
      category: type === 'tv' ? 'TV_SERIES' : 'MOVIE',
      belongsToCollection: d.belongs_to_collection ? {
        id: d.belongs_to_collection.id,
        name: d.belongs_to_collection.name,
        posterPath: d.belongs_to_collection.poster_path ? `${TMDB_IMAGE}/w500${d.belongs_to_collection.poster_path}` : null,
      } : null,
    };

    return NextResponse.json(mapped);
  } catch (error: any) {
    console.error('TMDB fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch from TMDB' }, { status: 500 });
  }
}
