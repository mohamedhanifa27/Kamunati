'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, DownloadCloud, Loader2, Film, Tv, Library } from 'lucide-react';
import { useNotification } from '../ui/NotificationProvider';

interface TMDBResult {
  id: number;
  title: string;
  releaseDate: string | null;
  poster: string | null;
  backdrop: string | null;
  overview: string;
  type: 'MOVIE' | 'SERIES' | 'COLLECTION';
}

interface TMDBImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess: (media: any) => void;
}

export default function TMDBImportModal({ isOpen, onClose, onImportSuccess }: TMDBImportModalProps) {
  const { notify } = useNotification();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TMDBResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [importingId, setImportingId] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState<'MOVIE' | 'SERIES' | 'COLLECTION'>('MOVIE');

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (query.trim().length > 1) {
        performSearch(query, typeFilter);
      } else {
        setResults([]);
      }
    }, 400);

    return () => clearTimeout(delayDebounceFn);
  }, [query, typeFilter]);

  const performSearch = async (searchQuery: string, type: 'MOVIE' | 'SERIES' | 'COLLECTION') => {
    setIsSearching(true);
    try {
      const res = await fetch(`/api/admin/tmdb-search?q=${encodeURIComponent(searchQuery)}&type=${type}`);
      if (res.ok) {
        const data = await res.json();
        setResults(data);
      } else {
        setResults([]);
      }
    } catch (err) {
      console.error('TMDB search error:', err);
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleImport = async (tmdbId: number, type: 'MOVIE' | 'SERIES' | 'COLLECTION') => {
    setImportingId(tmdbId);
    try {
      const res = await fetch('/api/admin/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tmdbId,
          type: type === 'COLLECTION' ? 'COLLECTION' : type,
          category: type === 'COLLECTION' ? 'COLLECTION' : (type === 'SERIES' ? 'TV_SERIES' : 'MOVIE'),
          isPublished: false
        })
      });

      if (res.ok) {
        const data = await res.json();
        notify('Success', `Successfully imported "${data.title}"`, 'success');
        onImportSuccess(data);
        onClose();
      } else {
        const err = await res.json().catch(() => ({}));
        notify('Notification', err.error || 'Failed to import media from TMDB.', 'default');
      }
    } catch (err) {
      console.error(err);
      notify('Notification', 'Network error during import.', 'default');
    } finally {
      setImportingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
        <motion.div 
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="bg-neutral-900/95 border border-white/10 rounded-3xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden backdrop-blur-2xl"
        >
          <div className="p-6 border-b border-white/[0.08] flex justify-between items-center bg-white/[0.02]">
            <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
              <DownloadCloud className="text-white/80" size={22} />
              <span>Import from TMDB</span>
            </h2>
            <button 
              onClick={onClose} 
              className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/50 hover:text-white transition-all active:scale-95"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-6 flex-1 overflow-y-auto space-y-6">
            {/* Filter Pills */}
            <div className="flex gap-2 p-1 bg-white/[0.04] border border-white/[0.06] rounded-2xl w-fit">
              <button
                type="button"
                onClick={() => setTypeFilter('MOVIE')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  typeFilter === 'MOVIE' ? 'bg-white text-black shadow-sm' : 'text-white/60 hover:text-white'
                }`}
              >
                <Film size={14} /> Movie
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('SERIES')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  typeFilter === 'SERIES' ? 'bg-white text-black shadow-sm' : 'text-white/60 hover:text-white'
                }`}
              >
                <Tv size={14} /> TV Series
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('COLLECTION')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  typeFilter === 'COLLECTION' ? 'bg-white text-black shadow-sm' : 'text-white/60 hover:text-white'
                }`}
              >
                <Library size={14} /> Movie (Multiple Files) / Collection
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" size={18} />
              <input 
                type="text" 
                autoFocus
                placeholder={
                  typeFilter === 'COLLECTION'
                    ? "Search collections (e.g. Avengers, Harry Potter, Star Wars)..."
                    : typeFilter === 'SERIES'
                      ? "Search TV series (e.g. Breaking Bad, Stranger Things)..."
                      : "Search movies (e.g. Inception, Interstellar)..."
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full bg-white/[0.03] border border-white/10 rounded-2xl py-3 pl-12 pr-4 text-white text-sm focus:outline-none focus:border-white/30 transition-all placeholder:text-white/30"
              />
            </div>

            {isSearching && (
              <div className="flex justify-center py-16 text-white/50">
                <Loader2 size={32} className="animate-spin text-white/70" />
              </div>
            )}

            {!isSearching && results.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {results.map(item => (
                  <div key={item.id} className="flex gap-4 bg-white/[0.02] border border-white/[0.08] rounded-2xl p-4 hover:border-white/20 transition-all group">
                    <img 
                      src={item.poster || 'https://via.placeholder.com/96x144?text=No+Poster'} 
                      alt={item.title} 
                      referrerPolicy="no-referrer" 
                      className="w-20 h-28 object-cover rounded-xl bg-neutral-800 shrink-0 border border-white/5" 
                    />
                    <div className="flex flex-col flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <h3 className="font-semibold text-white text-sm truncate" title={item.title}>{item.title}</h3>
                        <span className="text-[10px] bg-white/10 text-white/80 px-2 py-0.5 rounded-full font-medium shrink-0">
                          {item.type === 'COLLECTION' ? 'Collection' : item.type}
                        </span>
                      </div>
                      <p className="text-xs text-white/40 mt-1">{item.releaseDate?.substring(0, 4) || 'Collection'}</p>
                      <p className="text-xs text-white/50 mt-1.5 line-clamp-2 flex-1">{item.overview || 'No overview available.'}</p>
                      <button 
                        onClick={() => handleImport(item.id, item.type)}
                        disabled={importingId === item.id}
                        className="mt-3 w-full bg-white/10 hover:bg-white text-white hover:text-black font-medium text-xs py-2 rounded-xl transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98]"
                      >
                        {importingId === item.id ? <Loader2 size={14} className="animate-spin" /> : <DownloadCloud size={14} />}
                        {importingId === item.id ? 'Importing...' : 'Import to Library'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isSearching && query.length > 1 && results.length === 0 && (
              <div className="text-center py-16 text-white/40 text-sm">
                No results found on TMDB for "{query}".
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
