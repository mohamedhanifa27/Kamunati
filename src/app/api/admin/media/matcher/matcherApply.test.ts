import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockFindUnique, mockUpdate, mockMergeMedia, mockFetchDetails } = vi.hoisted(() => ({
  mockFindUnique: vi.fn(),
  mockUpdate: vi.fn(),
  mockMergeMedia: vi.fn(),
  mockFetchDetails: vi.fn()
}));

vi.mock('@prisma/client', () => {
  return {
    PrismaClient: class {
      media = {
        findUnique: mockFindUnique,
        update: mockUpdate
      };
    }
  };
});

vi.mock('@/lib/mediaMerge', () => ({
  mergeMedia: mockMergeMedia
}));

vi.mock('@/services/tmdbService', () => ({
  fetchDetails: mockFetchDetails
}));

import { POST as postApply } from './apply/route';
import { POST as postSkip } from './skip/route';

describe('Matcher Apply & Skip APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /apply', () => {
    it('applies clean match, updates media fields, and generates unique slug', async () => {
      // 1. Collision check returns null (no existing media has this tmdbId)
      mockFindUnique.mockResolvedValueOnce(null);

      // 2. TMDB details mock
      mockFetchDetails.mockResolvedValueOnce({
        id: 1726,
        title: 'Iron Man',
        overview: 'Genius billionaire Tony Stark...',
        tagline: 'Heroes are made.',
        poster_path: '/poster.jpg',
        backdrop_path: '/backdrop.jpg',
        release_date: '2008-05-02',
        runtime: 126,
        vote_average: 7.6,
        vote_count: 24000,
        genres: [{ id: 28, name: 'Action' }],
        credits: {
          cast: [{ name: 'Robert Downey Jr.' }],
          crew: [{ name: 'Jon Favreau', job: 'Director' }]
        }
      });

      mockUpdate.mockResolvedValueOnce({
        id: 'unlinked-1',
        tmdbId: 1726,
        title: 'Iron Man',
        slug: 'iron-man-1726'
      });

      const req = new Request('http://localhost/api/admin/media/matcher/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaId: 'unlinked-1',
          tmdbId: 1726,
          type: 'MOVIE'
        })
      });

      const res = await postApply(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.media.title).toBe('Iron Man');

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'unlinked-1' },
          data: expect.objectContaining({
            tmdbId: 1726,
            title: 'Iron Man',
            slug: 'iron-man-1726',
            releaseYear: 2008
          })
        })
      );
    });

    it('returns 409 conflict when tmdbId already exists and forceMerge is not set', async () => {
      // Collision check finds existing media with different ID
      mockFindUnique.mockResolvedValueOnce({
        id: 'existing-id-123',
        title: 'Iron Man (Existing)',
        posterPath: '/existing.jpg'
      });

      const req = new Request('http://localhost/api/admin/media/matcher/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaId: 'unlinked-1',
          tmdbId: 1726,
          type: 'MOVIE',
          forceMerge: false
        })
      });

      const res = await postApply(req);
      expect(res.status).toBe(409);
      const data = await res.json();
      expect(data.collision).toBe(true);
      expect(data.existingMedia.id).toBe('existing-id-123');
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('merges torrents and deletes duplicate when forceMerge is true on collision', async () => {
      mockFindUnique.mockResolvedValueOnce({
        id: 'existing-id-123',
        title: 'Iron Man (Existing)',
        posterPath: '/existing.jpg'
      });

      mockMergeMedia.mockResolvedValueOnce({
        success: true,
        movedTorrentsCount: 2,
        targetId: 'existing-id-123'
      });

      const req = new Request('http://localhost/api/admin/media/matcher/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaId: 'unlinked-1',
          tmdbId: 1726,
          type: 'MOVIE',
          forceMerge: true
        })
      });

      const res = await postApply(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.merged).toBe(true);
      expect(data.movedTorrentsCount).toBe(2);
      expect(mockMergeMedia).toHaveBeenCalledWith('unlinked-1', 'existing-id-123', expect.anything());
    });
  });

  describe('POST /skip', () => {
    it('persists skipped status into sourceRef JSON', async () => {
      mockFindUnique.mockResolvedValueOnce({
        id: 'unlinked-1',
        sourceRef: JSON.stringify({ originalSource: 'telegram' })
      });

      mockUpdate.mockResolvedValueOnce({
        id: 'unlinked-1',
        sourceRef: JSON.stringify({ originalSource: 'telegram', skippedTmdbMatch: true })
      });

      const req = new Request('http://localhost/api/admin/media/matcher/skip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaId: 'unlinked-1' })
      });

      const res = await postSkip(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'unlinked-1' },
          data: {
            sourceRef: JSON.stringify({ originalSource: 'telegram', skippedTmdbMatch: true })
          }
        })
      );
    });
  });
});
