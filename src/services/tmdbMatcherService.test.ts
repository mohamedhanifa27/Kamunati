import { describe, it, expect } from 'vitest';
import { 
  calculateCandidateScore, 
  evaluateCandidates, 
  TMDBMatchCandidate 
} from './tmdbMatcherService';

describe('tmdbMatcherService', () => {
  const baseCandidate: Omit<TMDBMatchCandidate, 'score'> = {
    id: 1726,
    title: 'Iron Man',
    releaseDate: '2008-05-02',
    posterPath: '/path.jpg',
    backdropPath: '/back.jpg',
    overview: 'After being held captive...',
    mediaType: 'MOVIE',
    voteAverage: 7.6,
    voteCount: 24000
  };

  it('awards high score (>= 90) and classifies as HIGH_CONFIDENCE for exact title and year', () => {
    const score = calculateCandidateScore(baseCandidate, {
      title: 'Iron Man',
      year: 2008,
      type: 'MOVIE'
    });
    expect(score).toBeGreaterThanOrEqual(90);

    const evalResult = evaluateCandidates([baseCandidate], {
      title: 'Iron Man',
      year: 2008,
      type: 'MOVIE'
    });
    expect(evalResult.category).toBe('HIGH_CONFIDENCE');
    expect(evalResult.bestMatch?.id).toBe(1726);
  });

  it('classifies as AMBIGUOUS when two candidates have close scores (< 20 delta)', () => {
    const cand1 = { ...baseCandidate, id: 101, title: 'The Remake', releaseDate: '2020-01-01', voteCount: 500 };
    const cand2 = { ...baseCandidate, id: 102, title: 'The Remake', releaseDate: '2019-01-01', voteCount: 400 };

    const evalResult = evaluateCandidates([cand1, cand2], {
      title: 'The Remake',
      year: null, // missing year leads to ambiguity
      type: 'MOVIE'
    });

    expect(evalResult.category).toBe('AMBIGUOUS');
    expect(evalResult.candidates.length).toBe(2);
  });

  it('classifies as AMBIGUOUS when top candidate score is moderate (between 50 and 84)', () => {
    const candFuzzy = {
      ...baseCandidate,
      id: 999,
      title: 'Iron Man 2',
      releaseDate: '2010-05-07',
      voteCount: 15000
    };

    const evalResult = evaluateCandidates([candFuzzy], {
      title: 'Iron Man',
      year: 2008,
      type: 'MOVIE'
    });

    expect(evalResult.bestMatch?.score).toBeGreaterThanOrEqual(50);
    expect(evalResult.bestMatch?.score).toBeLessThan(85);
    expect(evalResult.category).toBe('AMBIGUOUS');
  });

  it('classifies as UNMATCHED when candidates have very low similarity (< 50)', () => {
    const unrelatedCand = {
      ...baseCandidate,
      id: 888,
      title: 'Totally Unrelated Title XYZ',
      releaseDate: '1970-01-01',
      voteCount: 1
    };

    const evalResult = evaluateCandidates([unrelatedCand], {
      title: 'Iron Man',
      year: 2008,
      type: 'MOVIE'
    });

    expect(evalResult.category).toBe('UNMATCHED');
    expect(evalResult.bestMatch).toBeNull();
  });

  it('returns UNMATCHED when candidates list is empty', () => {
    const evalResult = evaluateCandidates([], {
      title: 'Nonexistent Movie 999',
      year: 2024,
      type: 'MOVIE'
    });
    expect(evalResult.category).toBe('UNMATCHED');
    expect(evalResult.bestMatch).toBeNull();
  });
});
