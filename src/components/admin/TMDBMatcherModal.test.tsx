import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TMDBMatcherModal from './TMDBMatcherModal';

// Mock Notification Provider
vi.mock('../ui/NotificationProvider', () => ({
  useNotification: () => ({
    notify: vi.fn()
  })
}));

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn()
  })
}));

describe('TMDBMatcherModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders launcher button with Match TMDB label', () => {
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/unlinked')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            items: [
              { id: '1', title: 'Iron Man', releaseYear: 2008, type: 'MOVIE', torrentsCount: 1 }
            ]
          })
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ results: [] }) });
    });

    render(<TMDBMatcherModal />);
    expect(screen.getByText(/Match TMDB IDs/i)).toBeInTheDocument();
  });

  it('opens modal and shows tabs when clicked', async () => {
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/unlinked')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            items: [
              { id: '1', title: 'Iron Man', releaseYear: 2008, type: 'MOVIE', torrentsCount: 1 }
            ]
          })
        });
      }
      if (url.includes('/evaluate')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            results: [
              {
                mediaId: '1',
                cleanedTitle: 'Iron Man',
                detectedType: 'MOVIE',
                extractedYear: 2008,
                evaluation: {
                  category: 'HIGH_CONFIDENCE',
                  bestMatch: {
                    id: 1726,
                    title: 'Iron Man',
                    releaseDate: '2008-05-02',
                    posterPath: '/ironman.jpg',
                    score: 95,
                    voteAverage: 7.6
                  },
                  candidates: []
                },
                existingCollision: null
              }
            ]
          })
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(<TMDBMatcherModal />);
    const trigger = screen.getByText(/Match TMDB IDs/i);
    fireEvent.click(trigger);

    await waitFor(() => {
      expect(screen.getAllByText(/High Confidence/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Needs Review/i)).toBeInTheDocument();
    });
  });
});
