import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { cleanMediaTitle } from '@/lib/mediaTitleCleaner';
import { evaluateCandidates, TMDBMatchCandidate } from '@/services/tmdbMatcherService';

export const dynamic = 'force-dynamic';
const prisma = new PrismaClient();

const TMDB_BASE = 'https://api.tmdb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p';

export async function POST(req: Request) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'TMDB_API_KEY environment variable is not configured' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const items = body.items || [];

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ results: [] });
    }

    const results = await Promise.all(
      items.map(async (item: any) => {
        const { cleanedTitle, extractedYear, detectedType } = cleanMediaTitle(item.title);
        const targetType: 'MOVIE' | 'SERIES' = detectedType || (item.type === 'SERIES' ? 'SERIES' : 'MOVIE');
        const targetYear = extractedYear || item.releaseYear || null;

        const endpoint = targetType === 'SERIES' ? '/search/tv' : '/search/movie';
        let rawCandidates: Omit<TMDBMatchCandidate, 'score'>[] = [];

        try {
          const tmdbRes = await fetch(
            `${TMDB_BASE}${endpoint}?api_key=${apiKey}&query=${encodeURIComponent(cleanedTitle)}&include_adult=false`,
            { next: { revalidate: 3600 } }
          );

          if (tmdbRes.ok) {
            const data = await tmdbRes.json();
            rawCandidates = (data.results || []).slice(0, 10).map((r: any) => ({
              id: r.id,
              title: r.title || r.name || '',
              releaseDate: r.release_date || r.first_air_date || null,
              posterPath: r.poster_path ? `${TMDB_IMAGE}/w500${r.poster_path}` : null,
              backdropPath: r.backdrop_path ? `${TMDB_IMAGE}/original${r.backdrop_path}` : null,
              overview: r.overview || '',
              mediaType: targetType,
              voteAverage: r.vote_average || 0,
              voteCount: r.vote_count || 0
            }));
          }
        } catch (fetchErr) {
          console.warn(`TMDB search failed for "${cleanedTitle}":`, fetchErr);
        }

        const evaluation = evaluateCandidates(rawCandidates, {
          title: cleanedTitle,
          year: targetYear,
          type: targetType
        });

        let existingCollision: { id: string; title: string; posterPath: string | null } | null = null;
        if (evaluation.bestMatch) {
          try {
            const existing = await prisma.media.findUnique({
              where: { tmdbId: evaluation.bestMatch.id },
              select: { id: true, title: true, posterPath: true }
            });
            if (existing && existing.id !== item.id) {
              existingCollision = existing;
            }
          } catch (e) {
            // Ignore collision check failure
          }
        }

        return {
          mediaId: item.id,
          rawTitle: item.title,
          cleanedTitle,
          detectedType: targetType,
          extractedYear: targetYear,
          evaluation,
          existingCollision
        };
      })
    );

    return NextResponse.json({ results });
  } catch (err: any) {
    console.error('Failed to evaluate TMDB matches:', err);
    return NextResponse.json({ error: 'Failed to evaluate matches', details: err.message }, { status: 500 });
  }
}
