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

export function cleanMediaTitle(rawTitle: string): CleanedTitleResult {
  if (!rawTitle) return { cleanedTitle: '' };

  let title = rawTitle.trim();
  let detectedType: 'MOVIE' | 'SERIES' | undefined;
  let extractedYear: number | undefined;

  // 1. Strip domain prefixes (e.g. www.1TamilMV.yt - ...)
  title = title.replace(/^(?:www\.[a-z0-9\-_]+\.[a-z]{2,6}|\[?[a-z0-9\-_]+\.(?:com|org|net|in|yt|tv|to|is|sx)\]?)\s*[-_:]*\s*/i, '');

  // 2. Check for TV series markers (e.g. S01, Season 2, EP (01-08))
  const seriesPattern = /\b(?:S\d{1,2}|Season\s*\d{1,2}|EP\s*\(?[\d\-]+\)?|E\d{1,2})\b/i;
  if (seriesPattern.test(title)) {
    detectedType = 'SERIES';
  }

  // 3. Extract 4-digit release year before stripping bracketed/torrent noise
  const yearMatch = title.match(/\b(19\d{2}|20\d{2})\b/);
  if (yearMatch) {
    extractedYear = parseInt(yearMatch[1], 10);
  }

  // 4. Remove brackets and enclosed content if they contain known noise or years
  title = title.replace(/\[([^\]]*)\]|\(([^)]*)\)/g, (match, p1, p2) => {
    const inner = (p1 || p2 || '').trim();
    // If it's just the isolated 4-digit year, drop it since we already extracted it
    if (/^(19\d{2}|20\d{2})$/.test(inner)) return '';
    // If it has noise tags or episode markers, drop it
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
  title = title.replace(/\b(?:S\d{1,2}|Season\s*\d{1,2}|EP\s*\(?[\d\-]+\)?|E\d{1,2})\b/gi, ' ');
  title = title.replace(/-(?:SPARKS|GECKOS|RARBG|YTS|PSA|AMZN|NF|FLUX|CMRG|ION10|GalaxyRG)\b/gi, ' ');

  // 8. If year is still in text, cut everything from the year onwards if followed by noise
  if (extractedYear) {
    const yearPos = title.indexOf(extractedYear.toString());
    if (yearPos > 0) {
      title = title.substring(0, yearPos);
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
