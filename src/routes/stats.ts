// [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT]
import { FastifyInstance } from 'fastify';
import { getEngine, getActiveEngineHashes } from '../engine/torrentEngine';
import { getActiveStreamCount, getActiveStreamsMap } from './stream';
import { getDhtStats } from '../engine/dhtManager';
import { getTrackerMetrics } from '../engine/trackerManager';

export default async function statsRoutes(fastify: FastifyInstance) {
  fastify.get('/api/v1/torrent/active', async (_request, reply) => {
    const hashes = getActiveEngineHashes();
    const activeStreamsMap = getActiveStreamsMap();
    const totalActiveStreams = getActiveStreamCount();

    let totalDownloadSpeed = 0;
    let totalUploadSpeed = 0;
    const torrents: Record<string, any> = {};

    for (const h of hashes) {
      try {
        const engine = await getEngine(h);
        const s = engine.stats;
        const dSpeed = s?.downloadSpeed || 0;
        const uSpeed = s?.uploadSpeed || 0;
        totalDownloadSpeed += dSpeed;
        totalUploadSpeed += uSpeed;

        torrents[h.toLowerCase()] = {
          infoHash: h,
          activeStreams: activeStreamsMap[h.toLowerCase()] || 0,
          activeSeeders: s?.activeSeeders || 0,
          activeLeechers: s?.activeLeechers || 0,
          peers: s?.peers || 0,
          downloadSpeed: dSpeed,
          uploadSpeed: uSpeed,
          downloaded: s?.downloaded || 0,
          uploaded: s?.uploaded || 0,
          percentVerified: s?.percentVerified || 0
        };
      } catch {}
    }

    return reply.send({
      activeTorrentsCount: hashes.length,
      totalActiveStreams,
      totalDownloadSpeed,
      totalUploadSpeed,
      torrents,
      dht: getDhtStats(),
      trackers: getTrackerMetrics()
    });
  });

  fastify.get('/api/v1/torrent/stats/:infoHash', async (request, reply) => {
    const { infoHash } = request.params as { infoHash: string };

    // [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT] Validate infoHash format
    if (!infoHash || (!/^[a-fA-F0-9]{40}$/.test(infoHash) && !/^[a-zA-Z2-7]{32}$/.test(infoHash))) {
      return reply.status(400).send({ error: 'Invalid infoHash parameter' });
    }

    reply.raw.setHeader('Content-Type', 'text/event-stream');
    reply.raw.setHeader('Cache-Control', 'no-cache');
    reply.raw.setHeader('Connection', 'keep-alive');
    reply.raw.setHeader('Access-Control-Allow-Origin', '*');

    // Send initial connection ping
    reply.raw.write(`:\n\n`);

    try {
      const engine = await getEngine(infoHash);
      
      const interval = setInterval(() => {
        if (!reply.raw.writableEnded) {
          reply.raw.write(`data: ${JSON.stringify(engine.stats)}\n\n`);
        }
      }, 1000);

      request.raw.on('close', () => {
        clearInterval(interval);
      });
    } catch (e: any) {
      if (!reply.raw.writableEnded) {
        reply.raw.write(`event: error\ndata: ${JSON.stringify({ message: e.message || "Engine not found" })}\n\n`);
        reply.raw.end();
      }
    }
  });
}
