import 'dotenv/config';
import fastify from 'fastify';
import cors from '@fastify/cors';
import streamRoutes from './routes/stream';
import inspectRoutes from './routes/inspect';
import statsRoutes from './routes/stats';
import { startCacheCleaner } from './engine/cacheCleaner';
import { initSharedDht, saveRoutingTableCache, closeSharedDht } from './engine/dhtManager';
import { startTrackerHealthWorker } from './engine/trackerManager';
import { MASTER_TRACKERS } from './engine/torrentEngine';

const server = fastify({
  logger: true
});

const start = async () => {
  try {
    await server.register(cors, {
      origin: '*',
      methods: ['GET', 'POST', 'OPTIONS'],
    });

    await server.register(streamRoutes);
    await server.register(inspectRoutes);
    await server.register(statsRoutes);

    // Initialize automatic 24-hour cache cleaner
    const cacheCleaner = startCacheCleaner({
      logger: server.log
    });

    // Initialize shared persistent BitTorrent DHT
    try {
      await initSharedDht();
      server.log.info('[DHT] Mainline DHT singleton initialized');
    } catch (dhtErr: any) {
      server.log.warn(`[DHT] Warning: Could not initialize shared DHT: ${dhtErr.message}`);
    }

    // Initialize multi-tracker tiering health worker (every 12 hours)
    const trackerWorker = startTrackerHealthWorker(MASTER_TRACKERS);
    server.log.info('[Trackers] Multi-tracker health worker started');

    server.addHook('onClose', async () => {
      cacheCleaner.stop();
      trackerWorker.stop();
      try {
        await saveRoutingTableCache();
        await closeSharedDht();
      } catch (err: any) {
        server.log.warn(`[DHT] Error during shutdown: ${err.message}`);
      }
    });

    const port = (process.env.PORT || process.env.Port) ? parseInt((process.env.PORT || process.env.Port)!, 10) : 8080;
    
    await server.listen({ port, host: '0.0.0.0' });
    server.log.info(`Server listening on port ${port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

start();
