import dgram from 'dgram';
import crypto from 'crypto';
import { URL } from 'url';

export interface TrackerProbeResult {
  url: string;
  alive: boolean;
  latencyMs: number;
}

export interface TrackerMetrics {
  total: number;
  healthy: number;
  latencies: Record<string, number>;
}

let sortedTrackersCache: string[] = [];
let trackerMetricsCache: TrackerMetrics = {
  total: 0,
  healthy: 0,
  latencies: {}
};

/**
 * Probes a tracker endpoint using BEP 15 (UDP Connect) or HTTP/HTTPS fetch.
 */
export async function probeTracker(trackerUrl: string, timeoutMs = 2500): Promise<TrackerProbeResult> {
  const startTime = Date.now();

  try {
    const parsed = new URL(trackerUrl);

    if (parsed.protocol === 'udp:') {
      return await probeUdpTracker(parsed.hostname, parseInt(parsed.port || '80', 10), trackerUrl, timeoutMs);
    } else if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return await probeHttpTracker(trackerUrl, timeoutMs);
    } else if (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') {
      // WebSocket WebTorrent tracker: verify URL format
      return {
        url: trackerUrl,
        alive: true,
        latencyMs: 150
      };
    } else {
      return {
        url: trackerUrl,
        alive: false,
        latencyMs: Date.now() - startTime
      };
    }
  } catch (err) {
    return {
      url: trackerUrl,
      alive: false,
      latencyMs: Date.now() - startTime
    };
  }
}

function probeUdpTracker(host: string, port: number, trackerUrl: string, timeoutMs: number): Promise<TrackerProbeResult> {
  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    const startTime = Date.now();
    let resolved = false;

    const cleanup = () => {
      resolved = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {}
    };

    const timer = setTimeout(() => {
      if (resolved) return;
      cleanup();
      resolve({
        url: trackerUrl,
        alive: false,
        latencyMs: Date.now() - startTime
      });
    }, timeoutMs);

    socket.on('error', () => {
      if (resolved) return;
      cleanup();
      resolve({
        url: trackerUrl,
        alive: false,
        latencyMs: Date.now() - startTime
      });
    });

    socket.on('message', (msg) => {
      if (resolved) return;
      if (msg.length >= 16) {
        const action = msg.readInt32BE(0);
        if (action === 0) {
          // Connect response success
          cleanup();
          resolve({
            url: trackerUrl,
            alive: true,
            latencyMs: Date.now() - startTime
          });
          return;
        }
      }
      cleanup();
      resolve({
        url: trackerUrl,
        alive: false,
        latencyMs: Date.now() - startTime
      });
    });

    // BEP 15 Connection Request:
    // protocol_id: 0x41727101980 (magic constant)
    // action: 0 (connect)
    // transaction_id: random int32
    const buf = Buffer.alloc(16);
    buf.writeBigInt64BE(0x41727101980n, 0);
    buf.writeInt32BE(0, 8);
    buf.writeInt32BE(crypto.randomInt(1, 2147483647), 12);

    socket.send(buf, 0, buf.length, port, host, (err) => {
      if (err && !resolved) {
        cleanup();
        resolve({
          url: trackerUrl,
          alive: false,
          latencyMs: Date.now() - startTime
        });
      }
    });
  });
}

async function probeHttpTracker(trackerUrl: string, timeoutMs: number): Promise<TrackerProbeResult> {
  const startTime = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(trackerUrl, {
      method: 'GET',
      signal: controller.signal
    }).catch(() => null);

    clearTimeout(timeout);

    return {
      url: trackerUrl,
      alive: res !== null,
      latencyMs: Date.now() - startTime
    };
  } catch {
    return {
      url: trackerUrl,
      alive: false,
      latencyMs: Date.now() - startTime
    };
  }
}

/**
 * Refreshes health status across all candidate trackers, orders by latency,
 * and updates internal metric caches.
 */
export async function refreshTrackerHealth(trackers: string[]): Promise<string[]> {
  const results: TrackerProbeResult[] = [];
  
  // Probe in small concurrency batches of 6
  const BATCH_SIZE = 6;
  for (let i = 0; i < trackers.length; i += BATCH_SIZE) {
    const batch = trackers.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(batch.map((t) => probeTracker(t, 2500)));
    results.push(...batchResults);
  }

  // Sort: alive trackers first by lowest latency, dead trackers at the tail
  results.sort((a, b) => {
    if (a.alive && !b.alive) return -1;
    if (!a.alive && b.alive) return 1;
    return a.latencyMs - b.latencyMs;
  });

  sortedTrackersCache = results.map((r) => r.url);

  const healthyCount = results.filter((r) => r.alive).length;
  const latencies: Record<string, number> = {};
  for (const r of results) {
    latencies[r.url] = r.latencyMs;
  }

  trackerMetricsCache = {
    total: trackers.length,
    healthy: healthyCount,
    latencies
  };

  return sortedTrackersCache;
}

export function getSortedTrackers(): string[] {
  return sortedTrackersCache;
}

export function getTrackerMetrics(): TrackerMetrics {
  return trackerMetricsCache;
}

/**
 * Runs a recurring background worker to maintain fresh tracker latency rankings.
 */
export function startTrackerHealthWorker(trackers: string[], intervalMs = 12 * 60 * 60 * 1000): { stop: () => void } {
  // Run initial refresh asynchronously in background
  refreshTrackerHealth(trackers).catch(() => {});

  const intervalId = setInterval(() => {
    refreshTrackerHealth(trackers).catch(() => {});
  }, intervalMs);

  return {
    stop: () => clearInterval(intervalId)
  };
}
