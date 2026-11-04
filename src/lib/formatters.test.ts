import { describe, it, expect } from 'vitest';
import { formatMediaYear } from './formatters';

describe('formatMediaYear', () => {
  it('formats COLLECTION with yearRange correctly', () => {
    const media = {
      category: 'COLLECTION',
      releaseYear: 2026,
      yearRange: '1993 - 2025',
    };
    expect(formatMediaYear(media)).toBe('1993 - 2025');
  });

  it('formats COLLECTION with type="COLLECTION"', () => {
    const media = {
      type: 'COLLECTION',
      releaseYear: 2014,
      yearRange: '2014 - 2019',
    };
    expect(formatMediaYear(media)).toBe('2014 - 2019');
  });

  it('falls back to releaseYear for COLLECTION when yearRange is empty or missing', () => {
    const media = {
      category: 'COLLECTION',
      releaseYear: 2007,
      yearRange: null,
    };
    expect(formatMediaYear(media)).toBe('2007');
  });

  it('formats standard MOVIE with single releaseYear', () => {
    const media = {
      category: 'MOVIE',
      type: 'MOVIE',
      releaseYear: 2008,
      yearRange: null,
    };
    expect(formatMediaYear(media)).toBe('2008');
  });

  it('formats TV_SERIES with single releaseYear', () => {
    const media = {
      category: 'TV_SERIES',
      type: 'SERIES',
      releaseYear: 2022,
    };
    expect(formatMediaYear(media)).toBe('2022');
  });

  it('returns empty string when media is null or undefined', () => {
    expect(formatMediaYear(null)).toBe('');
    expect(formatMediaYear(undefined)).toBe('');
  });
});
