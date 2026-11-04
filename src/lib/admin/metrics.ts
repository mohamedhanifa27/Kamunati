import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface DashboardMetrics {
  totalTitles: number;
  published: number;
  pendingTorrents: number;
  activeUsers: number;
  totalTorrents: number;
  healthyTorrents: number;
  activeStreams: number;
  downloadBps: number;
  uploadBps: number;
  engineActiveTorrents: number;
}

export interface ActivityPoint {
  timestamp: number;
  time: string;
  downloadSpeed: number; // bps
  uploadSpeed: number; // bps
  activeStreams: number;
  activeUsers: number;
  bandwidthKbps: number;
}

export interface DailyActivityPoint {
  name: string;
  date: string;
  views: number;
  streams: number;
}

export interface ActivityTimeline {
  realtimePoints: ActivityPoint[];
  dailyViews: DailyActivityPoint[];
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const [totalMedia, publishedMedia, pendingTorrents, activeDbUsers, totalTorrents, healthyTorrents] = await Promise.all([
    prisma.media.count(),
    prisma.media.count({ where: { isPublished: true } }),
    prisma.media.count({ where: { torrents: { none: {} } } }),
    prisma.userPresence.count({ where: { state: 'ONLINE' } }),
    prisma.torrentSource.count(),
    prisma.torrentSource.count({ where: { seeders: { gt: 0 } } })
  ]);

  let activeStreams = 0;
  let downloadBps = 0;
  let uploadBps = 0;
  let engineActiveTorrents = 0;

  try {
    const res = await fetch('http://127.0.0.1:8080/api/v1/torrent/active', {
      signal: AbortSignal.timeout(500)
    });
    if (res.ok) {
      const data = await res.json();
      activeStreams = data.totalActiveStreams || 0;
      downloadBps = data.totalDownloadSpeed || 0;
      uploadBps = data.totalUploadSpeed || 0;
      engineActiveTorrents = data.activeTorrentsCount || 0;
    }
  } catch {}

  const activeUsers = Math.max(activeDbUsers, activeStreams);

  return {
    totalTitles: totalMedia,
    published: publishedMedia,
    pendingTorrents,
    activeUsers,
    totalTorrents,
    healthyTorrents,
    activeStreams,
    downloadBps,
    uploadBps,
    engineActiveTorrents
  };
}

export async function getActivityTimeline(): Promise<ActivityTimeline> {
  const now = Date.now();
  const metrics = await getDashboardMetrics();

  const recentSamples = await prisma.dashboardMetricSample.findMany({
    where: {
      ts: { gte: new Date(now - 15 * 60 * 1000) }
    },
    orderBy: { ts: 'asc' },
    take: 30
  });

  const realtimePoints: ActivityPoint[] = [];

  if (recentSamples.length >= 5) {
    for (const sample of recentSamples) {
      const ts = new Date(sample.ts).getTime();
      realtimePoints.push({
        timestamp: ts,
        time: new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        downloadSpeed: sample.key === 'downloadBps' ? sample.value : 0,
        uploadSpeed: sample.key === 'uploadBps' ? sample.value : 0,
        activeStreams: sample.key === 'activeStreams' ? sample.value : 0,
        activeUsers: sample.key === 'activeUsers' ? sample.value : 0,
        bandwidthKbps: Math.round((sample.key === 'downloadBps' ? sample.value : 0) / 1024)
      });
    }
  } else {
    // Generate 20 baseline points ending at now, spaced every 3 seconds
    const totalPoints = 20;
    for (let i = totalPoints - 1; i >= 0; i--) {
      const ts = now - i * 3000;
      realtimePoints.push({
        timestamp: ts,
        time: new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        downloadSpeed: metrics.downloadBps,
        uploadSpeed: metrics.uploadBps,
        activeStreams: metrics.activeStreams,
        activeUsers: metrics.activeUsers,
        bandwidthKbps: Math.round(metrics.downloadBps / 1024)
      });
    }
  }

  // 7-day overview from WatchProgress
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dailyViews: DailyActivityPoint[] = [];

  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
  const recentProgress = await prisma.watchProgress.findMany({
    where: { updatedAt: { gte: sevenDaysAgo } },
    select: { updatedAt: true }
  });

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * 24 * 60 * 60 * 1000);
    const dayStr = days[d.getDay()];
    const dateStr = d.toISOString().split('T')[0];

    const matchCount = recentProgress.filter(p => {
      const pDate = new Date(p.updatedAt).toISOString().split('T')[0];
      return pDate === dateStr;
    }).length;

    dailyViews.push({
      name: dayStr,
      date: dateStr,
      views: matchCount,
      streams: matchCount
    });
  }

  return {
    realtimePoints,
    dailyViews
  };
}
