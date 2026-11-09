'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Activity, Users, ArrowUp, ArrowDown, Wifi, WifiOff, HardDriveDownload, Radio } from 'lucide-react';

interface TorrentHealth {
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

interface HealthHistory {
  [torrentId: string]: { timestamp: number; seeders: number; leechers: number; viewers: number }[];
}

function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '0 KB/s';
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

function MiniGraph({ 
  data, 
  dataKey, 
  color 
}: { 
  data: { timestamp: number; [key: string]: number }[]; 
  dataKey: string; 
  color: string 
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle edge case of single data point or empty data
    const points = (!data || data.length === 0) 
      ? [{ timestamp: Date.now(), [dataKey]: 0 }, { timestamp: Date.now() + 1, [dataKey]: 0 }]
      : data.length === 1 
        ? [data[0], data[0]] 
        : data;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 180;
    const h = canvas.clientHeight || 56;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const values = points.map(d => (d[dataKey] as number) || 0);
    const max = Math.max(...values, 1);
    const min = 0;
    const range = max - min || 1;

    ctx.clearRect(0, 0, w, h);

    // Fill gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, color + '35');
    grad.addColorStop(1, color + '00');

    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < points.length; i++) {
      const x = (i / (points.length - 1)) * w;
      const y = h - ((values[i] - min) / range) * (h * 0.72) - 4;
      if (i === 0) ctx.lineTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Glowing line
    ctx.beginPath();
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    for (let i = 0; i < points.length; i++) {
      const x = (i / (points.length - 1)) * w;
      const y = h - ((values[i] - min) / range) * (h * 0.72) - 4;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Latest dot
    if (points.length > 0) {
      const lastX = w - 2;
      const lastY = h - ((values[values.length - 1] - min) / range) * (h * 0.72) - 4;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.shadowBlur = 10;
      ctx.shadowColor = color;
      ctx.fill();
    }
  }, [data, dataKey, color]);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
}

export default function TorrentHealthDashboard() {
  const [torrents, setTorrents] = useState<TorrentHealth[]>([]);
  const [history, setHistory] = useState<HealthHistory>({});
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'connected' | 'reconnecting'>('connected');
  const [graphMetric, setGraphMetric] = useState<'seeders' | 'leechers' | 'viewers'>('seeders');
  const [lastSeq, setLastSeq] = useState(0);
  const [dhtStats, setDhtStats] = useState<{ running: boolean; nodeCount: number; port: number } | null>(null);
  const [trackerStats, setTrackerStats] = useState<{ total: number; healthy: number } | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const MAX_HISTORY = 60; // Keep last 60 data points

  const updateHistory = useCallback((newData: TorrentHealth[]) => {
    const now = Date.now();
    setHistory(prev => {
      const next = { ...prev };
      for (const t of newData) {
        const existing = next[t.id] || [];
        const point = { timestamp: now, seeders: t.seeders, leechers: t.leechers, viewers: t.viewers };
        next[t.id] = [...existing.slice(-MAX_HISTORY + 1), point];
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let reconnectTimer: NodeJS.Timeout;

    const connect = () => {
      setStatus('reconnecting');
      const es = new EventSource('/api/admin/torrents/health/live');
      eventSourceRef.current = es;

      es.onopen = () => setStatus('connected');

      es.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.seq > lastSeq) {
            setLastSeq(parsed.seq);
            setTorrents(parsed.data);

            if (parsed.dht) setDhtStats(parsed.dht);
            if (parsed.trackers) setTrackerStats(parsed.trackers);

            if (parsed.type === 'snapshot' && parsed.history) {
              setHistory(parsed.history);
            } else {
              updateHistory(parsed.data);
            }
          }
        } catch (err) {}
      };

      es.onerror = () => {
        setStatus('reconnecting');
        es.close();
        reconnectTimer = setTimeout(connect, 3000);
      };
    };

    connect();

    return () => {
      eventSourceRef.current?.close();
      clearTimeout(reconnectTimer);
    };
  }, [lastSeq, updateHistory]);

  const filtered = torrents.filter(t => {
    if (!search) return true;
    const q = search.toLowerCase();
    if (/^\d+$/.test(search) && t.tmdbId !== null) {
      return t.tmdbId.toString().includes(search);
    }
    return (
      t.title.toLowerCase().includes(q) ||
      (t.mediaTitle?.toLowerCase().includes(q) ?? false) ||
      t.infoHash.toLowerCase().includes(q)
    );
  });

  const totalSeeders = filtered.reduce((sum, t) => sum + t.seeders, 0);
  const totalLeechers = filtered.reduce((sum, t) => sum + t.leechers, 0);
  const totalViewers = filtered.reduce((sum, t) => sum + t.viewers, 0);
  const activeStreamsCount = filtered.filter(t => t.isActive).length;

  const metricColors = {
    seeders: '#22c55e',
    leechers: '#f97316',
    viewers: '#3b82f6'
  };

  return (
    <div className="space-y-6">
      {/* Header stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-black/40 border border-white/10 rounded-2xl p-5 shadow-xl">
          <div className="text-xs uppercase font-semibold text-white/40 mb-1 flex items-center justify-between">
            <span>Total Torrents</span>
            <Radio size={14} className="text-white/30" />
          </div>
          <div className="text-3xl font-extrabold text-white tracking-tight">{filtered.length}</div>
          <div className="text-xs text-white/40 mt-1">{activeStreamsCount} actively streaming</div>
        </div>

        <div className="bg-black/40 border border-green-500/20 rounded-2xl p-5 shadow-xl">
          <div className="text-xs uppercase font-semibold text-green-400/60 mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5"><ArrowUp size={13} /> Swarm Seeders</span>
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          </div>
          <div className="text-3xl font-extrabold text-green-400 tracking-tight">{totalSeeders.toLocaleString()}</div>
          <div className="text-xs text-green-400/50 mt-1">Total active uploaders</div>
        </div>

        <div className="bg-black/40 border border-orange-500/20 rounded-2xl p-5 shadow-xl">
          <div className="text-xs uppercase font-semibold text-orange-400/60 mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5"><ArrowDown size={13} /> Swarm Leechers</span>
            <span className="w-2 h-2 rounded-full bg-orange-400" />
          </div>
          <div className="text-3xl font-extrabold text-orange-400 tracking-tight">{totalLeechers.toLocaleString()}</div>
          <div className="text-xs text-orange-400/50 mt-1">Peers downloading</div>
        </div>

        <div className="bg-black/40 border border-blue-500/20 rounded-2xl p-5 shadow-xl">
          <div className="text-xs uppercase font-semibold text-blue-400/60 mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5"><Users size={13} /> App Viewers</span>
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-ping" />
          </div>
          <div className="text-3xl font-extrabold text-blue-400 tracking-tight">{totalViewers.toLocaleString()}</div>
          <div className="text-xs text-blue-400/50 mt-1">Live in-player streams</div>
        </div>
      </div>

      {/* Subsystem Swarm Optimization Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-black/30 border border-white/5 rounded-xl text-xs text-white/60">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-semibold text-white/80">Mainline DHT:</span>
          <span>{dhtStats?.running ? `Online (${dhtStats.nodeCount} cached nodes)` : 'Active'}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400" />
          <span className="font-semibold text-white/80">Announce Trackers:</span>
          <span>{trackerStats ? `${trackerStats.healthy}/${trackerStats.total} responsive` : 'Multi-tier active'}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-purple-400" />
          <span className="font-semibold text-white/80">Swarm Protocol:</span>
          <span>Reciprocal Uploads (25 slots) • PEX Active</span>
        </div>
      </div>

      {/* Control Bar: Search + Graph Metric Switcher + Status */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-black/40 border border-white/10 p-4 rounded-2xl shadow-xl">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by title, TMDB ID, or infohash..."
            className="w-full bg-black/60 border border-white/10 rounded-xl py-2 pl-10 pr-4 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="flex items-center gap-3">
          {/* Graph Metric Toggle */}
          <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 text-xs">
            <span className="text-[11px] font-medium text-white/40 px-2.5">Sparkline:</span>
            <button
              onClick={() => setGraphMetric('seeders')}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                graphMetric === 'seeders' ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'text-white/50 hover:text-white'
              }`}
            >
              Seeders
            </button>
            <button
              onClick={() => setGraphMetric('leechers')}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                graphMetric === 'leechers' ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' : 'text-white/50 hover:text-white'
              }`}
            >
              Leechers
            </button>
            <button
              onClick={() => setGraphMetric('viewers')}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                graphMetric === 'viewers' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-white/50 hover:text-white'
              }`}
            >
              Viewers
            </button>
          </div>

          {/* SSE Live Status */}
          <div className={`flex items-center gap-2 text-xs px-3.5 py-2 rounded-xl border ${
            status === 'connected' 
              ? 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10' 
              : 'border-yellow-500/30 text-yellow-500 bg-yellow-500/10 animate-pulse'
          }`}>
            {status === 'connected' ? <Wifi size={14} className="animate-pulse" /> : <WifiOff size={14} />}
            <span className="font-semibold">{status === 'connected' ? 'Live (3s SSE)' : 'Reconnecting...'}</span>
          </div>
        </div>
      </div>

      {/* Torrent rows */}
      <div className="space-y-3">
        {filtered.length === 0 && (
          <div className="text-center py-16 text-white/30 border border-white/10 border-dashed rounded-2xl">
            <Activity className="w-8 h-8 mx-auto mb-3 opacity-30" />
            {torrents.length === 0 ? 'Connecting to realtime swarm telemetry...' : 'No torrents match your search.'}
          </div>
        )}

        {filtered.map(torrent => {
          const healthScore = torrent.seeders > 5 ? 'healthy' : torrent.seeders > 0 ? 'weak' : 'dead';
          const healthColor = healthScore === 'healthy' ? 'border-emerald-500/20' : healthScore === 'weak' ? 'border-amber-500/20' : 'border-white/10';
          const healthDot = healthScore === 'healthy' ? 'bg-emerald-500' : healthScore === 'weak' ? 'bg-amber-500' : 'bg-white/40';
          const torrentHistory = history[torrent.id] || [];

          return (
            <div 
              key={torrent.id} 
              className={`bg-black/30 border ${healthColor} rounded-2xl p-4 md:p-5 transition-all hover:bg-black/50 shadow-lg`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center gap-5">
                {/* Info */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div className={`w-2.5 h-2.5 rounded-full ${healthDot} ${healthScore === 'healthy' ? 'animate-pulse' : ''}`} />
                    <h3 className="text-white font-bold truncate text-base">{torrent.mediaTitle || torrent.title}</h3>
                    <span className="text-[10px] bg-white/10 text-white/60 px-2 py-0.5 rounded-md border border-white/10 font-semibold uppercase">{torrent.resolution}</span>
                    {torrent.isActive && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
                        STREAMING
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-white/40 flex-wrap">
                    <span className="font-mono text-white/50">{torrent.infoHash.slice(0, 16)}...</span>
                    {torrent.tmdbId && (
                      <span className="bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded border border-blue-500/20 font-mono text-[11px]">
                        TMDB {torrent.tmdbId}
                      </span>
                    )}
                    {torrent.downloadSpeed !== undefined && torrent.downloadSpeed > 0 && (
                      <span className="text-cyan-400 font-mono font-semibold flex items-center gap-1">
                        <HardDriveDownload size={12} />
                        ↓ {formatSpeed(torrent.downloadSpeed)}
                      </span>
                    )}
                    {torrent.lastCheckedAt && (
                      <span>Updated {new Date(torrent.lastCheckedAt).toLocaleTimeString()}</span>
                    )}
                  </div>
                </div>

                {/* Stats badges */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-center px-4 py-2 bg-green-500/10 border border-green-500/20 rounded-xl min-w-[76px]">
                    <div className="text-lg font-extrabold text-green-400">{torrent.seeders}</div>
                    <div className="text-[10px] text-green-400/60 uppercase font-bold tracking-wider">Seeders</div>
                  </div>
                  <div className="text-center px-4 py-2 bg-orange-500/10 border border-orange-500/20 rounded-xl min-w-[76px]">
                    <div className="text-lg font-extrabold text-orange-400">{torrent.leechers}</div>
                    <div className="text-[10px] text-orange-400/60 uppercase font-bold tracking-wider">Leechers</div>
                  </div>
                  <div className="text-center px-4 py-2 bg-blue-500/10 border border-blue-500/20 rounded-xl min-w-[76px]">
                    <div className="text-lg font-extrabold text-blue-400">{torrent.viewers}</div>
                    <div className="text-[10px] text-blue-400/60 uppercase font-bold tracking-wider">Viewers</div>
                  </div>
                </div>

                {/* Mini Realtime Sparkline Graph */}
                <div className="w-full lg:w-48 h-14 shrink-0 bg-white/[0.02] border border-white/5 rounded-xl p-1 relative overflow-hidden">
                  <MiniGraph 
                    data={torrentHistory} 
                    dataKey={graphMetric} 
                    color={metricColors[graphMetric]} 
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
