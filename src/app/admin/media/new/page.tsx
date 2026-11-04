'use client';

import React, { useState } from 'react';
import { useTransitionRouter as useRouter } from 'next-view-transitions';
import { Loader2, Film, CheckCircle, Search, FileDown, Tv, Send, Link as LinkIcon, FileUp, ChevronRight, ChevronLeft, Library, Layers } from 'lucide-react';
import { useNotification } from '../../../../components/ui/NotificationProvider';
import { HaloDropzone } from '../../../../components/ui/halo-dropzone';

export default function NewMediaWizard() {
  const router = useRouter();
  const { notify } = useNotification();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFetchingTmdb, setIsFetchingTmdb] = useState(false);

  // Step 1: Media Type
  const [type, setType] = useState<'movie' | 'tv' | 'collection'>('movie');
  
  // Step 2: TMDB Basics
  const [tmdbId, setTmdbId] = useState('');
  const [tmdbData, setTmdbData] = useState<any>(null);
  
  // Step 3: Torrent Source
  const [sourceType, setSourceType] = useState<'telegram' | 'upload' | 'magnet'>('magnet');
  const [magnetUri, setMagnetUri] = useState('');
  const [telegramLink, setTelegramLink] = useState('');
  const [torrentFile, setTorrentFile] = useState<File | null>(null);

  const handleNext = () => setStep(s => Math.min(4, s + 1));
  const handlePrev = () => setStep(s => Math.max(1, s - 1));

  const handleFetchTmdb = async () => {
    if (!tmdbId.trim()) return;
    setIsFetchingTmdb(true);
    try {
      const res = await fetch(`/api/admin/tmdb?tmdbId=${tmdbId.trim()}&type=${type}`);
      const data = await res.json();
      if (res.ok && data.title) {
        setTmdbData(data);
        handleNext();
      } else {
        notify('Notification', data.error || 'Failed to fetch TMDB data', 'default');
      }
    } catch {
      notify('Notification', 'Network error while fetching TMDB', 'default');
    } finally {
      setIsFetchingTmdb(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    try {
      const res = await fetch('/api/admin/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tmdbId: parseInt(tmdbId),
          type: type === 'collection' ? 'COLLECTION' : (type === 'tv' ? 'SERIES' : 'MOVIE'),
          category: type === 'collection' ? 'COLLECTION' : (type === 'tv' ? 'TV_SERIES' : 'MOVIE'),
          isPublished: false,
        })
      });
      
      const data = await res.json();
      if (res.ok && data.id) {
        let qs = '';
        if (sourceType === 'magnet' && magnetUri) {
          qs = `?magnet=${encodeURIComponent(magnetUri)}`;
        } else if (sourceType === 'telegram' && telegramLink) {
          qs = `?telegram=${encodeURIComponent(telegramLink)}`;
        }
        notify('Success', `Added "${data.title}" successfully`, 'success');
        router.push(`/admin/media/${data.id}${qs}`);
      } else {
        notify('Notification', data.error || 'Failed to create media', 'default');
      }
    } catch {
      notify('Notification', 'Network error while saving title', 'default');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-heading font-bold text-white tracking-tight">Add New Title</h1>
        <p className="text-white/50 text-sm mt-1">Configure and publish a single movie, multi-file collection, or series.</p>
      </div>

      {/* Progress Bar with Apple rounded nodes */}
      <div className="flex items-center justify-between mb-10 relative px-2">
        <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-[2px] bg-white/[0.08] -z-10" />
        <div 
          className="absolute left-6 top-1/2 -translate-y-1/2 h-[2px] bg-white -z-10 transition-all duration-300 ease-out" 
          style={{ width: `calc(${((step - 1) / 3) * 100}% - 24px)` }}
        />
        
        {[
          { num: 1, label: 'Structure', icon: Film },
          { num: 2, label: 'Metadata', icon: Search },
          { num: 3, label: 'Source', icon: FileDown },
          { num: 4, label: 'Review', icon: CheckCircle }
        ].map((s) => (
          <div key={s.num} className="flex flex-col items-center gap-2 bg-[#0c0c10] px-3 py-1 rounded-full">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold border transition-all duration-200 ${
              step >= s.num 
                ? 'bg-white text-black border-white shadow-[0_0_12px_rgba(255,255,255,0.25)]' 
                : 'bg-white/[0.04] border-white/10 text-white/40'
            }`}>
              <s.icon size={15} />
            </div>
            <span className={`text-xs font-medium tracking-tight ${step >= s.num ? 'text-white' : 'text-white/40'}`}>
              {s.label}
            </span>
          </div>
        ))}
      </div>

      {/* Main Glass Card */}
      <div className="bg-white/[0.02] border border-white/[0.08] rounded-3xl p-8 shadow-2xl backdrop-blur-xl">
        {/* STEP 1: CATEGORY / TYPE SELECTION */}
        {step === 1 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">1. Select Media Category</h2>
              <p className="text-sm text-white/40 mt-1">Choose the playback structure for this title.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <button 
                type="button"
                onClick={() => setType('movie')}
                className={`p-6 rounded-2xl border flex flex-col items-start gap-4 transition-all duration-200 text-left active:scale-[0.98] ${
                  type === 'movie' 
                    ? 'border-white/40 bg-white/[0.08] shadow-lg shadow-black/40' 
                    : 'border-white/[0.08] bg-white/[0.01] hover:border-white/20 hover:bg-white/[0.03]'
                }`}
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${type === 'movie' ? 'bg-white text-black' : 'bg-white/5 text-white/60'}`}>
                  <Film size={22} />
                </div>
                <div>
                  <span className="font-semibold text-white block text-base">Movie (Single File)</span>
                  <span className="text-xs text-white/50 mt-1 block leading-relaxed">Single feature-length film with a primary video stream and audio tracks.</span>
                </div>
              </button>

              <button 
                type="button"
                onClick={() => setType('collection')}
                className={`p-6 rounded-2xl border flex flex-col items-start gap-4 transition-all duration-200 text-left active:scale-[0.98] ${
                  type === 'collection' 
                    ? 'border-white/40 bg-white/[0.08] shadow-lg shadow-black/40' 
                    : 'border-white/[0.08] bg-white/[0.01] hover:border-white/20 hover:bg-white/[0.03]'
                }`}
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${type === 'collection' ? 'bg-white text-black' : 'bg-white/5 text-white/60'}`}>
                  <Library size={22} />
                </div>
                <div>
                  <span className="font-semibold text-white block text-base">Movie (Multiple Files) / Collection</span>
                  <span className="text-xs text-white/50 mt-1 block leading-relaxed">Anthology, multi-part film, or franchise collection (e.g. Avengers, Harry Potter).</span>
                </div>
              </button>

              <button 
                type="button"
                onClick={() => setType('tv')}
                className={`p-6 rounded-2xl border flex flex-col items-start gap-4 transition-all duration-200 text-left active:scale-[0.98] ${
                  type === 'tv' 
                    ? 'border-white/40 bg-white/[0.08] shadow-lg shadow-black/40' 
                    : 'border-white/[0.08] bg-white/[0.01] hover:border-white/20 hover:bg-white/[0.03]'
                }`}
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${type === 'tv' ? 'bg-white text-black' : 'bg-white/5 text-white/60'}`}>
                  <Tv size={22} />
                </div>
                <div>
                  <span className="font-semibold text-white block text-base">TV Series</span>
                  <span className="text-xs text-white/50 mt-1 block leading-relaxed">Episodic release structured into seasons, chapters, and episodes.</span>
                </div>
              </button>
            </div>

            <div className="pt-6 flex justify-end">
              <button 
                onClick={handleNext} 
                className="bg-white hover:bg-neutral-200 text-black font-semibold py-2.5 px-6 rounded-full flex items-center gap-2 transition-all duration-150 active:scale-95 shadow-md text-sm"
              >
                Continue <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: TMDB METADATA */}
        {step === 2 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">2. TMDB Metadata Lookup</h2>
              <p className="text-sm text-white/40 mt-1">
                {type === 'collection'
                  ? 'Enter a TMDB Collection ID (e.g. 86311 for Avengers) or any movie ID belonging to a collection.'
                  : `Enter a TMDB ID for the ${type === 'movie' ? 'Movie' : 'TV Series'} to auto-fetch details.`}
              </p>
            </div>
            
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-white/60 uppercase tracking-wider">
                TMDB ID
              </label>
              <div className="relative">
                <input 
                  type="text"
                  value={tmdbId}
                  onChange={(e) => setTmdbId(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleFetchTmdb()}
                  className="w-full bg-white/[0.03] border border-white/10 rounded-2xl py-3.5 px-4 text-white text-sm focus:outline-none focus:border-white/30 transition-all placeholder:text-white/20"
                  placeholder={type === 'collection' ? 'e.g. 86311 (Avengers Collection) or 299536 (Infinity War)' : 'e.g. 550 (Fight Club) or 1399 (Game of Thrones)'}
                  autoFocus
                />
              </div>
              <p className="text-xs text-white/40 pt-1">
                You can find the ID from themoviedb.org URL (e.g. <span className="font-mono text-white/60">themoviedb.org/collection/86311</span>).
              </p>
            </div>

            <div className="pt-6 flex justify-between items-center">
              <button 
                onClick={handlePrev} 
                className="text-white/60 hover:text-white font-medium py-2 px-4 rounded-full flex items-center gap-2 text-sm transition-all"
              >
                <ChevronLeft size={16} /> Back
              </button>
              <button 
                onClick={handleFetchTmdb} 
                disabled={!tmdbId.trim() || isFetchingTmdb} 
                className="bg-white hover:bg-neutral-200 text-black font-semibold py-2.5 px-6 rounded-full flex items-center gap-2 disabled:opacity-40 transition-all duration-150 active:scale-95 shadow-md text-sm"
              >
                {isFetchingTmdb ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Fetching Metadata...
                  </>
                ) : (
                  <>
                    Next <ChevronRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: TORRENT SOURCE */}
        {step === 3 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">3. Torrent Media Source</h2>
              <p className="text-sm text-white/40 mt-1">Connect a Magnet URI, Torrent file, or Telegram channel to seed this title.</p>
            </div>
            
            <div className="flex gap-2 p-1 bg-white/[0.04] border border-white/[0.06] rounded-2xl w-fit">
              <button 
                type="button"
                onClick={() => setSourceType('magnet')}
                className={`py-2 px-4 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  sourceType === 'magnet' ? 'bg-white text-black shadow-sm' : 'text-white/60 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2"><LinkIcon size={14}/> Magnet URI</div>
              </button>
              <button 
                type="button"
                onClick={() => setSourceType('upload')}
                className={`py-2 px-4 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  sourceType === 'upload' ? 'bg-white text-black shadow-sm' : 'text-white/60 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2"><FileUp size={14}/> Upload .torrent</div>
              </button>
              <button 
                type="button"
                onClick={() => setSourceType('telegram')}
                className={`py-2 px-4 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  sourceType === 'telegram' ? 'bg-white text-black shadow-sm' : 'text-white/60 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2"><Send size={14}/> Telegram Channel</div>
              </button>
            </div>

            {sourceType === 'magnet' && (
              <div className="animate-in fade-in duration-200">
                <label className="block text-xs font-semibold text-white/60 uppercase tracking-wider mb-2">Magnet URI</label>
                <textarea 
                  value={magnetUri}
                  onChange={(e) => setMagnetUri(e.target.value)}
                  className="w-full h-28 bg-white/[0.03] border border-white/10 rounded-2xl py-3 px-4 text-white text-xs font-mono focus:outline-none focus:border-white/30 placeholder:text-white/20 transition-all resize-none"
                  placeholder="magnet:?xt=urn:btih:..."
                />
              </div>
            )}

            {sourceType === 'upload' && (
              <div className="animate-in fade-in duration-200">
                <HaloDropzone
                  onFilesDrop={(files) => {
                    if (files.length > 0) {
                      setTorrentFile(files[0]);
                      notify('Success', 'File selected: ' + files[0].name, 'default');
                    }
                  }}
                  accept=".torrent"
                  maxFiles={1}
                  maxSizeMB={5}
                />
                {torrentFile && (
                  <p className="mt-3 text-xs text-white/90 font-medium bg-white/5 border border-white/10 px-4 py-2 rounded-xl inline-block">
                    Selected: {torrentFile.name}
                  </p>
                )}
              </div>
            )}

            {sourceType === 'telegram' && (
              <div className="animate-in fade-in duration-200">
                <label className="block text-xs font-semibold text-white/60 uppercase tracking-wider mb-2">Telegram Channel Post Link</label>
                <input 
                  type="text"
                  value={telegramLink}
                  onChange={(e) => setTelegramLink(e.target.value)}
                  className="w-full bg-white/[0.03] border border-white/10 rounded-2xl py-3 px-4 text-white text-sm focus:outline-none focus:border-white/30 placeholder:text-white/20 transition-all mb-2"
                  placeholder="https://t.me/c/..."
                />
                <p className="text-xs text-white/40">Requires the bot to be an admin in the channel.</p>
              </div>
            )}

            <div className="pt-6 flex justify-between items-center">
              <button 
                onClick={handlePrev} 
                className="text-white/60 hover:text-white font-medium py-2 px-4 rounded-full flex items-center gap-2 text-sm transition-all"
              >
                <ChevronLeft size={16} /> Back
              </button>
              <button 
                onClick={handleNext} 
                className="bg-white hover:bg-neutral-200 text-black font-semibold py-2.5 px-6 rounded-full flex items-center gap-2 transition-all duration-150 active:scale-95 shadow-md text-sm"
              >
                Review Overview <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: OVERVIEW & COLLECTION PARTS */}
        {step === 4 && tmdbData && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">4. Review & Confirm</h2>
              <p className="text-sm text-white/40 mt-1">Verify metadata and structure before creating the media profile.</p>
            </div>
            
            <div className="bg-white/[0.02] border border-white/[0.08] p-6 rounded-3xl flex flex-col md:flex-row gap-6">
              {tmdbData.posterPath ? (
                <img src={tmdbData.posterPath} alt="Poster" className="w-32 h-48 object-cover rounded-2xl shadow-xl border border-white/10 shrink-0" />
              ) : (
                <div className="w-32 h-48 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center text-white/40 shrink-0 text-xs">
                  No Poster
                </div>
              )}
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-white/10 text-white/80">
                    {tmdbData.category === 'COLLECTION' ? 'Collection' : tmdbData.category || tmdbData.type}
                  </span>
                  {tmdbData.releaseYear && (
                    <span className="text-xs text-white/40">({tmdbData.releaseYear})</span>
                  )}
                </div>
                <h3 className="text-2xl font-bold text-white tracking-tight">{tmdbData.title}</h3>
                <p className="text-xs text-white/50">{tmdbData.tagline || 'No tagline'}</p>
                <p className="text-xs text-white/70 leading-relaxed line-clamp-3">{tmdbData.overview || 'No overview available.'}</p>
                
                <div className="pt-2">
                  <div className="bg-white/[0.03] px-3.5 py-2 rounded-xl border border-white/[0.06] inline-flex items-center gap-2 text-xs text-white/70">
                    <span className="font-semibold text-white/40 uppercase tracking-wider text-[10px]">Source:</span>
                    {sourceType === 'telegram' && <><Send size={13}/> Telegram ({telegramLink || 'Pending'})</>}
                    {sourceType === 'upload' && <><FileUp size={13}/> Torrent File ({torrentFile?.name || 'Pending'})</>}
                    {sourceType === 'magnet' && <><LinkIcon size={13}/> Magnet URI ({magnetUri ? 'Attached' : 'Pending'})</>}
                  </div>
                </div>
              </div>
            </div>

            {/* If Collection with parts, show preview */}
            {Array.isArray(tmdbData.parts) && tmdbData.parts.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-white/60 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers size={14} /> Collection Parts ({tmdbData.parts.length} Titles)
                  </h4>
                  <span className="text-[11px] text-white/40">Will be created as streamable parts</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-56 overflow-y-auto pr-1">
                  {tmdbData.parts.map((p: any, idx: number) => (
                    <div key={p.id || idx} className="flex items-center gap-3 bg-white/[0.02] border border-white/[0.06] p-2.5 rounded-2xl">
                      {p.posterPath ? (
                        <img src={p.posterPath} alt={p.title} className="w-9 h-12 object-cover rounded-lg shrink-0 border border-white/5" />
                      ) : (
                        <div className="w-9 h-12 bg-white/5 rounded-lg flex items-center justify-center text-[10px] text-white/30 shrink-0">
                          {idx + 1}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-white truncate">{idx + 1}. {p.title}</p>
                        <p className="text-[10px] text-white/40">{p.releaseYear || 'Unknown Year'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-6 flex justify-between items-center">
              <button 
                onClick={handlePrev} 
                className="text-white/60 hover:text-white font-medium py-2 px-4 rounded-full flex items-center gap-2 text-sm transition-all"
              >
                <ChevronLeft size={16} /> Back
              </button>
              <button 
                onClick={handleSubmit} 
                disabled={isSubmitting} 
                className="bg-white hover:bg-neutral-200 text-black font-semibold py-2.5 px-8 rounded-full flex items-center gap-2 disabled:opacity-50 transition-all duration-150 active:scale-95 shadow-md text-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Publishing...
                  </>
                ) : (
                  <>
                    <CheckCircle size={16} /> Save & Continue to Editor
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
