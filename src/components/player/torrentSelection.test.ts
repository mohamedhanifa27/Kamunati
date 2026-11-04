import { describe, it, expect } from 'vitest';
import { getSuitabilityScore, pickBestInitialTorrent } from './VideoPlayer';

describe('Torrent Selection & Swarm Health Scoring', () => {
  it('should prioritize a torrent with active seeders over a dead 0-seeder torrent even if 720p', () => {
    const torrentA = {
      title: 'Movie.720p.BluRay.x264',
      resolution: '720p',
      sizeInBytes: 1.2 * 1e9,
      seeders: 0,
      leechers: 45,
      infoHash: 'dead720hash'
    };
    const torrentB = {
      title: 'Movie.1080p.Web-DL.x264.mp4',
      resolution: '1080p',
      sizeInBytes: 2.4 * 1e9,
      seeders: 28,
      leechers: 3,
      container: 'mp4',
      infoHash: 'healthy1080hash'
    };

    const best = pickBestInitialTorrent([torrentA, torrentB]);
    expect(best).toBeDefined();
    expect(best.infoHash).toBe('healthy1080hash');
  });

  it('should prefer MP4 container for direct playback when seeders are comparable', () => {
    const torrentMkv = {
      title: 'Movie.1080p.mkv',
      resolution: '1080p',
      sizeInBytes: 2.5 * 1e9,
      seeders: 15,
      container: 'mkv',
      infoHash: 'mkvhash'
    };
    const torrentMp4 = {
      title: 'Movie.1080p.mp4',
      resolution: '1080p',
      sizeInBytes: 2.5 * 1e9,
      seeders: 15,
      container: 'mp4',
      infoHash: 'mp4hash'
    };

    const scoreMkv = getSuitabilityScore(torrentMkv);
    const scoreMp4 = getSuitabilityScore(torrentMp4);
    expect(scoreMp4).toBeGreaterThan(scoreMkv);

    const best = pickBestInitialTorrent([torrentMkv, torrentMp4]);
    expect(best.infoHash).toBe('mp4hash');
  });

  it('should award higher suitability scores to modest size releases and high seeders', () => {
    const hugeRemux = {
      title: 'Movie.2160p.UHD.Remux',
      resolution: '4K',
      sizeInBytes: 45 * 1e9,
      seeders: 2,
      infoHash: 'remuxhash'
    };
    const fastWebRip = {
      title: 'Movie.1080p.WebRip.mp4',
      resolution: '1080p',
      sizeInBytes: 2.1 * 1e9,
      seeders: 30,
      container: 'mp4',
      infoHash: 'webriphash'
    };

    expect(getSuitabilityScore(fastWebRip)).toBeGreaterThan(getSuitabilityScore(hugeRemux));
  });

  it('should fallback gracefully if all torrents have 0 seeders', () => {
    const torrentA = {
      title: 'OldMovie.mkv',
      resolution: '720p',
      sizeInBytes: 800 * 1e6,
      seeders: 0,
      infoHash: 'hashA'
    };
    const torrentB = {
      title: 'OldMovie.mp4',
      resolution: '1080p',
      sizeInBytes: 1.5 * 1e9,
      seeders: 0,
      container: 'mp4',
      infoHash: 'hashB'
    };

    const best = pickBestInitialTorrent([torrentA, torrentB]);
    expect(best).toBeDefined();
    expect(best.infoHash).toBe('hashB'); // MP4 scored higher
  });
});
