import { describe, it, expect, vi } from 'vitest';
import { parseWebSeedUrl, isSwarmStalled, proxyWebSeedStream } from './webseedManager';

describe('WebSeed Manager', () => {
  it('extracts ws= parameter from magnet URI correctly', () => {
    const magnet = 'magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=https%3A%2F%2Fstorage.example.com%2Fmedia%2Fmovie.mp4';
    const url = parseWebSeedUrl(magnet);
    expect(url).toBe('https://storage.example.com/media/movie.mp4');
  });

  it('rejects invalid or non-HTTP protocols for SSRF prevention', () => {
    const magnet = 'magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=file%3A%2F%2Fetc%2Fpasswd';
    expect(parseWebSeedUrl(magnet)).toBeNull();
  });

  it('identifies stalled swarm when seeders < 3 and speed < 50 KB/s', () => {
    expect(isSwarmStalled({ activeSeeders: 1, downloadSpeed: 10 * 1024 })).toBe(true);
    expect(isSwarmStalled({ activeSeeders: 0, downloadSpeed: 0 })).toBe(true);
    expect(isSwarmStalled({ activeSeeders: 10, downloadSpeed: 500 * 1024 })).toBe(false);
  });

  it('proxies HTTP range request headers and pipes response stream', async () => {
    const mockHeaders = { range: 'bytes=0-1024' };
    const mockRawRes = {
      statusCode: 206,
      headers: {
        'content-range': 'bytes 0-1024/2048',
        'content-length': '1025',
        'content-type': 'video/mp4'
      },
      body: {
        pipe: vi.fn()
      }
    };

    const mockReply = {
      status: vi.fn().mockReturnThis(),
      headers: vi.fn().mockReturnThis(),
      send: vi.fn()
    };

    // Mock global.fetch
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      status: 206,
      headers: new Headers({
        'content-range': 'bytes 0-1024/2048',
        'content-length': '1025',
        'content-type': 'video/mp4'
      }),
      body: {
        getReader: vi.fn()
      }
    } as any);

    try {
      await proxyWebSeedStream('https://storage.example.com/movie.mp4', mockHeaders, mockReply);
      expect(mockReply.status).toHaveBeenCalledWith(206);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
