export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireAdminSession } from '@/lib/authGuard';
import { getHeroBannerConfig, saveHeroBannerConfig, HeroPageKey } from '@/lib/heroBannerConfig';

const prisma = new PrismaClient();

const ALL_PAGES: HeroPageKey[] = ['home', 'movies', 'series', 'anime', 'collection'];

export async function GET() {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const config = await getHeroBannerConfig(prisma);

    // Collect all media IDs referenced across all page banners
    const allReferencedIds = new Set<string>();
    ALL_PAGES.forEach(page => {
      (config.pageBanners[page] || []).forEach(id => allReferencedIds.add(id));
    });

    const referencedMedia = allReferencedIds.size > 0 
      ? await prisma.media.findMany({
          where: { id: { in: Array.from(allReferencedIds) } },
          select: {
            id: true,
            title: true,
            posterPath: true,
            backdropPath: true,
            logoPath: true,
            category: true,
            releaseYear: true,
          },
        })
      : [];

    const mediaMap = new Map(referencedMedia.map(m => [m.id, m]));

    // Construct ordered bannersByPage
    const bannersByPage: Record<HeroPageKey, any[]> = {
      home: (config.pageBanners.home || []).map(id => mediaMap.get(id)).filter(Boolean),
      movies: (config.pageBanners.movies || []).map(id => mediaMap.get(id)).filter(Boolean),
      series: (config.pageBanners.series || []).map(id => mediaMap.get(id)).filter(Boolean),
      anime: (config.pageBanners.anime || []).map(id => mediaMap.get(id)).filter(Boolean),
      collection: (config.pageBanners.collection || []).map(id => mediaMap.get(id)).filter(Boolean),
    };

    // Available media for the picker (latest 60 published)
    const availableMedia = await prisma.media.findMany({
      where: { isPublished: true },
      select: {
        id: true,
        title: true,
        posterPath: true,
        backdropPath: true,
        logoPath: true,
        category: true,
        releaseYear: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });

    return NextResponse.json({
      config,
      bannersByPage,
      availableMedia,
    });
  } catch (err: any) {
    console.error('GET /api/admin/hero-banner error:', err);
    return NextResponse.json({ error: 'Failed to fetch hero banner config' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const config = await getHeroBannerConfig(prisma);

    // 1. Global toggles
    if (body.action === 'REMOVE') {
      const updated = await saveHeroBannerConfig(prisma, { isEnabled: false });
      return NextResponse.json({ success: true, config: updated, message: 'Hero banner removed globally' });
    }

    if (body.action === 'KEEP') {
      const updated = await saveHeroBannerConfig(prisma, { isEnabled: true });
      return NextResponse.json({ success: true, config: updated, message: 'Hero banner restored globally' });
    }

    // 2. Add hero banner to specific page
    if (body.action === 'ADD_PAGE_BANNER' && body.page && body.mediaId) {
      const pageKey = body.page as HeroPageKey;
      const currentList = config.pageBanners[pageKey] || [];
      if (!currentList.includes(body.mediaId)) {
        const nextList = [...currentList, body.mediaId];
        const updated = await saveHeroBannerConfig(prisma, {
          isEnabled: true,
          pageBanners: {
            ...config.pageBanners,
            [pageKey]: nextList,
          },
        });
        await prisma.media.update({
          where: { id: body.mediaId },
          data: { isFeatured: true },
        }).catch(() => {});
        return NextResponse.json({ success: true, config: updated, message: `Added to ${pageKey} hero banners` });
      }
      return NextResponse.json({ success: true, config, message: 'Already in banner' });
    }

    // 3. Remove hero banner from specific page
    if (body.action === 'REMOVE_PAGE_BANNER' && body.page && body.mediaId) {
      const pageKey = body.page as HeroPageKey;
      const currentList = config.pageBanners[pageKey] || [];
      const nextList = currentList.filter(id => id !== body.mediaId);
      const updated = await saveHeroBannerConfig(prisma, {
        pageBanners: {
          ...config.pageBanners,
          [pageKey]: nextList,
        },
      });
      return NextResponse.json({ success: true, config: updated, message: `Removed from ${pageKey} hero banners` });
    }

    // 4. Reorder banners for a page
    if (body.action === 'REORDER_PAGE_BANNERS' && body.page && Array.isArray(body.mediaIds)) {
      const pageKey = body.page as HeroPageKey;
      const updated = await saveHeroBannerConfig(prisma, {
        pageBanners: {
          ...config.pageBanners,
          [pageKey]: body.mediaIds,
        },
      });
      return NextResponse.json({ success: true, config: updated, message: `${pageKey} banners reordered` });
    }

    // 5. Toggle page visibility
    if (body.action === 'TOGGLE_PAGE' && body.page) {
      const pageKey = body.page as HeroPageKey;
      const currentEnabled = config.enabledPages[pageKey] ?? true;
      const updated = await saveHeroBannerConfig(prisma, {
        enabledPages: {
          ...config.enabledPages,
          [pageKey]: !currentEnabled,
        },
      });
      return NextResponse.json({ success: true, config: updated });
    }

    // 6. Legacy PIN / UNPIN actions
    if (body.action === 'PIN' && body.mediaId) {
      const pageKey: HeroPageKey = (body.page || 'home') as HeroPageKey;
      const currentList = config.pageBanners[pageKey] || [];
      const nextList = currentList.includes(body.mediaId) ? currentList : [body.mediaId, ...currentList];
      const updated = await saveHeroBannerConfig(prisma, {
        isEnabled: true,
        pinnedMediaId: body.mediaId,
        pageBanners: {
          ...config.pageBanners,
          [pageKey]: nextList,
        },
      });
      await prisma.media.update({
        where: { id: body.mediaId },
        data: { isFeatured: true },
      }).catch(() => {});
      return NextResponse.json({ success: true, config: updated, message: 'Hero banner media pinned' });
    }

    if (body.action === 'UNPIN') {
      const pageKey: HeroPageKey = (body.page || 'home') as HeroPageKey;
      const currentList = config.pageBanners[pageKey] || [];
      const nextList = body.mediaId ? currentList.filter(id => id !== body.mediaId) : [];
      const updated = await saveHeroBannerConfig(prisma, {
        pinnedMediaId: null,
        pageBanners: {
          ...config.pageBanners,
          [pageKey]: nextList,
        },
      });
      return NextResponse.json({ success: true, config: updated, message: 'Hero banner unpinned' });
    }

    // 7. Direct / General Fallback
    const updated = await saveHeroBannerConfig(prisma, {
      isEnabled: body.isEnabled,
      pinnedMediaId: body.pinnedMediaId,
      pageBanners: body.pageBanners,
      enabledPages: body.enabledPages,
    });

    return NextResponse.json({ success: true, config: updated });
  } catch (err: any) {
    console.error('PATCH /api/admin/hero-banner error:', err);
    return NextResponse.json({ error: 'Failed to update hero banner config' }, { status: 500 });
  }
}
