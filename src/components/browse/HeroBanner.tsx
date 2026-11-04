'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { PlayIcon, InformationCircleIcon, StarIcon } from '@heroicons/react/24/solid';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'next-view-transitions';
import { useThemeStore } from '../../store/themeStore';

export interface HeroBannerItem {
  mediaId: string;
  title: string;
  overview?: string;
  backdropUrl?: string;
  logoUrl?: string | null;
  category?: string | null;
  releaseYear?: number | null;
}

export interface HeroBannerProps {
  items?: HeroBannerItem[];
  mediaId?: string;
  title?: string;
  overview?: string;
  backdropUrl?: string;
  logoUrl?: string | null;
}

function HeroBannerSlide({ slide }: { slide: HeroBannerItem }) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [currentLogo, setCurrentLogo] = useState<string | null>(slide.logoUrl && slide.logoUrl.trim().length > 0 ? slide.logoUrl : null);
  const [logoError, setLogoError] = useState(false);

  const { motionLevel } = useThemeStore();
  const shouldAnimate = motionLevel === 'standard' || motionLevel === 'expressive';

  // Synchronize logoUrl and dynamically resolve if missing
  useEffect(() => {
    setLogoError(false);
    if (slide.logoUrl && slide.logoUrl.trim().length > 0) {
      setCurrentLogo(slide.logoUrl);
      return;
    }

    let isSubscribed = true;
    const fetchLogo = async () => {
      try {
        const res = await fetch(`/api/media/${slide.mediaId}/logo`);
        if (res.ok) {
          const data = await res.json();
          if (isSubscribed && data.logoUrl) {
            setCurrentLogo(data.logoUrl);
          }
        }
      } catch {}
    };

    fetchLogo();
    return () => { isSubscribed = false; };
  }, [slide.mediaId, slide.logoUrl]);

  useEffect(() => {
    const fetchRating = async () => {
      try {
        const res = await fetch(`/api/user/rating?mediaId=${slide.mediaId}`);
        if (res.ok) {
          const data = await res.json();
          setRating(data.score);
        }
      } catch (e) {}
    };
    fetchRating();
  }, [slide.mediaId]);

  const handleRate = async (score: number) => {
    try {
      setRating(score);
      await fetch('/api/user/rating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaId: slide.mediaId, score })
      });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="relative w-full h-[85vh] flex items-center overflow-hidden">
      {/* Background Image */}
      <div className="absolute inset-0 z-0 bg-bg">
        {!imageLoaded && (
          <div className="absolute inset-0 bg-surface-raised animate-pulse" />
        )}
        {slide.backdropUrl && (
          <img 
            ref={(el) => {
              if (el && el.complete && el.naturalWidth > 0 && !imageLoaded) {
                setImageLoaded(true);
              }
            }}
            src={slide.backdropUrl} 
            alt={slide.title}
            referrerPolicy="no-referrer"
            fetchPriority="high"
            onLoad={() => setImageLoaded(true)}
            className={`w-full h-full object-cover transition-opacity duration-700 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
          />
        )}
        {/* Horizontal dark tint: starts deep on left with Title & Description, smoothly fades towards focus point on right */}
        <div className="absolute inset-0 bg-gradient-to-r from-bg from-20% via-bg/60 via-50% to-transparent to-85% md:from-15% md:via-bg/40 md:via-40% md:to-70% pointer-events-none" />
        {/* Vertical fade: progressively fades the hero banner out as it goes down into the background */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent from-25% via-bg/60 via-65% to-bg pointer-events-none" />
      </div>

      {/* Content */}
      <motion.div 
        className="relative z-10 px-8 md:px-16 max-w-3xl space-y-6"
        initial={shouldAnimate ? { opacity: 0, y: 15 } : false}
        animate={shouldAnimate ? { opacity: 1, y: 0 } : false}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
      >
        {/* Title Logo in Hero Banner for all medias */}
        {currentLogo && !logoError ? (
          <div className="max-w-md md:max-w-xl mb-4 py-2">
            <img 
              src={currentLogo} 
              alt={slide.title}
              referrerPolicy="no-referrer"
              fetchPriority="high" 
              onError={() => setLogoError(true)}
              className="max-h-28 sm:max-h-36 md:max-h-48 w-auto object-contain filter drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]" 
            />
          </div>
        ) : (
          <div className="max-w-2xl mb-4 py-1">
            <div className="inline-flex flex-col items-start gap-1">
              <h1 className="text-4xl sm:text-6xl md:text-7xl font-heading font-black text-white tracking-[0.05em] uppercase line-clamp-2 drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)] leading-tight">
                {slide.title}
              </h1>
              <div className="h-1 w-20 bg-white/40 rounded-full mt-2" />
            </div>
          </div>
        )}
        
        {/* Description: render overview with pixel font */}
        {slide.overview && (
          <p className="text-sm md:text-base text-text-muted line-clamp-3 drop-shadow-md max-w-xl font-pixelcode tracking-wide leading-relaxed">
            {slide.overview}
          </p>
        )}
        
        <div className="flex items-center space-x-4 pt-4">
          <Link href={`/watch/${slide.mediaId}`} className="flex items-center space-x-2 bg-white text-black hover:bg-neutral-200 px-8 py-3 rounded-full font-bold transition-all shadow-lg hover:scale-105 active:scale-95 text-sm">
            <PlayIcon className="w-5 h-5" />
            <span>Play</span>
          </Link>
          
          <Link 
            href={`/title/${slide.mediaId}`}
            className="flex items-center space-x-2 bg-white/10 hover:bg-white/20 active:scale-95 text-white px-6 py-3 rounded-full font-semibold backdrop-blur-md transition-all border border-white/10 text-sm"
          >
            <InformationCircleIcon className="w-5 h-5" />
            <span>More Info</span>
          </Link>
          
          <div className="flex items-center space-x-1 pl-4">
            {[1, 2, 3, 4, 5].map(star => (
              <button 
                key={star} 
                onClick={() => handleRate(star)}
                className="focus:outline-none"
              >
                <StarIcon className={`w-7 h-7 transition-colors ${rating && rating >= star ? 'text-amber-400' : 'text-text-muted hover:text-amber-400/70'}`} />
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export default function HeroBanner({ items, mediaId, title, overview, backdropUrl, logoUrl }: HeroBannerProps) {
  const slides: HeroBannerItem[] = useMemo(() => {
    if (items && items.length > 0) return items;
    if (mediaId && title) {
      return [{
        mediaId,
        title,
        overview,
        backdropUrl,
        logoUrl
      }];
    }
    return [];
  }, [items, mediaId, title, overview, backdropUrl, logoUrl]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const totalSlides = slides.length;

  // Auto-advance carousel every 7.5 seconds when multiple banners exist
  useEffect(() => {
    if (totalSlides <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % totalSlides);
    }, 7500);
    return () => clearInterval(timer);
  }, [totalSlides, isPaused]);

  if (slides.length === 0) return null;

  const currentSlide = slides[currentIndex] || slides[0];

  return (
    <div 
      className="relative w-full overflow-hidden group/hero"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentSlide.mediaId || currentIndex}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.65, ease: 'easeInOut' }}
        >
          <HeroBannerSlide slide={currentSlide} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
