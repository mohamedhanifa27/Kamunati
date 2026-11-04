'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { featureFlags } from '../../lib/featureFlags';
import { Star, MessageSquare, Flag, Edit2, Trash2, ChevronDown } from 'lucide-react';
import { Link } from 'next-view-transitions';

const fetcher = (url: string) => fetch(url).then(res => res.json());

interface ReviewsSectionProps {
  mediaId: string;
  variant?: 'title' | 'watch';
}

export function ReviewsSection({ mediaId, variant = 'title' }: ReviewsSectionProps) {
  if (!featureFlags.reviews) return null;

  const [sort, setSort] = useState('newest');
  const [filterStars, setFilterStars] = useState(0);
  const [hideSpoilers, setHideSpoilers] = useState(true);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  
  const query = new URLSearchParams({ sort, stars: filterStars.toString() }).toString();
  const { data, mutate } = useSWR(`/api/titles/${mediaId}/reviews?${query}`, fetcher);
  
  const [writing, setWriting] = useState(false);
  const [body, setBody] = useState('');
  const [stars, setStars] = useState(0);
  const [hoverStars, setHoverStars] = useState(0);
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isWatch = variant === 'watch';

  const toggleSpoiler = (id: string) => {
    setRevealedSpoilers(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stars === 0) {
      setError('Please select a star rating (1 to 5 stars).');
      return;
    }
    setSubmitting(true);
    setError('');
    
    try {
      const res = await fetch(`/api/titles/${mediaId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body, stars, isSpoiler })
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Please sign in to submit a review.');
        }
        throw new Error(json.error || 'Failed to submit review');
      }
      setWriting(false);
      setBody('');
      setStars(0);
      setIsSpoiler(false);
      mutate();
    } catch(err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const deleteReview = async (id: string) => {
    if (!confirm('Are you sure you want to delete your review?')) return;
    try {
      await fetch(`/api/reviews/${id}`, { method: 'DELETE' });
      mutate();
    } catch(e) {}
  };

  const totalReviews = data?.summary?.count || 0;
  const avgRating = data?.summary?.avg ? Number(data.summary.avg).toFixed(1) : null;

  return (
    <div className={isWatch ? "mt-5 bg-white/[0.03] border border-white/[0.08] rounded-xl sm:rounded-2xl p-4 sm:p-6 transition-all" : "py-12 border-t border-white/10 mt-12"}>
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <MessageSquare size={16} />
          </div>
          <div>
            <h2 className={`${isWatch ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'} font-heading font-bold text-white tracking-tight`}>
              Audience Reviews
            </h2>
            <p className="text-xs text-neutral-400">
              {totalReviews > 0 
                ? `${totalReviews} verified ${totalReviews === 1 ? 'review' : 'reviews'} • Average score ${avgRating} / 5.0`
                : 'No reviews yet • Be the first to share your verdict'}
            </p>
          </div>
        </div>

        {!data?.userReview && !data?.restricted && !writing && (
          <button 
            onClick={() => setWriting(true)}
            className="px-5 py-2 bg-white text-black font-semibold text-xs rounded-full hover:bg-neutral-200 transition-all duration-150 active:scale-95 shadow-md flex items-center gap-1.5"
          >
            <span>Write a Review</span>
          </button>
        )}
      </div>

      <div className={`grid grid-cols-1 ${isWatch ? 'md:grid-cols-3' : 'md:grid-cols-4'} gap-6`}>
        {/* Rating Breakdown Summary */}
        <div className="col-span-1 space-y-4">
          <div className="bg-white/[0.02] p-5 rounded-2xl border border-white/[0.06] text-center backdrop-blur-md">
            <div className="text-4xl sm:text-5xl font-extrabold font-heading text-white mb-2 tracking-tight">
              {avgRating || '—'}
            </div>
            <div className="flex justify-center gap-1 mb-2">
              {[1, 2, 3, 4, 5].map(s => {
                const filled = s <= Math.round(Number(data?.summary?.avg || 0));
                return (
                  <Star 
                    key={s} 
                    className={`w-4 h-4 sm:w-5 sm:h-5 ${filled ? 'text-amber-400 fill-amber-400' : 'text-neutral-700'}`} 
                  />
                );
              })}
            </div>
            <p className="text-xs text-neutral-400 mb-5">Based on {totalReviews} community {totalReviews === 1 ? 'rating' : 'ratings'}</p>
            
            <div className="space-y-1.5">
              {[5, 4, 3, 2, 1].map(starsVal => {
                const count = data?.distribution ? (data.distribution[starsVal] || 0) : 0;
                const pct = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
                return (
                  <div key={starsVal} className="flex items-center gap-2 text-xs">
                    <span className="w-3 text-right font-medium text-neutral-400">{starsVal}</span>
                    <Star className="w-3 h-3 text-amber-400/70 fill-amber-400/70" />
                    <div className="flex-1 h-1.5 bg-black/50 rounded-full overflow-hidden border border-white/5">
                      <div 
                        className="h-full bg-amber-400 rounded-full transition-all duration-500" 
                        style={{ width: `${pct}%` }} 
                      />
                    </div>
                    <span className="w-5 text-left text-[10px] text-neutral-500 font-mono">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
          
          {data?.restricted && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-200">
              <p className="font-semibold mb-1">Review restrictions active</p>
              <p>{data.restricted.reason}</p>
              {data.restricted.expiresAt && <p className="mt-1 opacity-70">Until {new Date(data.restricted.expiresAt).toLocaleDateString()}</p>}
            </div>
          )}
        </div>

        {/* Main Reviews Column */}
        <div className={`col-span-1 ${isWatch ? 'md:col-span-2' : 'md:col-span-3'} space-y-5`}>
          {/* Write Review Form */}
          {writing && (
            <form onSubmit={submitReview} className="bg-white/[0.04] p-5 sm:p-6 rounded-2xl border border-white/10 mb-6 backdrop-blur-md">
              <h3 className="font-bold text-base text-white mb-3">Share your thoughts on this title</h3>
              {error && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-300 text-xs mb-4 flex items-center justify-between">
                  <span>{error}</span>
                  {error.includes('sign in') && (
                    <Link href="/login" className="underline font-bold text-amber-200 hover:text-white">
                      Go to Login
                    </Link>
                  )}
                </div>
              )}
              
              <div className="mb-4">
                <label className="block text-xs font-medium text-neutral-400 mb-2">Your Rating</label>
                <div className="flex gap-1.5" role="radiogroup">
                  {[1, 2, 3, 4, 5].map(s => {
                    const isLit = (hoverStars || stars) >= s;
                    return (
                      <button 
                        key={s} 
                        type="button"
                        onMouseEnter={() => setHoverStars(s)}
                        onMouseLeave={() => setHoverStars(0)}
                        onClick={() => setStars(s)}
                        className="p-1 focus:outline-none transition-transform hover:scale-110 active:scale-95"
                        role="radio"
                        aria-checked={stars === s}
                        title={`${s} star${s > 1 ? 's' : ''}`}
                      >
                        <Star className={`w-7 h-7 sm:w-8 sm:h-8 transition-colors ${isLit ? 'text-amber-400 fill-amber-400' : 'text-neutral-700 hover:text-neutral-500'}`} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-4">
                <div className="flex justify-between text-xs text-neutral-400 mb-1.5">
                  <label htmlFor="body">Your Review (min. 10 characters)</label>
                  <span className="font-mono">{body.length}/1500</span>
                </div>
                <textarea 
                  id="body"
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl p-3.5 text-white text-sm focus:outline-none focus:border-amber-400/60 focus:ring-1 focus:ring-amber-400/40 min-h-[110px] placeholder:text-neutral-600"
                  placeholder="What did you think of the story, acting, cinematography, or soundtrack?"
                  maxLength={1500}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-neutral-300">
                  <input 
                    type="checkbox" 
                    checked={isSpoiler} 
                    onChange={e => setIsSpoiler(e.target.checked)} 
                    className="rounded bg-black/60 border-white/20 text-amber-500 focus:ring-amber-500 w-4 h-4" 
                  />
                  <span>Contains key plot spoilers</span>
                </label>
                <div className="flex items-center gap-2.5">
                  <button 
                    type="button" 
                    onClick={() => { setWriting(false); setError(''); }} 
                    className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white rounded-full hover:bg-white/10 transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={submitting || body.length < 10 || stars === 0} 
                    className="px-5 py-2 bg-white text-black hover:bg-neutral-200 rounded-full font-bold text-xs disabled:opacity-40 transition-all active:scale-95 shadow-md"
                  >
                    {submitting ? 'Publishing...' : 'Publish Review'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* User's existing review if posted */}
          {data?.userReview && !writing && (
            <div className="bg-amber-500/[0.06] p-5 rounded-2xl border border-amber-500/25 mb-6 relative group backdrop-blur-md">
              <div className="absolute top-4 right-4 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                  onClick={() => {
                    setBody(data.userReview.body);
                    setStars(data.userReview.rating);
                    setIsSpoiler(data.userReview.containsSpoilers);
                    setWriting(true);
                  }} 
                  className="p-1.5 text-neutral-400 hover:text-white rounded-full hover:bg-white/10 transition-colors"
                  title="Edit Review"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={() => deleteReview(data.userReview.id)} 
                  className="p-1.5 text-neutral-400 hover:text-amber-400 rounded-full hover:bg-white/10 transition-colors"
                  title="Delete Review"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                  Your Review
                </span>
                <span className="text-[11px] text-neutral-500">{new Date(data.userReview.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <div className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map(s => (
                    <Star key={s} className={`w-3.5 h-3.5 ${s <= data.userReview.rating ? 'text-amber-400 fill-amber-400' : 'text-neutral-700'}`} />
                  ))}
                </div>
              </div>
              <p className="text-sm text-neutral-200 whitespace-pre-wrap leading-relaxed">{data.userReview.body}</p>
            </div>
          )}

          {/* Filter & Sort Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06] text-xs">
            <div className="flex items-center gap-2">
              <select 
                value={sort} 
                onChange={e => setSort(e.target.value)} 
                className="bg-white/5 border border-white/10 rounded-full px-3 py-1.5 text-xs text-white outline-none cursor-pointer hover:bg-white/10 transition-colors"
              >
                <option value="newest" className="bg-neutral-900">Newest First</option>
                <option value="top" className="bg-neutral-900">Highest Rated</option>
                <option value="lowest" className="bg-neutral-900">Lowest Rated</option>
              </select>

              <select 
                value={filterStars} 
                onChange={e => setFilterStars(Number(e.target.value))} 
                className="bg-white/5 border border-white/10 rounded-full px-3 py-1.5 text-xs text-white outline-none cursor-pointer hover:bg-white/10 transition-colors"
              >
                <option value={0} className="bg-neutral-900">All Star Ratings</option>
                <option value={5} className="bg-neutral-900">5 Stars Only</option>
                <option value={4} className="bg-neutral-900">4 Stars Only</option>
                <option value={3} className="bg-neutral-900">3 Stars Only</option>
                <option value={2} className="bg-neutral-900">2 Stars Only</option>
                <option value={1} className="bg-neutral-900">1 Star Only</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer hover:text-neutral-300">
              <input 
                type="checkbox" 
                checked={hideSpoilers} 
                onChange={e => setHideSpoilers(e.target.checked)} 
                className="rounded bg-black/50 border-white/20 text-amber-500 focus:ring-amber-500 w-3.5 h-3.5" 
              />
              <span>Hide spoilers</span>
            </label>
          </div>

          {/* Reviews List */}
          <div className="space-y-3.5">
            {!data && (
              <div className="space-y-3 animate-pulse">
                <div className="h-24 bg-white/[0.02] rounded-2xl border border-white/[0.04]"></div>
                <div className="h-24 bg-white/[0.02] rounded-2xl border border-white/[0.04]"></div>
              </div>
            )}
            
            {data?.reviews?.length === 0 && !data?.userReview && (
              <div className="text-center py-12 px-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] text-neutral-400 text-xs sm:text-sm">
                No audience reviews found for this title yet.
              </div>
            )}

            {data?.reviews?.map((r: any) => {
              const isSpoilerShielded = r.containsSpoilers && hideSpoilers && !revealedSpoilers[r.id];
              return (
                <div key={r.id} className="p-4 sm:p-5 bg-white/[0.02] hover:bg-white/[0.04] rounded-2xl border border-white/[0.05] relative group transition-colors">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-neutral-800 border border-white/10 flex items-center justify-center font-bold text-xs text-neutral-300 overflow-hidden shrink-0">
                        {r.user?.avatarUrl ? (
                          <img src={r.user.avatarUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          r.user?.displayName?.[0]?.toUpperCase() || 'U'
                        )}
                      </div>
                      <div>
                        <div className="text-xs sm:text-sm font-semibold text-white">
                          {r.user?.displayName || 'Kamunati Member'}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <div className="flex gap-0.5">
                            {[1, 2, 3, 4, 5].map(s => (
                              <Star 
                                key={s} 
                                className={`w-3 h-3 ${s <= r.rating ? 'text-amber-400 fill-amber-400' : 'text-neutral-700'}`} 
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-neutral-500 font-mono">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </span>
                          {r.containsSpoilers && (
                            <span className="text-[9px] uppercase tracking-wider text-amber-300/80 bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/20">
                              Spoiler
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {isSpoilerShielded ? (
                    <div className="bg-black/40 border border-white/5 rounded-xl p-3.5 text-center">
                      <p className="text-xs text-neutral-400 mb-1.5">This review contains plot spoilers</p>
                      <button 
                        onClick={() => toggleSpoiler(r.id)} 
                        className="text-amber-400 hover:text-amber-300 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Reveal spoiler review
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm text-neutral-200 whitespace-pre-wrap leading-relaxed">
                      {r.body}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
