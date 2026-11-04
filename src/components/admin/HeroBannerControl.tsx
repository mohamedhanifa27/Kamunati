'use client';

import React, { useState } from 'react';
import useSWR, { mutate } from 'swr';
import { 
  Sparkles, 
  Eye, 
  EyeOff, 
  Tv, 
  Film, 
  Library, 
  Layers, 
  ExternalLink, 
  Check, 
  Search,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon
} from 'lucide-react';

const fetcher = (url: string) => fetch(url).then(res => res.json());

type HeroPageKey = 'home' | 'movies' | 'series' | 'anime' | 'collection';

interface PageMeta {
  key: HeroPageKey;
  label: string;
  route: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  defaultCategory?: string;
}

const PAGES: PageMeta[] = [
  { key: 'home', label: 'Home Page', route: '/', icon: Tv },
  { key: 'movies', label: 'Movies', route: '/movies', icon: Film, defaultCategory: 'MOVIE' },
  { key: 'series', label: 'TV Series', route: '/series', icon: Layers, defaultCategory: 'TV_SERIES' },
  { key: 'anime', label: 'Anime', route: '/anime', icon: Sparkles, defaultCategory: 'ANIME' },
  { key: 'collection', label: 'Collections', route: '/collections', icon: Library, defaultCategory: 'COLLECTION' },
];

interface HeroConfigData {
  config: {
    isEnabled: boolean;
    pageBanners: Record<HeroPageKey, string[]>;
    enabledPages: Record<HeroPageKey, boolean>;
  };
  bannersByPage: Record<HeroPageKey, Array<{
    id: string;
    title: string;
    posterPath?: string | null;
    backdropPath?: string | null;
    logoPath?: string | null;
    category?: string | null;
    releaseYear?: number | null;
  }>>;
  availableMedia: Array<{
    id: string;
    title: string;
    posterPath?: string | null;
    backdropPath?: string | null;
    logoPath?: string | null;
    category?: string | null;
    releaseYear?: number | null;
  }>;
}

