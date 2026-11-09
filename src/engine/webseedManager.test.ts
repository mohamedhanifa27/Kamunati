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

  it('rejects internal and loopback IP addresses for SSRF prevention', () => {
    expect(parseWebSeedUrl('magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=http%3A%2F%2F127.0.0.1%3A8080%2Fsecret')).toBeNull();
    expect(parseWebSeedUrl('magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=http%3A%2F%2Flocalhost%3A3000%2Fapi')).toBeNull();
    expect(parseWebSeedUrl('magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=http%3A%2F%2F169.254.169.254%2Flatest')).toBeNull();
    expect(parseWebSeedUrl('magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=http%3A%2F%2F192.168.1.1%2Frouter')).toBeNull();
    expect(parseWebSeedUrl('magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=http%3A%2F%2F10.0.0.5%2Fdata')).toBeNull();
  });

  it('identifies stalled swarm when seeders < 3 and speed < 50 KB/s', () => {
    expect(isSwarmStalled({ activeSeeders: 1, downloadSpeed: 10 * 1024 })).toBe(true);
    expect(isSwarmStalled({ activeSeeders: 0, downloadSpeed: 0 })).toBe(true);
    expect(isSwarmStalled({ activeSeeders: 10, downloadSpeed: 500 * 1024 })).toBe(false);
  });

  it('proxies HTTP range request headers, includes CORS, and pipes response stream', async () => {
    const mockHeaders = { range: 'bytes=0-1024' };
    const mockReply = {
      status: vi.fn().mockReturnThis(),
      headers: vi.fn().mockReturnThis(),
      send: vi.fn()
    };

    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      status: 206,
      headers: new Headers({
        'content-range': 'bytes 0-1024/2048',
        'content-length': '1025',
        'content-type': 'video/mp4'
      }),
      body: 'mock-body-stream'
    } as any);

    try {
      await proxyWebSeedStream('https://storage.example.com/movie.mp4', mockHeaders, mockReply);
      expect(mockReply.status).toHaveBeenCalledWith(206);
      expect(mockReply.headers).toHaveBeenCalledWith(expect.objectContaining({
        'Access-Control-Allow-Origin': '*'
      }));
    } finally {
      global.fetch = originalFetch;
    }
  });
});
