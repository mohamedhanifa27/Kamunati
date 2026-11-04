export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getHeroBannerConfig, HeroPageKey } from '@/lib/heroBannerConfig';

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category'); // MOVIE, TV_SERIES, ANIME, COLLECTION, or null (home)
    const pageParam = searchParams.get('page');

    const config = await getHeroBannerConfig(prisma);

    // Determine page key
    let pageKey: HeroPageKey = 'home';
    if (pageParam && ['home', 'movies', 'series', 'anime', 'collection'].includes(pageParam)) {
      pageKey = pageParam as HeroPageKey;
    } else if (category === 'MOVIE') pageKey = 'movies';
    else if (category === 'TV_SERIES') pageKey = 'series';
    else if (category === 'ANIME') pageKey = 'anime';
    else if (category === 'COLLECTION') pageKey = 'collection';

    const isPageEnabled = config.enabledPages[pageKey] ?? true;
    const isHeroVisible = config.isEnabled && isPageEnabled;

    if (!isHeroVisible) {
      return NextResponse.json({
        isEnabled: false,
        heroMediaList: [],
        heroMedia: null,
      });
    }

    let candidates: any[] = [];
    const pinnedIds = config.pageBanners?.[pageKey] || [];

    // 1. Fetch specifically assigned hero banners for this page (in configured order)
    if (pinnedIds.length > 0) {
      const found = await prisma.media.findMany({
        where: {
          id: { in: pinnedIds },
          isPublished: true,
        },
      });
      const map = new Map(found.map(m => [m.id, m]));
      candidates = pinnedIds.map(id => map.get(id)).filter(Boolean);
    }

    // 2. If no banners configured for this page, smart auto-select top featured matching titles (up to 4)
    if (candidates.length === 0) {
      const categoryFilter = category && category !== 'ALL' ? { category } : {};

      // A. Featured titles with logos
      const featuredWithLogos = await prisma.media.findMany({
        where: {
          isPublished: true,
          isFeatured: true,
          logoPath: { not: null },
          NOT: [{ logoPath: '' }],
          ...categoryFilter,
        },
        orderBy: { updatedAt: 'desc' },
        take: 4,
      });

      candidates.push(...featuredWithLogos);

      // B. If still need more, add any published with logos
      if (candidates.length < 3) {
        const existingIds = new Set(candidates.map(c => c.id));
        const moreWithLogos = await prisma.media.findMany({
          where: {
            id: { notIn: Array.from(existingIds) },
            isPublished: true,
            logoPath: { not: null },
            NOT: [{ logoPath: '' }],
            ...categoryFilter,
          },
          orderBy: { createdAt: 'desc' },
          take: 3 - candidates.length,
        });
        candidates.push(...moreWithLogos);
      }

      // C. General fallback
      if (candidates.length === 0) {
        const generalFallback = await prisma.media.findMany({
          where: {
            isPublished: true,
            ...categoryFilter,
          },
          orderBy: { createdAt: 'desc' },
          take: 3,
        });
        candidates.push(...generalFallback);
      }
    }

    if (candidates.length === 0) {
      return NextResponse.json({
        isEnabled: false,
        heroMediaList: [],
        heroMedia: null,
      });
    }

    const heroMediaList = candidates.map(candidate => ({
      mediaId: candidate.id,
      title: candidate.title,
      overview: candidate.overview || '',
      backdropUrl: candidate.backdropPath || candidate.posterPath || '/logo.svg',
      logoUrl: candidate.logoPath || null,
      category: candidate.category || candidate.type || 'MOVIE',
      releaseYear: candidate.releaseYear,
    }));

    return NextResponse.json({
      isEnabled: true,
      heroMediaList,
      heroMedia: heroMediaList[0] || null, // backwards compatibility
    });
  } catch (err: any) {
    console.error('GET /api/hero-banner error:', err);
    return NextResponse.json({ error: 'Failed to resolve hero banner' }, { status: 500 });
  }
}
