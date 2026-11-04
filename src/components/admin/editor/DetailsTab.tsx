'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Save, AlertTriangle, Eye, Star, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useNotification } from '../../ui/NotificationProvider';

const detailsSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  originalTitle: z.string().optional(),
  slug: z.string().min(1, 'Slug is required'),
  tagline: z.string().optional(),
  hoverTagline: z.string().max(120, 'Max 120 characters').optional(),
  overview: z.string().optional(),
  type: z.enum(['MOVIE', 'SERIES']),
  category: z.enum(['MOVIE', 'TV_SERIES', 'ANIME', 'COLLECTION']),
  releaseYear: z.number().int().min(1900).max(2100).optional().or(z.nan()),
  yearRange: z.string().optional(),
  runtime: z.number().optional().or(z.nan()),
  maturityRating: z.string().optional(),
  isPublished: z.boolean(),
  isFeatured: z.boolean(),
  genres: z.string().optional(),
  cast: z.string().optional(),
  directors: z.string().optional(),
});

type DetailsFormValues = z.infer<typeof detailsSchema>;

export default function DetailsTab({ data }: { data: any }) {
  const { notify } = useNotification();
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [tmdbInput, setTmdbInput] = useState(data?.tmdbId?.toString() || '');
  const [tmdbType, setTmdbType] = useState<'movie' | 'tv' | 'collection'>(data?.category === 'COLLECTION' ? 'collection' : (data?.type === 'SERIES' ? 'tv' : 'movie'));
  const [isFetchingTmdb, setIsFetchingTmdb] = useState(false);

  const { register, handleSubmit, formState: { errors, isDirty }, watch, reset, setValue } = useForm<DetailsFormValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      title: data?.title || '',
      originalTitle: data?.originalTitle || '',
      slug: data?.id || '', // Using id as slug for now if slug doesn't exist
      tagline: data?.tagline || '',
      hoverTagline: data?.hoverTagline || '',
      overview: data?.overview || '',
      type: data?.type || 'MOVIE',
      category: data?.category || 'MOVIE',
      releaseYear: data?.releaseYear || new Date().getFullYear(),
      yearRange: data?.yearRange || '',
      runtime: data?.runtime || 0,
      maturityRating: data?.maturityRating || '',
      isPublished: data?.isPublished ?? false,
      isFeatured: data?.isFeatured ?? false,
      genres: data?.genres || '',
      cast: data?.cast || '',
      directors: data?.directors || '',
    }
  });

  const hoverTaglineLength = watch('hoverTagline')?.length || 0;

  const fetchTmdb = async () => {
    const id = tmdbInput.trim();
    if (!id) return notify('Notification', 'Enter a TMDB ID first.', 'default');
    setIsFetchingTmdb(true);
    try {
      const res = await fetch(`/api/admin/tmdb?tmdbId=${id}&type=${tmdbType}`);
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'TMDB fetch failed');
      }
      const tmdb = await res.json();

      // Fill form fields
      setValue('title', tmdb.title, { shouldDirty: true });
      if (tmdb.originalTitle) setValue('originalTitle', tmdb.originalTitle, { shouldDirty: true });
      if (tmdb.tagline) setValue('tagline', tmdb.tagline, { shouldDirty: true });
      if (tmdb.overview) setValue('overview', tmdb.overview, { shouldDirty: true });
      if (tmdb.type) setValue('type', tmdb.type as any, { shouldDirty: true });
      if (tmdb.category) setValue('category', tmdb.category as any, { shouldDirty: true });
      if (tmdb.releaseYear) setValue('releaseYear', tmdb.releaseYear, { shouldDirty: true });
      if (tmdb.yearRange) { patchData.yearRange = tmdb.yearRange; setValue('yearRange', tmdb.yearRange, { shouldDirty: true }); }
      if (tmdb.runtime) setValue('runtime', tmdb.runtime, { shouldDirty: true });

      // Save non-form fields (poster, backdrop, logo, tmdbId, genres, rating, etc.) directly to DB
      const patchData: any = {};
      if (tmdb.tmdbId) patchData.tmdbId = tmdb.tmdbId;
      if (tmdb.imdbId) patchData.imdbId = tmdb.imdbId;
      if (tmdb.posterPath) patchData.posterPath = tmdb.posterPath;
      if (tmdb.backdropPath) patchData.backdropPath = tmdb.backdropPath;
      if (tmdb.logoPath) patchData.logoPath = tmdb.logoPath;
      if (tmdb.rating != null) patchData.rating = tmdb.rating;
      if (tmdb.voteCount != null) patchData.voteCount = tmdb.voteCount;
      if (tmdb.maturityRating) {
        patchData.maturityRating = tmdb.maturityRating;
        setValue('maturityRating', tmdb.maturityRating, { shouldDirty: true });
      }

      if (tmdb.genres) {
        patchData.genres = tmdb.genres;
        setValue('genres', tmdb.genres, { shouldDirty: true });
      }
      if (tmdb.cast) {
        patchData.cast = tmdb.cast;
        setValue('cast', tmdb.cast, { shouldDirty: true });
      }
      if (tmdb.directors) {
        patchData.directors = tmdb.directors;
        setValue('directors', tmdb.directors, { shouldDirty: true });
      }
      if (tmdb.tmdbReviews) {
        patchData.tmdbReviews = tmdb.tmdbReviews;
      }

      if (data?.id && Object.keys(patchData).length > 0) {
        const patchRes = await fetch(`/api/admin/titles/${data.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patchData),
        });
        const patchJson = await patchRes.json();
        if (patchJson.merged && patchJson.targetId) {
          notify('Success', `✨ Merged torrents into existing title "${patchJson.targetTitle || 'existing'}" (TMDB ID: ${patchData.tmdbId})!`, 'success');
          router.push(`/admin/media/${patchJson.targetId}`);
          return;
        }
      }

      notify('Success', 'TMDB data loaded! Review the fields and click Save Changes.', 'success');
    } catch (e: any) {
      notify('Notification', '❌ ' + e.message, 'default');
    } finally {
      setIsFetchingTmdb(false);
    }
  };

  const onSave = async (formData: DetailsFormValues) => {
    setIsSaving(true);
    try {
      const payload: any = { ...formData };
      if (tmdbInput.trim()) {
        const parsed = parseInt(tmdbInput.trim());
        if (!isNaN(parsed)) payload.tmdbId = parsed;
      }
      const res = await fetch(`/api/admin/titles/${data.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Failed to save');
      }
      if (resJson.merged && resJson.targetId) {
        notify('Success', `✨ Merged torrents into "${resJson.targetTitle || 'existing'}" (TMDB ID: ${payload.tmdbId})!`, 'success');
        router.push(`/admin/media/${resJson.targetId}`);
        return;
      }
      reset(formData); // clear dirty state
      notify('Notification', 'Details saved successfully', 'default');
      if (!data?.id) { router.push(`/admin/media/${formData.slug}`); } else { router.refresh(); }
    } catch (e: any) {
      notify('Notification', e.message, 'default');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSave)} className="space-y-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white font-heading">Metadata Details</h2>
          <p className="text-white/40 text-sm mt-1">Core information about this title.</p>
        </div>
        <button 
          disabled={!isDirty || isSaving}
          className="bg-white hover:bg-neutral-200 text-black font-semibold py-2 px-6 rounded-full transition-all active:scale-95 flex items-center gap-2 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
          Save Changes
        </button>
      </div>

      {/* TMDB Auto-fill */}
      <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 mb-2">
        <label className="text-sm font-medium text-white/70 mb-2 block">Auto-fill from TMDB</label>
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={tmdbInput}
            onChange={(e) => setTmdbInput(e.target.value)}
            placeholder="TMDB ID (e.g. 550)"
            className="flex-1 bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
          <select
            value={tmdbType}
            onChange={(e) => setTmdbType(e.target.value as 'movie' | 'tv' | 'collection')}
            className="bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors appearance-none"
          >
            <option value="movie">Movie</option>
            <option value="tv">TV Show</option>
            <option value="collection">Movie (Multiple Files) / Collection</option>
          </select>
          <button
            type="button"
            onClick={fetchTmdb}
            disabled={isFetchingTmdb}
            className="bg-white/10 hover:bg-white/20 text-white font-medium py-2.5 px-6 rounded-full border border-white/10 transition-all active:scale-95 flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            {isFetchingTmdb ? <Loader2 size={16} className="animate-spin" /> : null}
            Fetch TMDB
          </button>
        </div>
        <p className="text-xs text-white/40 mt-2">Enter a TMDB ID to auto-fill title, overview, poster, backdrop, logo, genres, and more. If another title already has this TMDB ID, they will be automatically merged into one!</p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Title</label>
          <input 
            {...register('title')} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
          {errors.title && <p className="text-amber-400 text-xs mt-1">{errors.title.message}</p>}
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Slug</label>
          <input 
            {...register('slug')} 
            disabled={!!data?.id} // Disabled if existing
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors disabled:opacity-50"
          />
          {errors.slug && <p className="text-amber-400 text-xs mt-1">{errors.slug.message}</p>}
        </div>
        
        <div className="space-y-2">
          <label className="text-sm font-medium text-white/70 flex items-center gap-2">
            Structure Type
            <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-white/60">Affects seasons/episodes</span>
          </label>
          <select 
            {...register('type')} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors appearance-none"
          >
            <option value="MOVIE">Movie (Single File)</option>
            <option value="SERIES">Series (Seasons & Episodes)</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-white/70 flex items-center gap-2">
            Category
            <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-white/60">Display only</span>
          </label>
          <select 
            {...register('category')} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors appearance-none"
          >
            <option value="MOVIE">Movie</option>
            <option value="TV_SERIES">TV Series</option>
            <option value="ANIME">Anime</option>
            <option value="COLLECTION">Movie (Multiple Files) / Collection</option>
          </select>
          <p className="text-xs text-white/40 mt-1">Anime can be a movie or a series. Structure comes from the Structure Type above.</p>
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Tagline</label>
          <input 
            {...register('tagline')} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="flex items-center justify-between text-sm font-medium text-white/70">
            <span>Hover Tagline (Billboard)</span>
            <span className={`text-xs ${hoverTaglineLength > 120 ? 'text-amber-400' : 'text-white/40'}`}>
              {hoverTaglineLength}/120
            </span>
          </label>
          <input 
            {...register('hoverTagline')} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
          {errors.hoverTagline && <p className="text-amber-400 text-xs mt-1">{errors.hoverTagline.message}</p>}
        </div>

        <div className="space-y-2 col-span-2">
          <label className="text-sm font-medium text-white/70">Synopsis</label>
          <textarea 
            {...register('overview')} 
            rows={4}
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors resize-none"
          />
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Genres (JSON array)</label>
          <input 
            {...register('genres')} 
            placeholder='["Action", "Drama"]'
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Cast (JSON array)</label>
          <input 
            {...register('cast')} 
            placeholder='["Actor 1", "Actor 2"]'
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Directors (JSON array)</label>
          <input 
            {...register('directors')} 
            placeholder='["Director 1"]'
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Release Year</label>
          <input 
            type="number"
            {...register('releaseYear', { valueAsNumber: true })} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Year Range (from-to)</label>
          <input 
            {...register('yearRange')} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors" 
            placeholder="e.g. 1993 - 2025"
          />
        </div>

        <div className="space-y-2 col-span-2 md:col-span-1">
          <label className="text-sm font-medium text-white/70">Maturity Rating</label>
          <input 
            {...register('maturityRating')} 
            className="w-full bg-black/60 border border-white/20 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-primary transition-colors"
            placeholder="e.g. TV-MA, PG-13"
          />
        </div>
      </div>

      <div className="pt-6 border-t border-white/10 grid grid-cols-2 gap-6">
        <label className="flex items-start gap-4 p-4 bg-white/5 border border-white/10 rounded-xl cursor-pointer hover:bg-white/10 transition-colors">
          <input type="checkbox" {...register('isPublished')} className="w-5 h-5 mt-0.5 accent-primary bg-black border-white/20 rounded" />
          <div className="flex flex-col">
            <span className="text-white font-medium flex items-center gap-2"><Eye size={16}/> Published</span>
            <span className="text-white/50 text-sm mt-1">Make this title visible to users. You can toggle this off to hide it temporarily.</span>
          </div>
        </label>
        
        <label className="flex items-start gap-4 p-4 bg-white/5 border border-white/10 rounded-xl cursor-pointer hover:bg-white/10 transition-colors">
          <input type="checkbox" {...register('isFeatured')} className="w-5 h-5 mt-0.5 accent-primary bg-black border-white/20 rounded" />
          <div className="flex flex-col">
            <span className="text-white font-medium flex items-center gap-2"><Star size={16}/> Featured Billboard</span>
            <span className="text-white/50 text-sm mt-1">Pin this title to the hero billboard on the homepage.</span>
          </div>
        </label>
      </div>

      {isDirty && (
        <div className="fixed bottom-8 right-8 bg-black border border-white/20 p-4 rounded-xl shadow-2xl flex items-center gap-4 animate-in slide-in-from-bottom-5">
          <AlertTriangle className="text-yellow-500" />
          <span className="text-white font-medium">You have unsaved changes in Details</span>
          <button 
            disabled={isSaving}
            className="bg-white hover:bg-neutral-200 text-black font-semibold py-1.5 px-5 rounded-full transition-all active:scale-95 ml-4 shadow-md"
          >
            Save
          </button>
        </div>
      )}
    </form>
  );
}
