import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { fetchDetails } from '@/services/tmdbService';
import { mergeMedia } from '@/lib/mediaMerge';

export const dynamic = 'force-dynamic';
const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { mediaId, tmdbId, type, forceMerge } = body;

    if (!mediaId || !tmdbId) {
      return NextResponse.json({ error: 'mediaId and tmdbId are required' }, { status: 400 });
    }

    const numTmdbId = parseInt(tmdbId, 10);
    if (isNaN(numTmdbId) || numTmdbId <= 0) {
      return NextResponse.json({ error: 'Valid numeric tmdbId is required' }, { status: 400 });
    }
    const mediaType: 'MOVIE' | 'SERIES' = type === 'SERIES' ? 'SERIES' : 'MOVIE';

    // 1. Check for collision with existing media record
    const existing = await prisma.media.findUnique({
      where: { tmdbId: numTmdbId }
    });

    if (existing && existing.id !== mediaId) {
      if (forceMerge) {
        // Option A: Merge unlinked media torrents into existing catalog record and delete unlinked duplicate
        const mergeResult = await mergeMedia(mediaId, existing.id, prisma);
        if (!mergeResult.success) {
          return NextResponse.json({ error: mergeResult.error || 'Merge failed' }, { status: 500 });
        }
        return NextResponse.json({
          success: true,
          merged: true,
          targetMediaId: existing.id,
          movedTorrentsCount: mergeResult.movedTorrentsCount || 0
        });
      }

      // Conflict: prompt user to merge or cancel
      return NextResponse.json({
        collision: true,
        existingMedia: {
          id: existing.id,
          title: existing.title,
          posterPath: existing.posterPath
        }
      }, { status: 409 });
    }

    // 2. Fetch full metadata from TMDB
    const details: any = await fetchDetails(numTmdbId, mediaType);
    if (!details) {
      return NextResponse.json({ error: 'Failed to fetch TMDB details' }, { status: 404 });
    }

    const title = details.title || details.name || '';
    const releaseDate = details.release_date || details.first_air_date || null;
    const releaseYear = releaseDate ? parseInt(releaseDate.substring(0, 4), 10) : null;
    const posterPath = details.poster_path ? `https://image.tmdb.org/t/p/w500${details.poster_path}` : null;
    const backdropPath = details.backdrop_path ? `https://image.tmdb.org/t/p/original${details.backdrop_path}` : null;
    const runtime = details.runtime || (details.episode_run_time ? details.episode_run_time[0] : null);
    const rating = details.vote_average || null;
    const voteCount = details.vote_count || null;
    const genres = details.genres ? JSON.stringify(details.genres.map((g: any) => g.name)) : '[]';

    const cast = details.credits?.cast
      ? JSON.stringify(details.credits.cast.slice(0, 10).map((c: any) => c.name))
      : '[]';

    const directors = details.credits?.crew
      ? JSON.stringify(details.credits.crew.filter((c: any) => c.job === 'Director').map((c: any) => c.name))
      : '[]';

    // Unique safe slug format: [slugified-title]-[tmdbId]
    const safeSlug = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + numTmdbId).replace(/^-|-$/g, '');

    const updated = await prisma.media.update({
      where: { id: mediaId },
      data: {
        tmdbId: numTmdbId,
        title,
        slug: safeSlug,
        overview: details.overview || '',
        tagline: details.tagline || null,
        posterPath,
        backdropPath,
        releaseYear,
        runtime,
        rating,
        voteCount,
        genres,
        cast,
        directors,
        type: mediaType,
        category: mediaType === 'SERIES' ? 'TV_SERIES' : 'MOVIE'
      }
    });

    return NextResponse.json({
      success: true,
      media: updated
    });
  } catch (err: any) {
    console.error('Failed to apply TMDB match:', err);
    return NextResponse.json({ error: 'Failed to apply TMDB match', details: err.message }, { status: 500 });
  }
}
