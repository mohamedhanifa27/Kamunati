import { PrismaClient } from '@prisma/client';

export type HeroPageKey = 'home' | 'movies' | 'series' | 'anime' | 'collection';

export interface HeroBannerConfig {
  isEnabled: boolean;
  pinnedMediaId: string | null; // legacy fallback
  pageBanners: {
    home: string[];
    movies: string[];
    series: string[];
    anime: string[];
    collection: string[];
  };
  enabledPages: {
    home: boolean;
    movies: boolean;
    series: boolean;
    anime: boolean;
    collection: boolean;
  };
}

export const DEFAULT_HERO_CONFIG: HeroBannerConfig = {
  isEnabled: true,
  pinnedMediaId: null,
  pageBanners: {
    home: [],
    movies: [],
    series: [],
    anime: [],
    collection: [],
  },
  enabledPages: {
    home: true,
    movies: true,
    series: true,
    anime: true,
    collection: true,
  },
};

const CONFIG_ROW_ID = 'hero_banner_config';

export async function getHeroBannerConfig(prisma: PrismaClient): Promise<HeroBannerConfig> {
  try {
    const row = await prisma.landingRow.findUnique({
      where: { id: CONFIG_ROW_ID },
    });

    if (!row) {
      return DEFAULT_HERO_CONFIG;
    }

    let parsedCustom: any = {};
    try {
      if (row.customMediaIds) {
        parsedCustom = JSON.parse(row.customMediaIds);
      }
    } catch {}

    const legacyPinned = parsedCustom.pinnedMediaId || null;

    // Resolve per-page banners array
    const rawPageBanners = parsedCustom.pageBanners || {};
    const pageBanners = {
      home: Array.isArray(rawPageBanners.home) 
        ? rawPageBanners.home 
        : (legacyPinned ? [legacyPinned] : []),
      movies: Array.isArray(rawPageBanners.movies) ? rawPageBanners.movies : [],
      series: Array.isArray(rawPageBanners.series) ? rawPageBanners.series : [],
      anime: Array.isArray(rawPageBanners.anime) ? rawPageBanners.anime : [],
      collection: Array.isArray(rawPageBanners.collection) ? rawPageBanners.collection : [],
    };

    return {
      isEnabled: row.isEnabled,
      pinnedMediaId: legacyPinned,
      pageBanners,
      enabledPages: {
        home: parsedCustom.enabledPages?.home ?? true,
        movies: parsedCustom.enabledPages?.movies ?? true,
        series: parsedCustom.enabledPages?.series ?? true,
        anime: parsedCustom.enabledPages?.anime ?? true,
        collection: parsedCustom.enabledPages?.collection ?? true,
      },
    };
  } catch (err) {
    console.error('getHeroBannerConfig error:', err);
    return DEFAULT_HERO_CONFIG;
  }
}

export async function saveHeroBannerConfig(
  prisma: PrismaClient,
  updates: Partial<HeroBannerConfig>
): Promise<HeroBannerConfig> {
  const current = await getHeroBannerConfig(prisma);

  const updatedPageBanners = {
    home: updates.pageBanners?.home !== undefined ? updates.pageBanners.home : current.pageBanners.home,
    movies: updates.pageBanners?.movies !== undefined ? updates.pageBanners.movies : current.pageBanners.movies,
    series: updates.pageBanners?.series !== undefined ? updates.pageBanners.series : current.pageBanners.series,
    anime: updates.pageBanners?.anime !== undefined ? updates.pageBanners.anime : current.pageBanners.anime,
    collection: updates.pageBanners?.collection !== undefined ? updates.pageBanners.collection : current.pageBanners.collection,
  };

  const updated: HeroBannerConfig = {
    isEnabled: updates.isEnabled !== undefined ? updates.isEnabled : current.isEnabled,
    pinnedMediaId: updates.pinnedMediaId !== undefined ? updates.pinnedMediaId : (updatedPageBanners.home[0] || null),
    pageBanners: updatedPageBanners,
    enabledPages: {
      ...current.enabledPages,
      ...(updates.enabledPages || {}),
    },
  };

  const customData = JSON.stringify({
    pinnedMediaId: updated.pinnedMediaId,
    pageBanners: updated.pageBanners,
    enabledPages: updated.enabledPages,
  });

  await prisma.landingRow.upsert({
    where: { id: CONFIG_ROW_ID },
    create: {
      id: CONFIG_ROW_ID,
      title: 'Hero Banner Settings',
      type: 'HERO_BANNER',
      isEnabled: updated.isEnabled,
      customMediaIds: customData,
      sortOrder: -100, // keep at top / hidden from normal row rendering
    },
    update: {
      isEnabled: updated.isEnabled,
      customMediaIds: customData,
      updatedAt: new Date(),
    },
  });

  return updated;
}
