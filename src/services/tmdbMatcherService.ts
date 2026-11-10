export interface TMDBMatchCandidate {
  id: number;
  title: string;
  releaseDate: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  overview: string;
  mediaType: 'MOVIE' | 'SERIES';
  voteAverage: number;
  voteCount: number;
  score: number;
}

export type MatchCategory = 'HIGH_CONFIDENCE' | 'AMBIGUOUS' | 'UNMATCHED';

export interface MatchEvaluationResult {
  category: MatchCategory;
  bestMatch: TMDBMatchCandidate | null;
  candidates: TMDBMatchCandidate[];
}

function normalize(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function diceCoefficient(s1: string, s2: string): number {
  const norm1 = normalize(s1);
  const norm2 = normalize(s2);
  if (norm1 === norm2) return 1.0;
  if (norm1.length < 2 || norm2.length < 2) return norm1 === norm2 ? 1.0 : 0;

  const getBigrams = (str: string) => {
    const bigrams = new Map<string, number>();
    for (let i = 0; i < str.length - 1; i++) {
      const bigram = str.substring(i, i + 2);
      bigrams.set(bigram, (bigrams.get(bigram) || 0) + 1);
    }
    return bigrams;
  };

  const b1 = getBigrams(norm1);
  const b2 = getBigrams(norm2);
  let intersection = 0;

  for (const [bigram, count1] of b1.entries()) {
    if (b2.has(bigram)) {
      intersection += Math.min(count1, b2.get(bigram)!);
    }
  }

  const total = (norm1.length - 1) + (norm2.length - 1);
  return (2.0 * intersection) / total;
}

export function calculateCandidateScore(
  candidate: Omit<TMDBMatchCandidate, 'score'>,
  target: { title: string; year?: number | null; type?: 'MOVIE' | 'SERIES' }
): number {
  let score = 0;

  // 1. Title Similarity (up to 50 pts)
  const similarity = diceCoefficient(target.title, candidate.title);
  score += Math.round(similarity * 50);

  // Exact title match bonus
  if (normalize(target.title) === normalize(candidate.title)) {
    score += 5; // Extra boost for absolute exact match
  }

  // 2. Year Alignment (up to 30 pts)
  let candYear: number | null = null;
  if (candidate.releaseDate) {
    const parsed = parseInt(candidate.releaseDate.substring(0, 4), 10);
    if (!isNaN(parsed)) candYear = parsed;
  }

  if (target.year && candYear) {
    const diff = Math.abs(target.year - candYear);
    if (diff === 0) {
      score += 30;
    } else if (diff === 1) {
      score += 15;
    } else {
      score -= Math.min(20, (diff - 1) * 5); // Year mismatch penalty: -5 pts per year after 1
    }
  } else if (!target.year) {
    score += 10; // Neutral year allowance
  }

  // 3. Vote Count & Popularity Weight (up to 15 pts)
  if (candidate.voteCount > 0) {
    const popBonus = Math.min(15, Math.round(Math.log10(candidate.voteCount) * 3.75));
    score += popBonus;
  }

  return Math.max(0, Math.min(100, score));
}

export function evaluateCandidates(
  candidates: Omit<TMDBMatchCandidate, 'score'>[],
  target: { title: string; year?: number | null; type?: 'MOVIE' | 'SERIES' }
): MatchEvaluationResult {
  if (!candidates || candidates.length === 0) {
    return {
      category: 'UNMATCHED',
      bestMatch: null,
      candidates: []
    };
  }

  const scoredCandidates: TMDBMatchCandidate[] = candidates
    .map(c => ({
      ...c,
      score: calculateCandidateScore(c, target)
    }))
    .sort((a, b) => b.score - a.score);

  const top = scoredCandidates[0];
  const second = scoredCandidates[1];

  if (!top || top.score < 50) {
    return {
      category: 'UNMATCHED',
      bestMatch: null,
      candidates: scoredCandidates
    };
  }

  // High confidence conditions:
  // 1. Top score is 85 or above
  // 2. Either no second candidate, or the score margin over #2 is at least 20 points
  const hasDecisiveMargin = !second || (top.score - second.score >= 20);

  if (top.score >= 85 && hasDecisiveMargin) {
    return {
      category: 'HIGH_CONFIDENCE',
      bestMatch: top,
      candidates: scoredCandidates
    };
  }

  return {
    category: 'AMBIGUOUS',
    bestMatch: top,
    candidates: scoredCandidates
  };
}
