/**
 * Universal Year Formatter for Media
 * For COLLECTION type of media: returns the year range "from-to" (e.g. "1993 - 2025" or "2014 - 2019").
 * For standard MOVIE / TV_SERIES: returns the release year as a string (e.g. "2024").
 */
export function formatMediaYear(media?: {
  category?: string | null;
  type?: string | null;
  releaseYear?: number | null;
  yearRange?: string | null;
} | null): string {
  if (!media) return '';

  const isCollection = media.category === 'COLLECTION' || media.type === 'COLLECTION';
  if (isCollection) {
    if (media.yearRange && media.yearRange.trim().length > 0) {
      return media.yearRange.trim();
    }
    if (media.releaseYear) {
      return String(media.releaseYear);
    }
    return '';
  }

  return media.releaseYear ? String(media.releaseYear) : '';
}
