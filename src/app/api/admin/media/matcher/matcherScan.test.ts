import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockFindMany, mockFindUnique } = vi.hoisted(() => ({
  mockFindMany: vi.fn(),
  mockFindUnique: vi.fn()
}));

vi.mock('@prisma/client', () => {
  return {
    PrismaClient: class {
      media = {
        findMany: mockFindMany,
        findUnique: mockFindUnique
      };
    }
  };
});

import { GET as getUnlinked } from './unlinked/route';
import { POST as postEvaluate } from './evaluate/route';

describe('Matcher Scan & Evaluate APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TMDB_API_KEY = 'test_tmdb_key_123';
  });

  describe('GET /unlinked', () => {
    it('returns only media where tmdbId is null and filters out skipped items', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'm1',
          title: 'Hammer  [',
          releaseYear: null,
          type: 'MOVIE',
          sourceRef: null,
          createdAt: new Date('2026-01-01'),
          _count: { torrents: 1 }
        },
        {
          id: 'm2',
          title: 'Skipped Movie',
          releaseYear: 2020,
          type: 'MOVIE',
          sourceRef: JSON.stringify({ skippedTmdbMatch: true }),
          createdAt: new Date('2026-01-02'),
          _count: { torrents: 0 }
        }
      ]);

      const res = await getUnlinked();
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.items).toHaveLength(1);
      expect(data.items[0].id).toBe('m1');
      expect(data.items[0].title).toBe('Hammer  [');
      expect(data.items[0].torrentsCount).toBe(1);
    });
  });

  describe('POST /evaluate', () => {
    it('cleans titles, evaluates candidates, and flags database collisions', async () => {
      // Mock global fetch for TMDB search
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [
            {
              id: 1726,
              title: 'Iron Man',
              release_date: '2008-05-02',
              poster_path: '/poster.jpg',
              backdrop_path: '/backdrop.jpg',
              overview: 'Genius billionaire...',
              vote_average: 7.6,
              vote_count: 24000
            }
          ]
        })
      });

      // Mock collision detection in DB
      mockFindUnique.mockResolvedValue({
        id: 'existing-ironman-id',
        title: 'Iron Man (Existing)',
        posterPath: '/existing.jpg'
      });

      const req = new Request('http://localhost/api/admin/media/matcher/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              id: 'unlinked-item-1',
              title: 'Iron.Man.2008.1080p',
              releaseYear: 2008,
              type: 'MOVIE'
            }
          ]
        })
      });

      const res = await postEvaluate(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.results).toHaveLength(1);
      const itemResult = data.results[0];
      expect(itemResult.cleanedTitle).toBe('Iron Man');
      expect(itemResult.evaluation.category).toBe('HIGH_CONFIDENCE');
      expect(itemResult.evaluation.bestMatch.id).toBe(1726);
      expect(itemResult.existingCollision).not.toBeNull();
      expect(itemResult.existingCollision.id).toBe('existing-ironman-id');
    });
  });
});
