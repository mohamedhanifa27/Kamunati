'use client';

import React from 'react';
import useSWR from 'swr';
import HeroBanner from './HeroBanner';
import MediaRow from './MediaRow';
import ContinueWatchingRow from '../user/ContinueWatchingRow';
import dynamic from 'next/dynamic';

const RibbonFieldBackground = dynamic(
  () => import('../../shaders/ribbon-field/RibbonFieldBackground').then(mod => mod.RibbonFieldBackground),
  { ssr: false }
);

import '../../shaders/threeui.css';

const fetcher = (url: string) => fetch(url).then((res) => res.json());

interface BrowsePageProps {
  category?: 'MOVIE' | 'TV_SERIES' | 'ANIME' | 'COLLECTION';
  title?: string;
  emptyMessage?: string;
  showContinueWatching?: boolean;
  showMyList?: boolean;
}

export default function BrowsePage({ 
  category, 
  title, 
  emptyMessage = "No titles found.",
  showContinueWatching = true,
  showMyList = true
}: BrowsePageProps) {
  // Use the API endpoint with category filter if provided
  const mediaUrl = category ? `/api/media?category=${category}` : '/api/media';
  const rowsUrl = category ? `/api/landing/rows?category=${category}` : '/api/landing/rows';
  const heroUrl = category ? `/api/hero-banner?category=${category}` : '/api/hero-banner';
  
  const { data: mediaList } = useSWR(mediaUrl, fetcher);
  const { data: landingRows } = useSWR(rowsUrl, fetcher);
  const { data: heroData } = useSWR(heroUrl, fetcher);
  const { data: progressData } = useSWR('/api/user/progress', fetcher);
  const { data: watchlistData } = useSWR('/api/user/watchlist', fetcher);

  const isLoading = !mediaList && !landingRows;

  const mapMediaItem = (m: any) => {
    let ambientPalette;
    try {
      if (typeof m.ambientPalette === 'string') ambientPalette = JSON.parse(m.ambientPalette);
      else ambientPalette = m.ambientPalette;
    } catch (e) {}
    
    return {
      id: m.id || m.media?.id, // support both raw media and nested items
      title: m.title || m.media?.title,
      posterUrl: m.posterUrl || m.posterPath || m.media?.posterPath || m.media?.posterUrl || m.backdropPath || m.media?.backdropPath || '/logo.svg',
      backdropUrl: m.backdropUrl || m.backdropPath || m.media?.backdropPath || m.media?.backdropUrl || m.posterPath || m.posterUrl || '/logo.svg',
      qualityBadge: m.infoHash || m.media?.infoHash ? 'HD' : undefined,
      overview: m.overview || m.media?.overview,
      logoUrl: m.logoPath || m.media?.logoPath || m.logoUrl || null,
      hoverBannerUrl: m.hoverBannerKey || m.media?.hoverBannerKey,
      hoverClipUrl: m.hoverClipKey || m.media?.hoverClipKey,
      hoverTagline: m.hoverTagline || m.media?.hoverTagline,
      ambientPalette: ambientPalette || (m.media?.ambientPalette ? JSON.parse(m.media.ambientPalette) : undefined),
      category: m.category || m.media?.category,
      releaseYear: m.releaseYear || m.media?.releaseYear,
      yearRange: m.yearRange || m.media?.yearRange,
      rating: m.rating || m.media?.rating,
      runtime: m.runtime || m.media?.runtime,
    };
  };

  const safeProgressData = Array.isArray(progressData) ? progressData : [];
  const continueWatching = safeProgressData.map((item: any) => ({
    id: item.id,
    mediaId: item.mediaId,
    title: item.media.title,
    posterUrl: item.media.backdropPath || item.media.posterPath,
    progressPercent: (item.timestampSec / 120) * 100, 
    timestampSec: item.timestampSec,
    ambientPalette: item.media.ambientPalette ? JSON.parse(item.media.ambientPalette) : undefined
  }));

  const safeWatchlistData = Array.isArray(watchlistData) ? watchlistData : [];
  const myListMapped = safeWatchlistData.map(mapMediaItem);

  const safeMediaList = Array.isArray(mediaList) ? mediaList : [];
  const trendingMovies = safeMediaList.map(mapMediaItem);

  // Check if admin has enabled or removed the hero banner
  const isHeroBannerAllowed = heroData?.isEnabled !== false;

  // Candidate fallback
  const candidate = safeMediaList.find((m: any) => m.isFeatured && m.logoPath) 
    || safeMediaList.find((m: any) => m.logoPath && m.logoPath.trim().length > 0) 
    || safeMediaList[0];

  const fallbackFeatured = candidate ? {
    mediaId: candidate.id,
    title: candidate.title,
    overview: candidate.overview,
    backdropUrl: candidate.backdropPath || candidate.posterPath || '/logo.svg',
    logoUrl: candidate.logoPath || candidate.logoUrl || null,
  } : null;

  const heroMediaList = isHeroBannerAllowed
    ? (heroData?.heroMediaList && heroData.heroMediaList.length > 0
        ? heroData.heroMediaList
        : (heroData?.heroMedia ? [heroData.heroMedia] : (fallbackFeatured ? [fallbackFeatured] : [])))
    : [];

  const hasHero = heroMediaList.length > 0;

  if (isLoading) {
    return <div className="min-h-screen bg-bg animate-pulse flex items-center justify-center text-text-muted">Loading...</div>;
  }

  return (
    <div className="min-h-screen overflow-x-hidden pt-0 relative bg-transparent">
      <div className="fixed inset-0 z-0 pointer-events-none opacity-30 mix-blend-screen">
        <RibbonFieldBackground hue={260} saturation={1.5} speed={0.5} />
      </div>
      <div className="relative z-10">
        {hasHero ? (
          <HeroBanner items={heroMediaList} />
        ) : (
          <div className="pt-28 pb-8 px-8 md:px-16">
            <h1 className="text-3xl md:text-4xl font-heading font-bold mb-2 text-white">{title || 'Kamunati'}</h1>
            <p className="text-white/40 text-sm">{emptyMessage}</p>
          </div>
        )}
        
        <div className={`relative z-10 space-y-8 ${hasHero ? 'pb-24 -mt-32' : 'pb-24 pt-4'}`}>
          
          {title && hasHero && (
            <div className="px-8 md:px-16 pt-4 pb-2">
              <h2 className="text-3xl font-heading font-bold text-text drop-shadow-md">{title}</h2>
            </div>
          )}

          {showContinueWatching && continueWatching.length > 0 && (
            <ContinueWatchingRow items={continueWatching} />
          )}

          {showMyList && myListMapped.length > 0 && (
            <MediaRow title="My Watchlist" items={myListMapped} />
          )}

          {landingRows && landingRows.length > 0 ? (
            landingRows.map((row: any) => (
              <MediaRow 
                key={row.id} 
                title={row.title} 
                items={row.items.map(mapMediaItem)} 
              />
            ))
          ) : (
            trendingMovies.length > 0 && (
              <MediaRow title={category ? `${category.replace('_', ' ')} Titles` : "Trending Media"} items={trendingMovies} />
            )
          )}
        </div>
      </div>
    </div>
  );
}
