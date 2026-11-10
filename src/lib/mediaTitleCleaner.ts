export interface CleanedTitleResult {
  cleanedTitle: string;
  extractedYear?: number;
  detectedType?: 'MOVIE' | 'SERIES';
}

const NOISE_TAGS = [
  '1080p', '720p', '480p', '2160p', '4k', 'uhd',
  'bluray', 'bdrip', 'brrip', 'web-dl', 'webrip', 'web', 'dvdrip', 'hdrip', 'hdtv',
  'x264', 'x265', 'hevc', 'h264', 'h265', 'avc',
  'aac', 'ddp5.1', 'dd5.1', 'ddp', 'atmos', 'dts', 'ac3',
  'hdr', 'hdr10', 'sdr', '10bit', 'truehd',
  'complete', 'remastered', 'unrated', 'proper', 'repack', 'multi', 'dual audio'
];

const SERIES_REGEX = /\b(?:S\d{1,2}(?:[._-]?[Ee]\d{1,2})*|Season\s*\d{1,2}|\d{1,2}x\d{2}|EP\s*\(?[\d\-]+\)?|E\d{1,2})\b/i;

export function cleanMediaTitle(rawTitle: string): CleanedTitleResult {
  if (!rawTitle) return { cleanedTitle: '' };

  let title = rawTitle.trim();
  let detectedType: 'MOVIE' | 'SERIES' | undefined;
  let extractedYear: number | undefined;

  // 1. Strip domain prefixes (e.g. www.1TamilMV.yt - ...)
  title = title.replace(/^(?:www\.[a-z0-9\-_]+\.[a-z]{2,6}|\[?[a-z0-9\-_]+\.(?:com|org|net|in|yt|tv|to|is|sx)\]?)\s*[-_:]*\s*/i, '');

  // 2. Check for TV series markers (e.g. S01, S01E01, Season 2, EP (01-08))
  if (SERIES_REGEX.test(title)) {
    detectedType = 'SERIES';
  }

  // 3. Extract release year: find all 4-digit candidates and take the last valid release year (<= current + 1)
  const currentYear = new Date().getFullYear();
  const yearMatches = Array.from(title.matchAll(/\b(19\d{2}|20\d{2})\b/g));
  if (yearMatches.length > 0) {
    const validYears = yearMatches
      .map(m => ({ year: parseInt(m[1], 10), index: m.index ?? -1 }))
      .filter(y => y.year >= 1900 && y.year <= currentYear + 1);

    if (validYears.length > 0) {
      // Pick the last valid year
      const chosen = validYears[validYears.length - 1];
      extractedYear = chosen.year;
    }
  }

  // 4. Remove brackets and enclosed content if they contain known noise or years
  title = title.replace(/\[([^\]]*)\]|\(([^)]*)\)/g, (match, p1, p2) => {
    const inner = (p1 || p2 || '').trim();
    if (/^(19\d{2}|20\d{2})$/.test(inner)) return '';
    const innerLower = inner.toLowerCase();
    if (NOISE_TAGS.some(t => innerLower.includes(t)) || /ep\b|s\d+/i.test(inner)) return '';
    return match;
  });

  // 5. Replace dots and underscores with spaces
  title = title.replace(/[._]/g, ' ');

  // 6. Strip noise words and release tags
  const noiseRegex = new RegExp(`\\b(?:${NOISE_TAGS.map(t => t.replace('.', '\\.')).join('|')})\\b`, 'gi');
  title = title.replace(noiseRegex, ' ');

  // 7. Strip episode markers, season strings, and release group suffixes
  title = title.replace(new RegExp(SERIES_REGEX.source, 'gi'), ' ');
  title = title.replace(/-(?:SPARKS|GECKOS|RARBG|YTS|PSA|AMZN|NF|FLUX|CMRG|ION10|GalaxyRG)\b/gi, ' ');

  // 8. If year was extracted and is followed by common release noise or at the end, clean it from title
  if (extractedYear) {
    // Only strip the extracted year if it appears towards the end of the title
    const yearStr = extractedYear.toString();
    const lastYearIndex = title.lastIndexOf(yearStr);
    if (lastYearIndex > 0) {
      const remaining = title.substring(lastYearIndex + 4).trim();
      // If nothing remains or remaining is just punctuation/noise
      if (remaining.length === 0 || remaining.split(' ').every(w => NOISE_TAGS.includes(w.toLowerCase()))) {
        title = title.substring(0, lastYearIndex);
      }
    }
  }

  // 9. Clean dangling unclosed brackets, dashes, quotes, and punctuation
  title = title.replace(/[\s\-_[\](){}|]+$/g, '');
  title = title.replace(/^[\s\-_[\](){}|]+/g, '');
  title = title.replace(/\s{2,}/g, ' ').trim();

  return {
    cleanedTitle: title,
    extractedYear,
    detectedType
  };
}
