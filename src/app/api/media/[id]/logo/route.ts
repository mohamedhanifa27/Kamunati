export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const TMDB_BASE = 'https://api.tmdb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p';
const API_KEY = process.env.TMDB_API_KEY || '2dca580c2a14b55200e784d157207b4d';

function cleanTitle(raw: string) {
  let t = raw
    .replace(/^www\s*\d*(?:TamilMV|TamilBlasters|1TamilMV)[^-\n]*-\s*/i, '')
    .replace(/^\[[^\]]*\]\s*/, '')
    .replace(/\s*\[.*$/, '')
    .replace(/\s*\(\d{4}\).*$/, '')
    .replace(/\s*(?:S\d+|EP\s*\d+|TRUE|HQ|HDRip|WEB-DL|PreDVDRip|DVDRip|BDRip|Tamil|Telugu|Hindi|Malayalam|Kannada).*/i, '')
    .trim();
  if (t.includes(' - ')) {
    const parts = t.split(' - ');
    t = parts[parts.length - 1].trim();
  }
  return t;
}

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const params = await props.params;
    const mediaId = params.id;

    const media = await prisma.media.findUnique({
      where: { id: mediaId },
      select: { id: true, title: true, logoPath: true, tmdbId: true, type: true }
    });

    if (!media) {
      return NextResponse.json({ error: 'Media not found' }, { status: 404 });
    }

    if (media.logoPath && media.logoPath.trim().length > 0) {
      return NextResponse.json({ logoUrl: media.logoPath });
    }

    // Attempt to discover logo from TMDB
    let resolvedTmdbId = media.tmdbId;
    const endpoint = media.type === 'SERIES' ? 'tv' : 'movie';

    if (!resolvedTmdbId) {
      const cleaned = cleanTitle(media.title);
      const searchRes = await fetch(
        `${TMDB_BASE}/search/${endpoint}?query=${encodeURIComponent(cleaned)}&api_key=${API_KEY}`,
        { next: { revalidate: 3600 } }
      );
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData.results && searchData.results.length > 0) {
          resolvedTmdbId = searchData.results[0].id;
        }
      }
    }

    if (resolvedTmdbId) {
      const imgRes = await fetch(
        `${TMDB_BASE}/${endpoint}/${resolvedTmdbId}/images?api_key=${API_KEY}`,
        { next: { revalidate: 3600 } }
      );
      if (imgRes.ok) {
        const imgData = await imgRes.json();
        const bestLogo = imgData.logos
          ?.filter((l: any) => l.iso_639_1 === 'en' || !l.iso_639_1)
          .sort((a: any, b: any) => (b.vote_average || 0) - (a.vote_average || 0))[0];

        if (bestLogo) {
          const logoUrl = `${TMDB_IMAGE}/w500${bestLogo.file_path}`;
          // Persist to database so subsequent requests are instant
          await prisma.media.update({
            where: { id: mediaId },
            data: {
              logoPath: logoUrl,
              tmdbId: resolvedTmdbId,
            }
          });
          return NextResponse.json({ logoUrl });
        }
      }
    }

    return NextResponse.json({ logoUrl: null });
  } catch (err: any) {
    console.error('GET /api/media/[id]/logo error:', err);
    return NextResponse.json({ error: 'Failed to resolve logo' }, { status: 500 });
  }
}
