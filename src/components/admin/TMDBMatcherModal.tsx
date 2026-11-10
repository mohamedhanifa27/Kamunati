'use client';

import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  ArrowRight, 
  GitMerge, 
  EyeOff, 
  Search, 
  Loader2, 
  X, 
  Film, 
  Tv, 
  ExternalLink,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useNotification } from '../ui/NotificationProvider';

interface UnlinkedItem {
  id: string;
  title: string;
  releaseYear: number | null;
  type: string;
  torrentsCount: number;
}

interface EvaluatedItem {
  mediaId: string;
  rawTitle: string;
  cleanedTitle: string;
  detectedType: 'MOVIE' | 'SERIES';
  extractedYear?: number | null;
  evaluation: {
    category: 'HIGH_CONFIDENCE' | 'AMBIGUOUS' | 'UNMATCHED';
    bestMatch: any | null;
    candidates: any[];
  };
  existingCollision?: {
    id: string;
    title: string;
    posterPath: string | null;
  } | null;
}

export default function TMDBMatcherModal() {
  const { notify } = useNotification();
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'confident' | 'review'>('confident');
  const [unlinkedItems, setUnlinkedItems] = useState<UnlinkedItem[]>([]);
  const [evaluatedItems, setEvaluatedItems] = useState<EvaluatedItem[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isBulkApproving, setIsBulkApproving] = useState(false);

  // Manual query override states per mediaId
  const [manualQueries, setManualQueries] = useState<Record<string, { query: string; type: 'MOVIE' | 'SERIES'; year: string; manualId: string }>>({});
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);

  // Load unlinked items on mount or open
  const fetchUnlinked = async () => {
    try {
      const res = await fetch('/api/admin/media/matcher/unlinked');
      if (res.ok) {
        const data = await res.json();
        setUnlinkedItems(data.items || []);
      }
    } catch (err) {
      console.error('Failed to fetch unlinked media:', err);
    }
  };

  useEffect(() => {
    fetchUnlinked();
  }, []);

  // When opening modal, start streaming evaluation
  useEffect(() => {
    if (isOpen && unlinkedItems.length > 0 && evaluatedItems.length === 0) {
      startEvaluation(unlinkedItems);
    }
  }, [isOpen, unlinkedItems]);

  const startEvaluation = async (items: UnlinkedItem[]) => {
    setIsScanning(true);
    setScanProgress(0);
    const chunkSize = 4;
    const processedIds = new Set<string>();

    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      try {
        const res = await fetch('/api/admin/media/matcher/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: chunk })
        });
        if (res.ok) {
          const data = await res.json();
          const incoming: EvaluatedItem[] = data.results || [];
          setEvaluatedItems(prev => {
            const existingIds = new Set(prev.map(p => p.mediaId));
            const fresh = incoming.filter(f => !existingIds.has(f.mediaId) && !processedIds.has(f.mediaId));
            return [...prev, ...fresh];
          });
        }
      } catch (err) {
        console.error('Chunk evaluation error:', err);
      }
      setScanProgress(Math.min(100, Math.round(((i + chunk.length) / items.length) * 100)));
      // Polite rate pacing
      await new Promise(r => setTimeout(r, 200));
    }
    setIsScanning(false);
  };

  const confidentMatches = evaluatedItems.filter(e => e.evaluation.category === 'HIGH_CONFIDENCE');
  const reviewMatches = evaluatedItems.filter(e => e.evaluation.category !== 'HIGH_CONFIDENCE');

  // Handle single match application
  const handleApplyMatch = async (mediaId: string, tmdbId: number, type: 'MOVIE' | 'SERIES', forceMerge = false) => {
    setProcessingId(mediaId);
    try {
      const res = await fetch('/api/admin/media/matcher/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaId, tmdbId, type, forceMerge })
      });

      const data = await res.json();

      if (res.status === 409) {
        // Collision detected
        notify('Warning', `Collision with existing title: "${data.existingMedia.title}". Merge option available.`, 'default');
        // Update item with collision info in state
        setEvaluatedItems(prev => prev.map(item => item.mediaId === mediaId ? { ...item, existingCollision: data.existingMedia } : item));
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to apply match');
      }

      if (data.merged) {
        notify('Success', `Merged into existing media! Moved ${data.movedTorrentsCount} torrent(s).`, 'success');
      } else {
        notify('Success', `Matched and updated "${data.media?.title}"`, 'success');
      }

      // Remove item from state
      setEvaluatedItems(prev => prev.filter(item => item.mediaId !== mediaId));
      setUnlinkedItems(prev => prev.filter(item => item.id !== mediaId));
      router.refresh();
    } catch (err: any) {
      notify('Notification', '❌ ' + err.message, 'default');
    } finally {
      setProcessingId(null);
    }
  };

  // Bulk approve all confident matches
  const handleApproveAllConfident = async () => {
    if (confidentMatches.length === 0) return;
    setIsBulkApproving(true);
    let successCount = 0;

    for (const item of confidentMatches) {
      if (item.existingCollision) continue; // Skip collisions in bulk
      const best = item.evaluation.bestMatch;
      if (!best) continue;

      try {
        const res = await fetch('/api/admin/media/matcher/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mediaId: item.mediaId,
            tmdbId: best.id,
            type: item.detectedType
          })
        });
        if (res.ok) {
          successCount++;
          setEvaluatedItems(prev => prev.filter(e => e.mediaId !== item.mediaId));
          setUnlinkedItems(prev => prev.filter(u => u.id !== item.mediaId));
        }
      } catch (e) {
        console.warn(`Bulk apply error on ${item.mediaId}:`, e);
      }
      await new Promise(r => setTimeout(r, 150));
    }

    notify('Success', `Approved and updated ${successCount} media titles!`, 'success');
    setIsBulkApproving(false);
    router.refresh();
  };

  // Skip match permanently
  const handleSkip = async (mediaId: string) => {
    setProcessingId(mediaId);
    try {
      const res = await fetch('/api/admin/media/matcher/skip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaId })
      });
      if (res.ok) {
        notify('Notification', 'Item marked as skipped from future scans.', 'default');
        setEvaluatedItems(prev => prev.filter(e => e.mediaId !== mediaId));
        setUnlinkedItems(prev => prev.filter(u => u.id !== mediaId));
      }
    } catch (err: any) {
      notify('Notification', 'Failed to skip: ' + err.message, 'default');
    } finally {
      setProcessingId(null);
    }
  };

  // Handle re-search for ambiguous items
  const handleReSearch = async (mediaId: string) => {
    const meta = manualQueries[mediaId];
    if (!meta || !meta.query.trim()) return;

    setProcessingId(mediaId);
    try {
      const res = await fetch('/api/admin/media/matcher/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{
            id: mediaId,
            title: meta.query,
            type: meta.type,
            releaseYear: meta.year ? parseInt(meta.year, 10) : null
          }]
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.results && data.results[0]) {
          const fresh = data.results[0];
          setEvaluatedItems(prev => prev.map(item => item.mediaId === mediaId ? fresh : item));
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <>
      {/* Launcher Trigger Button */}
      <button
        onClick={() => {
          setIsOpen(true);
          fetchUnlinked();
        }}
        className="bg-white/10 hover:bg-white/15 text-white border border-white/10 px-4 py-2.5 rounded-full text-xs font-semibold tracking-wide flex items-center gap-2 transition-all duration-150 active:scale-95 shadow-sm"
      >
        <Sparkles size={16} className="text-amber-400" />
        <span>Match TMDB IDs ({unlinkedItems.length})</span>
      </button>

      {/* Modal Dialog */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-2xl">
          <div className="bg-neutral-950 border border-white/10 rounded-3xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between shrink-0 bg-white/[0.01]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                  <Sparkles size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                    TMDB Matcher & Review
                    {unlinkedItems.length > 0 && (
                      <span className="text-xs bg-white/10 text-white/70 px-2 py-0.5 rounded-full font-mono font-normal">
                        {unlinkedItems.length} unlinked
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-white/40 mt-0.5">
                    Resolve missing metadata and artwork. Ambiguous titles are held for manual confirmation.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-white/50 hover:text-white flex items-center justify-center transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scan Progress Bar */}
            {isScanning && (
              <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2.5 flex items-center justify-between text-xs text-amber-300">
                <div className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-amber-400" />
                  <span>Scanning titles against TMDB ({scanProgress}% complete)...</span>
                </div>
                <span className="font-mono">{evaluatedItems.length} / {unlinkedItems.length}</span>
              </div>
            )}

            {/* Tabs & Bulk Action Header */}
            <div className="px-6 py-3 border-b border-white/10 bg-white/[0.02] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('confident')}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
                    activeTab === 'confident'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'text-white/50 hover:text-white hover:bg-white/5'
                  }`}
                >
                  High Confidence ({confidentMatches.length})
                </button>
                <button
                  onClick={() => setActiveTab('review')}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
                    activeTab === 'review'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'text-white/50 hover:text-white hover:bg-white/5'
                  }`}
                >
                  Needs Review ({reviewMatches.length})
                </button>
              </div>

              {activeTab === 'confident' && confidentMatches.length > 0 && (
                <button
                  onClick={handleApproveAllConfident}
                  disabled={isBulkApproving}
                  className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                >
                  {isBulkApproving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                  <span>Approve All High Confidence ({confidentMatches.length})</span>
                </button>
              )}
            </div>

            {/* Tab Contents */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* TAB 1: HIGH CONFIDENCE */}
              {activeTab === 'confident' && (
                <>
                  {confidentMatches.length === 0 ? (
                    <div className="h-64 flex flex-col items-center justify-center text-white/30 text-center">
                      <CheckCircle2 size={36} className="mb-2 text-white/20" />
                      <p className="text-sm font-medium">No high confidence matches pending.</p>
                      <p className="text-xs text-white/40 mt-1">Check the "Needs Review" tab for items needing verification.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {confidentMatches.map(item => {
                        const best = item.evaluation.bestMatch;
                        const isProcessing = processingId === item.mediaId;
                        const hasCollision = !!item.existingCollision;

                        return (
                          <div
                            key={item.mediaId}
                            className="bg-white/[0.03] border border-white/[0.08] hover:border-white/20 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all"
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              {best?.posterPath ? (
                                <img
                                  src={best.posterPath}
                                  alt={best.title}
                                  className="w-12 h-16 object-cover rounded-xl border border-white/10 shrink-0 shadow-sm"
                                />
                              ) : (
                                <div className="w-12 h-16 bg-white/5 rounded-xl border border-white/10 flex items-center justify-center text-white/30 shrink-0">
                                  {item.detectedType === 'SERIES' ? <Tv size={18} /> : <Film size={18} />}
                                </div>
                              )}

                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-mono text-white/40 truncate max-w-[240px]">
                                    {item.rawTitle}
                                  </span>
                                  <ArrowRight size={12} className="text-emerald-400 shrink-0" />
                                  <span className="text-sm font-semibold text-white tracking-tight truncate">
                                    {best?.title}
                                  </span>
                                  {best?.releaseDate && (
                                    <span className="text-xs text-white/50 shrink-0">
                                      ({best.releaseDate.substring(0, 4)})
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded-full font-medium">
                                    {best?.score}% Confident
                                  </span>
                                  <span className="text-[10px] text-white/40">
                                    TMDB ID: {best?.id}
                                  </span>
                                  {hasCollision && (
                                    <span className="text-[10px] bg-amber-500/10 text-amber-300 border border-amber-500/20 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                                      <AlertCircle size={10} />
                                      Duplicate in catalog
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                              {hasCollision ? (
                                <button
                                  onClick={() => handleApplyMatch(item.mediaId, best.id, item.detectedType, true)}
                                  disabled={isProcessing}
                                  className="bg-amber-500 hover:bg-amber-400 text-black px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
                                >
                                  {isProcessing ? <Loader2 size={13} className="animate-spin" /> : <GitMerge size={13} />}
                                  <span>Merge with Existing</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleApplyMatch(item.mediaId, best.id, item.detectedType, false)}
                                  disabled={isProcessing}
                                  className="bg-emerald-500 hover:bg-emerald-400 text-black px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
                                >
                                  {isProcessing ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                                  <span>Approve</span>
                                </button>
                              )}

                              <button
                                onClick={() => handleSkip(item.mediaId)}
                                disabled={isProcessing}
                                title="Skip / Keep Manual"
                                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-white/40 hover:text-white flex items-center justify-center transition-all"
                              >
                                <EyeOff size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* TAB 2: NEEDS REVIEW (AMBIGUOUS / UNMATCHED) */}
              {activeTab === 'review' && (
                <>
                  {reviewMatches.length === 0 ? (
                    <div className="h-64 flex flex-col items-center justify-center text-white/30 text-center">
                      <CheckCircle2 size={36} className="mb-2 text-emerald-400/40" />
                      <p className="text-sm font-medium">No ambiguous items pending review!</p>
                      <p className="text-xs text-white/40 mt-1">All unlinked titles are resolved or skipped.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {reviewMatches.map(item => {
                        const isExpanded = expandedReviewId === item.mediaId;
                        const isProcessing = processingId === item.mediaId;
                        const meta = manualQueries[item.mediaId] || {
                          query: item.cleanedTitle,
                          type: item.detectedType,
                          year: item.extractedYear ? item.extractedYear.toString() : '',
                          manualId: ''
                        };

                        return (
                          <div
                            key={item.mediaId}
                            className="bg-white/[0.02] border border-white/[0.08] rounded-2xl p-5 space-y-4 transition-all"
                          >
                            {/* Card Header */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <span className="text-xs text-white/40 font-mono">Raw Database Title</span>
                                <h3 className="text-sm font-semibold text-white tracking-tight">{item.rawTitle}</h3>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleSkip(item.mediaId)}
                                  disabled={isProcessing}
                                  className="text-white/40 hover:text-white/80 text-xs px-3 py-1.5 rounded-full hover:bg-white/5 flex items-center gap-1.5 transition-colors"
                                >
                                  <EyeOff size={13} />
                                  <span>Keep Manual / Skip</span>
                                </button>
                                <button
                                  onClick={() => setExpandedReviewId(isExpanded ? null : item.mediaId)}
                                  className="bg-white/5 hover:bg-white/10 text-white/80 text-xs px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors border border-white/5"
                                >
                                  <span>{isExpanded ? 'Collapse' : 'Inspect Candidates'}</span>
                                  {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                              </div>
                            </div>

                            {/* Search & Query Refinement Bar */}
                            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/5">
                              <div className="relative flex-1 min-w-[200px]">
                                <input
                                  type="text"
                                  value={meta.query}
                                  onChange={e => setManualQueries(prev => ({
                                    ...prev,
                                    [item.mediaId]: { ...meta, query: e.target.value }
                                  }))}
                                  placeholder="Refine search title..."
                                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-500/50"
                                />
                              </div>

                              <select
                                value={meta.type}
                                onChange={e => setManualQueries(prev => ({
                                  ...prev,
                                  [item.mediaId]: { ...meta, type: e.target.value as any }
                                }))}
                                className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                              >
                                <option value="MOVIE">Movie</option>
                                <option value="SERIES">TV Series</option>
                              </select>

                              <input
                                type="text"
                                value={meta.year}
                                onChange={e => setManualQueries(prev => ({
                                  ...prev,
                                  [item.mediaId]: { ...meta, year: e.target.value }
                                }))}
                                placeholder="Year"
                                className="w-20 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none"
                              />

                              <button
                                onClick={() => handleReSearch(item.mediaId)}
                                disabled={isProcessing}
                                className="bg-white/10 hover:bg-white/20 text-white px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors"
                              >
                                {isProcessing ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                                <span>Re-Search</span>
                              </button>
                            </div>

                            {/* Collision Warning Banner */}
                            {item.existingCollision && (
                              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                <div className="flex items-center gap-2 text-amber-300">
                                  <AlertCircle size={15} className="shrink-0 text-amber-400" />
                                  <span>
                                    Matches existing catalog entry: <strong>{item.existingCollision.title}</strong>
                                  </span>
                                </div>
                                <button
                                  onClick={() => {
                                    const targetTmdb = item.evaluation.bestMatch?.id || parseInt(meta.manualId, 10);
                                    if (targetTmdb) handleApplyMatch(item.mediaId, targetTmdb, item.detectedType, true);
                                  }}
                                  disabled={isProcessing}
                                  className="bg-amber-500 hover:bg-amber-400 text-black px-3.5 py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 shrink-0"
                                >
                                  <GitMerge size={13} />
                                  <span>Merge Torrents & Delete Duplicate</span>
                                </button>
                              </div>
                            )}

                            {/* Candidates List / Selection Cards */}
                            {item.evaluation.candidates.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
                                {item.evaluation.candidates.slice(0, 6).map(cand => {
                                  const isCollision = item.existingCollision && item.existingCollision.id !== item.mediaId;
                                  return (
                                    <div
                                      key={cand.id}
                                      className="bg-black/30 border border-white/5 hover:border-white/20 rounded-xl p-3 flex flex-col justify-between space-y-2 transition-all"
                                    >
                                      <div className="flex gap-2.5">
                                        {cand.posterPath ? (
                                          <img
                                            src={cand.posterPath}
                                            alt={cand.title}
                                            className="w-10 h-14 object-cover rounded-lg border border-white/10 shrink-0"
                                          />
                                        ) : (
                                          <div className="w-10 h-14 bg-white/5 rounded-lg border border-white/10 flex items-center justify-center text-white/30 shrink-0">
                                            <Film size={14} />
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold text-white truncate">{cand.title}</p>
                                          <p className="text-[11px] text-white/40">
                                            {cand.releaseDate?.substring(0, 4) || 'Unknown Year'}
                                          </p>
                                          <span className="text-[10px] text-amber-400 font-mono font-medium">
                                            {cand.score}% match
                                          </span>
                                        </div>
                                      </div>

                                      <button
                                        onClick={() => handleApplyMatch(item.mediaId, cand.id, item.detectedType, !!isCollision)}
                                        disabled={isProcessing}
                                        className={`w-full text-xs py-1.5 rounded-lg font-medium transition-all flex items-center justify-center gap-1 ${
                                          isCollision 
                                            ? 'bg-amber-500 hover:bg-amber-400 text-black font-semibold'
                                            : 'bg-white/10 hover:bg-emerald-500 hover:text-black text-white/90'
                                        }`}
                                      >
                                        {isCollision ? <GitMerge size={12} /> : <CheckCircle2 size={12} />}
                                        <span>{isCollision ? 'Merge with Existing' : 'Select & Apply'}</span>
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="py-4 text-center text-xs text-white/40">
                                No direct TMDB candidates found. Try refining the search title above or enter a direct TMDB ID.
                              </div>
                            )}

                            {/* Direct TMDB ID Input Fallback */}
                            <div className="pt-2 border-t border-white/5 flex items-center gap-2">
                              <span className="text-[11px] text-white/40 shrink-0">Direct TMDB ID:</span>
                              <input
                                type="text"
                                value={meta.manualId}
                                onChange={e => setManualQueries(prev => ({
                                  ...prev,
                                  [item.mediaId]: { ...meta, manualId: e.target.value }
                                }))}
                                placeholder="e.g. 1726"
                                className="w-28 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                              />
                              <button
                                onClick={() => {
                                  const idNum = parseInt(meta.manualId, 10);
                                  if (idNum) handleApplyMatch(item.mediaId, idNum, meta.type, false);
                                }}
                                disabled={!meta.manualId || isProcessing}
                                className="bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-xs px-3 py-1 rounded-lg font-medium transition-colors"
                              >
                                Apply ID
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
