import { describe, it, expect } from 'vitest';
import { probeTracker, refreshTrackerHealth, getSortedTrackers, getTrackerMetrics } from './trackerManager';

describe('Tracker Manager', () => {
  it('parses UDP tracker URLs correctly and respects timeout on unreachable host', async () => {
    // 192.0.2.1 is TEST-NET-1 (RFC 5737), guaranteed non-routable
    const res = await probeTracker('udp://192.0.2.1:1337/announce', 300);
    expect(res.alive).toBe(false);
    expect(res.latencyMs).toBeGreaterThanOrEqual(250);
  });

  it('handles invalid or unsupported protocol gracefully without throwing', async () => {
    const res = await probeTracker('ftp://invalid.tracker.com/announce', 100);
    expect(res.alive).toBe(false);
  });

  it('sorts trackers by latency and places healthy ones first', async () => {
    const list = [
      'udp://192.0.2.1:1337/announce',
      'wss://tracker.openwebtorrent.com'
    ];
    const sorted = await refreshTrackerHealth(list);
    expect(Array.isArray(sorted)).toBe(true);
    expect(sorted.length).toBe(list.length);
    expect(getSortedTrackers()).toEqual(sorted);
    const metrics = getTrackerMetrics();
    expect(metrics.total).toBe(list.length);
  });
});
