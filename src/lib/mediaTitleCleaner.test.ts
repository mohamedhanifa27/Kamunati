import { describe, it, expect } from 'vitest';
import { cleanMediaTitle } from './mediaTitleCleaner';

describe('cleanMediaTitle', () => {
  it('cleans trailing unclosed brackets and whitespace', () => {
    const res = cleanMediaTitle('Hammer  [');
    expect(res.cleanedTitle).toBe('Hammer');
    expect(res.detectedType).toBeUndefined();
  });

  it('cleans multiple trailing bracketed artifacts', () => {
    const res = cleanMediaTitle('Sightless  [');
    expect(res.cleanedTitle).toBe('Sightless');
  });

  it('strips dot separators, resolutions, codecs and extracts year', () => {
    const res = cleanMediaTitle('Iron.Man.2008.1080p.BluRay.x264-SPARKS');
    expect(res.cleanedTitle).toBe('Iron Man');
    expect(res.extractedYear).toBe(2008);
  });

  it('detects TV Series and removes website domain prefixes and episode tags', () => {
    const res = cleanMediaTitle('www.1TamilMV.yt - Reacher S01 EP (01-08) [1080p HDR]');
    expect(res.cleanedTitle).toBe('Reacher');
    expect(res.detectedType).toBe('SERIES');
  });

  it('detects standard SxxExx series torrent naming formats', () => {
    const res = cleanMediaTitle('Severance.S01E01.1080p.WEB-DL');
    expect(res.cleanedTitle).toBe('Severance');
    expect(res.detectedType).toBe('SERIES');
  });

  it('correctly extracts release year for titles containing numbers', () => {
    const res = cleanMediaTitle('Blade.Runner.2049.2017.1080p.BluRay');
    expect(res.cleanedTitle).toBe('Blade Runner 2049');
    expect(res.extractedYear).toBe(2017);
  });

  it('extracts year in parentheses without mangling title', () => {
    const res = cleanMediaTitle('Interstellar (2014)');
    expect(res.cleanedTitle).toBe('Interstellar');
    expect(res.extractedYear).toBe(2014);
  });

  it('handles clean titles without altering them', () => {
    const res = cleanMediaTitle('Superbad');
    expect(res.cleanedTitle).toBe('Superbad');
    expect(res.extractedYear).toBeUndefined();
  });

  it('detects Season markers as SERIES', () => {
    const res = cleanMediaTitle('Breaking Bad Season 2 Complete 720p');
    expect(res.cleanedTitle).toBe('Breaking Bad');
    expect(res.detectedType).toBe('SERIES');
  });
});