export default function HeroBannerControl() {
  const { data, error, isLoading } = useSWR<HeroConfigData>('/api/admin/hero-banner', fetcher);
  const [activeTab, setActiveTab] = useState<HeroPageKey>('home');
  const [isUpdating, setIsUpdating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const config = data?.config;
  const bannersByPage = data?.bannersByPage || {
    home: [],
    movies: [],
    series: [],
    anime: [],
    collection: [],
  };
  const availableMedia = data?.availableMedia || [];

  const handleToggleGlobal = async (newEnabled: boolean) => {
    setIsUpdating(true);
    try {
      await fetch('/api/admin/hero-banner', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: newEnabled ? 'KEEP' : 'REMOVE' }),
      });
      await mutate('/api/admin/hero-banner');
      await mutate('/api/hero-banner');
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleTogglePage = async (pageKey: HeroPageKey) => {
    setIsUpdating(true);
    try {
      await fetch('/api/admin/hero-banner', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_PAGE', page: pageKey }),
      });
      await mutate('/api/admin/hero-banner');
      await mutate('/api/hero-banner');
      await mutate(`/api/hero-banner?category=${pageKey.toUpperCase()}`);
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAddBanner = async (pageKey: HeroPageKey, mediaId: string) => {
    setIsUpdating(true);
    try {
      await fetch('/api/admin/hero-banner', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ADD_PAGE_BANNER', page: pageKey, mediaId }),
      });
      await mutate('/api/admin/hero-banner');
      await mutate('/api/hero-banner');
      await mutate(`/api/hero-banner?category=${pageKey.toUpperCase()}`);
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRemoveBanner = async (pageKey: HeroPageKey, mediaId: string) => {
    setIsUpdating(true);
    try {
      await fetch('/api/admin/hero-banner', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REMOVE_PAGE_BANNER', page: pageKey, mediaId }),
      });
      await mutate('/api/admin/hero-banner');
      await mutate('/api/hero-banner');
      await mutate(`/api/hero-banner?category=${pageKey.toUpperCase()}`);
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleMoveBanner = async (pageKey: HeroPageKey, currentIndex: number, direction: -1 | 1) => {
    const list = [...(config?.pageBanners[pageKey] || [])];
    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    // Swap items
    const [moved] = list.splice(currentIndex, 1);
    list.splice(targetIndex, 0, moved);

    setIsUpdating(true);
    try {
      await fetch('/api/admin/hero-banner', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REORDER_PAGE_BANNERS', page: pageKey, mediaIds: list }),
      });
      await mutate('/api/admin/hero-banner');
      await mutate('/api/hero-banner');
      await mutate(`/api/hero-banner?category=${pageKey.toUpperCase()}`);
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  if (isLoading || !config) {
    return (
      <div className="bg-white/[0.02] border border-white/[0.08] rounded-3xl p-6 backdrop-blur-xl animate-pulse">
        <div className="h-6 w-56 bg-white/10 rounded-full mb-3" />
        <div className="h-4 w-96 bg-white/5 rounded-full" />
      </div>
    );
  }

  const isGloballyKept = config.isEnabled;
  const currentBanners = bannersByPage[activeTab] || [];
  const currentAssignedIds = new Set(currentBanners.map(b => b.id));
  const activePageMeta = PAGES.find(p => p.key === activeTab) || PAGES[0];
  const isPageActive = isGloballyKept && (config.enabledPages[activeTab] ?? true);

  const filteredMedia = availableMedia.filter(m => {
    const matchesSearch = searchQuery ? m.title.toLowerCase().includes(searchQuery.toLowerCase()) : true;
    const matchesCat = categoryFilter === 'ALL' || (m.category || '').toUpperCase() === categoryFilter;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="bg-white/[0.02] border border-white/[0.08] rounded-3xl p-6 md:p-8 backdrop-blur-xl shadow-2xl space-y-7">
      {/* Top Header & Global Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/[0.06]">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
            <Sparkles size={22} className={isGloballyKept ? 'text-white' : 'text-white/40'} />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-heading font-bold text-white tracking-tight">Multi-Page Hero Banner Studio</h2>
              {isGloballyKept ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Global Hero Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/5 text-white/50 border border-white/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/30" />
                  Global Hero Disabled
                </span>
              )}
            </div>
            <p className="text-white/50 text-xs md:text-sm mt-1">
              Add multiple hero banners across multiple pages. Reorder, pin, and create cinematic auto-rotating banner carousels for each page.
            </p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-3">
          <a
            href={activePageMeta.route}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2 bg-white/[0.04] hover:bg-white/[0.08] text-white/70 hover:text-white rounded-full text-xs font-medium border border-white/[0.08] transition-all active:scale-95"
            title="Preview live banner on site"
          >
            <span>Preview {activePageMeta.label}</span>
            <ExternalLink size={13} />
          </a>

          {isGloballyKept ? (
            <button
              onClick={() => handleToggleGlobal(false)}
              disabled={isUpdating}
              className="flex items-center gap-2 px-5 py-2.5 bg-white/[0.08] hover:bg-white/[0.14] text-white/90 hover:text-white rounded-full text-xs font-semibold border border-white/[0.12] transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <EyeOff size={15} />
              <span>Disable All Hero Banners</span>
            </button>
          ) : (
            <button
              onClick={() => handleToggleGlobal(true)}
              disabled={isUpdating}
              className="flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-full text-xs font-semibold shadow-lg transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Eye size={15} />
              <span>Enable Hero Banners</span>
            </button>
          )}
        </div>
      </div>

      {/* Page Tabs Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar border-b border-white/[0.06]">
        {PAGES.map((page) => {
          const Icon = page.icon;
          const isSelected = activeTab === page.key;
          const pageBannerCount = (bannersByPage[page.key] || []).length;
          const isEnabledOnPage = config.enabledPages[page.key] ?? true;

          return (
            <button
              key={page.key}
              onClick={() => setActiveTab(page.key)}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'bg-white text-black shadow-lg'
                  : 'bg-white/[0.03] text-white/70 hover:text-white hover:bg-white/[0.08] border border-white/[0.06]'
              }`}
            >
              <Icon size={14} className={isSelected ? 'text-black' : 'text-white/50'} />
              <span>{page.label}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                isSelected 
                  ? 'bg-black/10 text-black' 
                  : pageBannerCount > 0 
                    ? 'bg-white/10 text-white' 
                    : 'bg-white/5 text-white/40'
              }`}>
                {pageBannerCount > 0 ? `${pageBannerCount} banner${pageBannerCount > 1 ? 's' : ''}` : 'Auto'}
              </span>
              {!isEnabledOnPage && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Disabled on this page" />
              )}
            </button>
          );
        })}
      </div>

      {/* Active Page Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white/[0.02] border border-white/[0.06] rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-white/5 border border-white/10 text-white">
            <activePageMeta.icon size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-heading font-bold text-white text-sm">{activePageMeta.label} Hero Sequence</h3>
              <span className="text-[11px] text-white/40 font-mono">({activePageMeta.route})</span>
            </div>
            <p className="text-white/40 text-xs">
              {currentBanners.length > 1 
                ? `Rotates across ${currentBanners.length} banners automatically (every 7.5s)`
                : currentBanners.length === 1 
                  ? '1 fixed hero banner active' 
                  : 'No custom banners assigned — smart auto-select active'}
            </p>
          </div>
        </div>

        <button
          onClick={() => handleTogglePage(activeTab)}
          disabled={isUpdating}
          className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
            isPageActive
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
              : 'bg-white/5 text-white/50 border-white/10 hover:bg-white/10'
          }`}
        >
          {isPageActive ? (
            <>
              <Check size={14} />
              <span>Visible on {activePageMeta.label}</span>
            </>
          ) : (
            <>
              <EyeOff size={14} />
              <span>Hidden on {activePageMeta.label}</span>
            </>
          )}
        </button>
      </div>

      {/* Main Grid: Left = Active Banners Carousel, Right = Media Picker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Configured Banners for This Page */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white/50">
              Active Banners ({currentBanners.length})
            </h4>
            <span className="text-[11px] text-white/40">
              Slide order: Top to Bottom
            </span>
          </div>

          {currentBanners.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white/[0.02] border border-dashed border-white/10 text-center space-y-2">
              <Sparkles size={24} className="mx-auto text-white/30" />
              <p className="text-white/80 font-medium text-xs">Smart Auto-Select Active</p>
              <p className="text-white/40 text-xs max-w-sm mx-auto">
                No hero banners are manually assigned to this page. Kamunati automatically features the latest high-rated titles with transparent logos.
              </p>
              <p className="text-white/60 text-xs pt-1">
                Select titles from the panel on the right to build a custom banner sequence.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {currentBanners.map((banner, index) => (
                <div
                  key={banner.id}
                  className="flex items-center justify-between gap-3 p-3.5 bg-white/[0.03] hover:bg-white/[0.05] border border-white/[0.08] rounded-2xl transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Index Badge */}
                    <div className="w-6 h-6 rounded-full bg-white/10 text-white font-mono text-[11px] flex items-center justify-center font-bold shrink-0">
                      {index + 1}
                    </div>

                    {/* Thumbnail */}
                    <div className="w-16 h-10 rounded-lg overflow-hidden bg-neutral-900 border border-white/10 shrink-0 relative">
                      <img
                        src={banner.backdropPath || banner.posterPath || '/logo.svg'}
                        alt={banner.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Title Info */}
                    <div className="min-w-0">
                      <h5 className="font-semibold text-white text-xs truncate">{banner.title}</h5>
                      <div className="flex items-center gap-2 text-[10px] text-white/40 mt-0.5">
                        <span>{(banner.category === 'COLLECTION' && banner.yearRange) ? banner.yearRange : (banner.releaseYear || 'Unknown')}</span>
                        <span>•</span>
                        <span>{banner.category || 'Movie'}</span>
                        {banner.logoPath && (
                          <>
                            <span>•</span>
                            <span className="text-emerald-400 font-medium">Logo Ready</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions: Reorder and Remove */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveBanner(activeTab, index, -1)}
                      disabled={index === 0 || isUpdating}
                      aria-label="Move banner up"
                      className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/70 hover:text-white disabled:opacity-20 transition-all cursor-pointer"
                      title="Move slide earlier"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveBanner(activeTab, index, 1)}
                      disabled={index === currentBanners.length - 1 || isUpdating}
                      aria-label="Move banner down"
                      className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/70 hover:text-white disabled:opacity-20 transition-all cursor-pointer"
                      title="Move slide later"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBanner(activeTab, banner.id)}
                      disabled={isUpdating}
                      aria-label="Remove banner"
                      className="p-1.5 rounded-full bg-white/5 hover:bg-amber-500/20 text-white/50 hover:text-amber-300 transition-all cursor-pointer ml-1"
                      title="Remove from this page"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Search & Add Media to Banner */}
        <div className="lg:col-span-6 bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white/50">
              Add Media to {activePageMeta.label}
            </h4>
            <span className="text-[11px] text-white/40">
              {filteredMedia.length} titles available
            </span>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-3 text-white/30" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title by name..."
              className="w-full bg-white/5 border border-white/10 rounded-full pl-9 pr-4 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-white/30"
            />
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
            {['ALL', 'MOVIE', 'TV_SERIES', 'ANIME', 'COLLECTION'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white text-black border-white shadow-sm'
                    : 'bg-white/5 text-white/60 border-white/5 hover:bg-white/10'
                }`}
              >
                {cat === 'TV_SERIES' ? 'Series' : cat === 'ALL' ? 'All Types' : cat.charAt(0) + cat.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          {/* Media List */}
          <div className="overflow-y-auto space-y-2 max-h-[380px] pr-1 custom-scrollbar">
            {filteredMedia.length === 0 ? (
              <div className="text-center py-8 text-white/30 text-xs">
                No titles match your filter
              </div>
            ) : (
              filteredMedia.map((m) => {
                const isAlreadyAdded = currentAssignedIds.has(m.id);

                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.04] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-12 rounded-lg bg-neutral-900 border border-white/10 overflow-hidden shrink-0">
                        {m.posterPath ? (
                          <img
                            src={m.posterPath}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/30">
                            <Film size={14} />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">{m.title}</p>
                        <p className="text-[10px] text-white/40 mt-0.5">
                          {(m.category === 'COLLECTION' && m.yearRange) ? m.yearRange : (m.releaseYear || 'Unknown')} • {m.category || 'Movie'}
                          {m.logoPath && <span className="ml-1 text-emerald-400">• Logo</span>}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => isAlreadyAdded ? handleRemoveBanner(activeTab, m.id) : handleAddBanner(activeTab, m.id)}
                      disabled={isUpdating}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all shrink-0 cursor-pointer active:scale-95 ${
                        isAlreadyAdded
                          ? 'bg-white/10 text-white/70 border-white/10 hover:bg-amber-500/20 hover:text-amber-300 hover:border-amber-500/30'
                          : 'bg-white text-black hover:bg-neutral-200 border-white shadow-sm'
                      }`}
                    >
                      {isAlreadyAdded ? (
                        <>
                          <Check size={12} className="text-emerald-400" />
                          <span>In Banner</span>
                        </>
                      ) : (
                        <>
                          <Plus size={12} />
                          <span>Add to Hero</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
