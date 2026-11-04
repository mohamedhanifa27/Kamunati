// [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT]
export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireAdminSession } from '@/lib/authGuard';

const prisma = new PrismaClient();
const TMDB_BASE = 'https://api.tmdb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p';
const API_KEY = process.env.TMDB_API_KEY || '2dca580c2a14b55200e784d157207b4d';

export async function POST(req: Request) {
  // [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT] Admin authorization guard
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

    // 1. Try proxying to backend Fastify server first if available
    try {
      const endpoint = body.tmdbId ? '/api/v1/admin/media/import-tmdb' : '/api/v1/admin/media';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);

      const res = await fetch(`${apiUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
      }
    } catch {
      // Fastify backend offline or slow; fall through to direct Prisma handler
    }

    // 2. Direct Prisma Handler
    if (body.tmdbId) {
      const tmdbId = parseInt(body.tmdbId);
      const isCollection = body.type === 'COLLECTION' || body.category === 'COLLECTION';
      const isTv = body.type === 'SERIES' || body.category === 'TV_SERIES';

      // Check if media with this tmdbId already exists
      const existing = await prisma.media.findUnique({
        where: { tmdbId },
      });
      if (existing) {
        return NextResponse.json(existing, { status: 200 });
      }

      // ─── Direct TMDB Fetch for Collection ───
      if (isCollection) {
        let colData: any = null;
        const colRes = await fetch(`${TMDB_BASE}/collection/${tmdbId}?api_key=${API_KEY}`);
        if (colRes.ok) {
          colData = await colRes.json();
        } else {
          // Check if movie ID was provided
          const movRes = await fetch(`${TMDB_BASE}/movie/${tmdbId}?api_key=${API_KEY}`);
          if (movRes.ok) {
            const mov = await movRes.json();
            if (mov.belongs_to_collection?.id) {
              const pCol = await fetch(`${TMDB_BASE}/collection/${mov.belongs_to_collection.id}?api_key=${API_KEY}`);
              if (pCol.ok) colData = await pCol.json();
            }
          }
        }

        const title = colData?.name || `Collection ${tmdbId}`;
        const slug = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + tmdbId).replace(/^-|-$/g, '');
        const parts = (colData?.parts || []).sort((a: any, b: any) => {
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

        const createdMedia = await prisma.$transaction(async (tx) => {
          const media = await tx.media.create({
            data: {
              tmdbId,
              title,
              originalTitle: colData?.name || title,
              type: 'SERIES',
              category: 'COLLECTION',
              slug,
              overview: colData?.overview || '',
              tagline: `Collection containing ${parts.length} title${parts.length === 1 ? '' : 's'}`,
              posterPath: colData?.poster_path ? `${TMDB_IMAGE}/w500${colData.poster_path}` : null,
              backdropPath: colData?.backdrop_path ? `${TMDB_IMAGE}/original${colData.backdrop_path}` : null,
              releaseYear: firstYear,
              yearRange,
              isPublished: body.isPublished ?? false,
              genres: JSON.stringify(['Collection']),
            },
          });

          if (parts.length > 0) {
            const season = await tx.season.create({
              data: {
                mediaId: media.id,
                seasonNumber: 1,
                name: 'Collection Movies',
                overview: `Individual titles in ${title}`,
                posterPath: colData?.poster_path ? `${TMDB_IMAGE}/w500${colData.poster_path}` : null,
              },
            });

            const episodesData = parts.map((part: any, idx: number) => ({
              seasonId: season.id,
              episodeNumber: idx + 1,
              title: part.title || part.name || `Part ${idx + 1}`,
              overview: part.overview || '',
              stillPath: part.backdrop_path ? `${TMDB_IMAGE}/original${part.backdrop_path}` : (part.poster_path ? `${TMDB_IMAGE}/w500${part.poster_path}` : null),
              airDate: part.release_date ? new Date(part.release_date) : null,
            }));

            await tx.episode.createMany({
              data: episodesData,
            });
          }

          return media;
        });

        return NextResponse.json(createdMedia, { status: 201 });
      }

      // ─── Direct TMDB Fetch for Movie or TV ───
      const endpoint = isTv ? 'tv' : 'movie';
      const tmdbRes = await fetch(`${TMDB_BASE}/${endpoint}/${tmdbId}?api_key=${API_KEY}`);
      if (!tmdbRes.ok) {
        return NextResponse.json({ error: `TMDB item ${tmdbId} not found` }, { status: 404 });
      }
      const d = await tmdbRes.json();
      const title = d.title || d.name || `Title ${tmdbId}`;
      const slug = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + tmdbId).replace(/^-|-$/g, '');
      const releaseDate = d.release_date || d.first_air_date;
      const releaseYear = releaseDate ? parseInt(releaseDate.substring(0, 4)) : null;

      const created = await prisma.media.create({
        data: {
          tmdbId,
          imdbId: d.imdb_id || null,
          title,
          originalTitle: d.original_title || d.original_name || title,
          type: isTv ? 'SERIES' : 'MOVIE',
          category: isTv ? 'TV_SERIES' : 'MOVIE',
          slug,
          overview: d.overview || null,
          tagline: d.tagline || null,
          posterPath: d.poster_path ? `${TMDB_IMAGE}/w500${d.poster_path}` : null,
          backdropPath: d.backdrop_path ? `${TMDB_IMAGE}/original${d.backdrop_path}` : null,
          releaseYear,
          runtime: d.runtime || (d.episode_run_time?.[0]) || null,
          rating: d.vote_average || null,
          voteCount: d.vote_count || null,
          genres: JSON.stringify((d.genres || []).map((g: any) => g.name)),
          isPublished: body.isPublished ?? false,
        },
      });

      return NextResponse.json(created, { status: 201 });
    }

    // Manual creation without tmdbId
    const { title, slug, type, category } = body;
    if (!title) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }
    const safeSlug = slug || (title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now()).replace(/^-|-$/g, '');
    const created = await prisma.media.create({
      data: {
        title,
        slug: safeSlug,
        type: type || 'MOVIE',
        category: category || (type === 'SERIES' ? 'TV_SERIES' : 'MOVIE'),
        isPublished: body.isPublished ?? false,
        genres: JSON.stringify(body.genres || []),
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    console.error('Admin media create error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
