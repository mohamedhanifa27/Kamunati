import { describe, it, expect, vi } from 'vitest';
import fastify from 'fastify';
import statsRoutes from './stats';
import { incrementActiveStream, decrementActiveStream, getActiveStreamCount } from './stream';

describe('Stats Routes & Stream Tracking', () => {
  it('should accurately track active streaming connections', () => {
    const testHash = '0123456789abcdef0123456789abcdef01234567';
    expect(getActiveStreamCount(testHash)).toBe(0);

    incrementActiveStream(testHash);
    expect(getActiveStreamCount(testHash)).toBe(1);

    incrementActiveStream(testHash);
    expect(getActiveStreamCount(testHash)).toBe(2);

    decrementActiveStream(testHash);
    expect(getActiveStreamCount(testHash)).toBe(1);

    decrementActiveStream(testHash);
    expect(getActiveStreamCount(testHash)).toBe(0);
  });

  it('should expose GET /api/v1/torrent/active with active telemetry', async () => {
    const app = fastify();
    await app.register(statsRoutes);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/torrent/active'
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toHaveProperty('activeTorrentsCount');
    expect(body).toHaveProperty('totalActiveStreams');
    expect(body).toHaveProperty('totalDownloadSpeed');
    expect(body).toHaveProperty('totalUploadSpeed');
    expect(body).toHaveProperty('torrents');
    expect(body).toHaveProperty('dht');
    expect(body).toHaveProperty('trackers');
    expect(body.dht).toHaveProperty('running');
    expect(body.trackers).toHaveProperty('total');
    expect(typeof body.activeTorrentsCount).toBe('number');
  });

  it('should reject invalid infoHash on GET /api/v1/torrent/stats/:infoHash with 400', async () => {
    const app = fastify();
    await app.register(statsRoutes);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/torrent/stats/invalid-hash'
    });

    expect(res.statusCode).toBe(400);
  });
});
