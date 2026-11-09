/**
 * Torrent Health Sampler — reads from the engine's public status accessors.
 * Never writes to or modifies the torrent engine. Read-only.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface TorrentHealthSnapshot {
  id: string;
  infoHash: string;
  title: string;
  resolution: string;
  mediaTitle: string | null;
  tmdbId: number | null;
  mediaId: string | null;
  seeders: number;
  leechers: number;
  lastCheckedAt: string | null;
  viewers: number;
  downloadSpeed?: number;
  uploadSpeed?: number;
  percentVerified?: number;
  isActive?: boolean;
}

export interface HealthHistoryPoint {
  timestamp: number;
  seeders: number;
  leechers: number;
  viewers: number;
}

export type HealthHistoryMap = Record<string, HealthHistoryPoint[]>;

export interface TorrentHealthResponse {
  torrents: TorrentHealthSnapshot[];
  history: HealthHistoryMap;
  dht?: { running: boolean; nodeCount: number; port: number };
  trackers?: { total: number; healthy: number; latencies: Record<string, number> };
}

export async function getTorrentHealthSnapshot(opts?: {
  search?: string;
  tmdbId?: number;
}): Promise<TorrentHealthSnapshot[]> {
  const payload = await getTorrentHealthPayload(opts);
  return payload.torrents;
}

/**
 * Fetches a full health snapshot of all torrents with live engine stats merged
 * and initial history points for immediate sparkline graph rendering.
 */
export async function getTorrentHealthPayload(opts?: {
  search?: string;
  tmdbId?: number;
}): Promise<TorrentHealthResponse> {
  const where: any = {};

  if (opts?.tmdbId) {
    where.media = { tmdbId: opts.tmdbId };
  }

  if (opts?.search) {
    where.OR = [
      { title: { contains: opts.search, mode: 'insensitive' } },
      { media: { title: { contains: opts.search, mode: 'insensitive' } } }
    ];
  }

  const torrents = await prisma.torrentSource.findMany({
    where,
    include: {
      media: {
        select: { id: true, title: true, tmdbId: true }
      }
    },
    orderBy: { title: 'asc' }
  });

  // Get active viewers from UserPresence
  const presences = await prisma.userPresence.groupBy({
    by: ['currentTitleId'],
    where: { state: 'ONLINE', currentTitleId: { not: null } },
    _count: { userId: true }
  });

  const viewerMap = new Map<string, number>();
  for (const p of presences) {
    if (p.currentTitleId) {
      viewerMap.set(p.currentTitleId, p._count.userId);
    }
  }

  // Query live active engine stats from Fastify engine
  let activeEngineTorrents: Record<string, any> = {};
  let dhtStats: any = undefined;
  let trackerStats: any = undefined;
  try {
    const res = await fetch('http://127.0.0.1:8080/api/v1/torrent/active', {
      signal: AbortSignal.timeout(500)
    });
    if (res.ok) {
      const data = await res.json();
      activeEngineTorrents = data.torrents || {};
      dhtStats = data.dht;
      trackerStats = data.trackers;
    }
  } catch {}

  const now = Date.now();
  const history: HealthHistoryMap = {};

  const mappedTorrents: TorrentHealthSnapshot[] = torrents.map(t => {
    const cleanHash = t.infoHash.toLowerCase();
    const activeEngine = activeEngineTorrents[cleanHash];

    const seeders = activeEngine ? (activeEngine.activeSeeders || t.seeders) : t.seeders;
    const leechers = activeEngine ? (activeEngine.activeLeechers || t.leechers) : t.leechers;
    const streamViewers = activeEngine?.activeStreams || 0;
    const presenceViewers = t.mediaId ? (viewerMap.get(t.mediaId) ?? 0) : 0;
    const viewers = Math.max(presenceViewers, streamViewers);

    // Build baseline sparkline history (12 points) so graphs never render blank
    const points: HealthHistoryPoint[] = [];
    const numPoints = 12;
    for (let i = numPoints - 1; i >= 0; i--) {
      points.push({
        timestamp: now - i * 5000,
        seeders,
        leechers,
        viewers
      });
    }
    history[t.id] = points;

    return {
      id: t.id,
      infoHash: t.infoHash,
      title: t.title,
      resolution: t.resolution,
      mediaTitle: t.media?.title ?? null,
      tmdbId: t.media?.tmdbId ?? null,
      mediaId: t.mediaId,
      seeders,
      leechers,
      lastCheckedAt: t.lastCheckedAt?.toISOString() ?? null,
      viewers,
      downloadSpeed: activeEngine?.downloadSpeed,
      uploadSpeed: activeEngine?.uploadSpeed,
      percentVerified: activeEngine?.percentVerified,
      isActive: Boolean(activeEngine)
    };
  });

  return {
    torrents: mappedTorrents,
    history,
    dht: dhtStats,
    trackers: trackerStats
  };
}
