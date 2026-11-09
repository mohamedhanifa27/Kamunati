import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { initSharedDht, getSharedDht, saveRoutingTableCache, closeSharedDht, getDhtStats } from './dhtManager';

describe('DHT Manager', () => {
  const testCachePath = path.join(process.cwd(), 'tmp/test-dht-nodes.json');

  afterEach(async () => {
    await closeSharedDht();
    if (fs.existsSync(testCachePath)) fs.unlinkSync(testCachePath);
  });

  it('initializes shared DHT singleton and returns stats', async () => {
    const dht = await initSharedDht({ port: 0, cachePath: testCachePath });
    expect(dht).toBeDefined();
    expect(getSharedDht()).toBe(dht);
    const stats = getDhtStats();
    expect(stats.running).toBe(true);
    expect(typeof stats.port).toBe('number');
  });

  it('saves and restores routing table nodes from disk cache safely', async () => {
    const mockNodes = [{ host: '127.0.0.1', port: 6881 }];
    fs.mkdirSync(path.dirname(testCachePath), { recursive: true });
    fs.writeFileSync(testCachePath, JSON.stringify(mockNodes));

    const dht = await initSharedDht({ port: 0, cachePath: testCachePath });
    expect(dht).toBeDefined();

    const savedCount = await saveRoutingTableCache(testCachePath);
    expect(typeof savedCount).toBe('number');
  });

  it('handles corrupted routing cache file gracefully and removes it', async () => {
    fs.mkdirSync(path.dirname(testCachePath), { recursive: true });
    fs.writeFileSync(testCachePath, 'NOT_VALID_JSON{{{');

    const dht = await initSharedDht({ port: 0, cachePath: testCachePath });
    expect(dht).toBeDefined();
    expect(getDhtStats().running).toBe(true);
    // Corrupted file should have been cleaned up
    expect(fs.existsSync(testCachePath)).toBe(false);
  });
});
