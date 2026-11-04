'use client';

import React, { useState, useEffect } from 'react';
import { featureFlags } from '@/lib/featureFlags';
import { ArrowUpRight, Activity, Users, Radio, Database, HardDriveDownload } from 'lucide-react';

export interface DashboardMetricsData {
  totalTitles: number;
  published: number;
  pendingTorrents: number;
  activeUsers: number;
  totalTorrents?: number;
  healthyTorrents?: number;
  activeStreams?: number;
  downloadBps?: number;
  uploadBps?: number;
  engineActiveTorrents?: number;
}

function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '0.0 KB/s';
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

export default function LiveDashboardCards({ initialData }: { initialData: DashboardMetricsData }) {
  const [data, setData] = useState<DashboardMetricsData>(initialData);
  const [status, setStatus] = useState<'connected' | 'reconnecting'>('connected');
  const [lastSeq, setLastSeq] = useState(0);

  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimer: NodeJS.Timeout;

    const connect = () => {
      setStatus('reconnecting');
      eventSource = new EventSource('/api/admin/metrics/live');
      
      eventSource.onopen = () => {
        setStatus('connected');
      };

      eventSource.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.seq > lastSeq) {
            setData(parsed.data);
            setLastSeq(parsed.seq);
          }
        } catch (err) {}
      };

      eventSource.onerror = () => {
        setStatus('reconnecting');
        eventSource?.close();
        reconnectTimer = setTimeout(connect, 3000);
      };
    };

    connect();

    return () => {
      if (eventSource) eventSource.close();
      clearTimeout(reconnectTimer);
    };
  }, [lastSeq]);

  const totalTorrents = data.totalTorrents ?? 0;
  const healthyTorrents = data.healthyTorrents ?? 0;
  const healthRate = totalTorrents > 0 ? Math.round((healthyTorrents / totalTorrents) * 100) : 0;

  const cards = [
    {
      label: 'Total Media',
      value: data.totalTitles.toLocaleString(),
      subtext: `${data.published} published • ${data.pendingTorrents} unlinked`,
      icon: Database,
      accent: 'text-primary',
      border: 'border-primary/20',
      badge: 'Catalog'
    },
    {
      label: 'Torrent Swarms',
      value: totalTorrents.toLocaleString(),
      subtext: `${healthyTorrents} active (${healthRate}% healthy)`,
      icon: Radio,
      accent: 'text-emerald-400',
      border: 'border-emerald-500/20',
      badge: 'P2P Network'
    },
    {
      label: 'Active Viewers',
      value: data.activeUsers.toLocaleString(),
      subtext: `${data.activeStreams || 0} active stream sessions`,
      icon: Users,
      accent: 'text-blue-400',
      border: 'border-blue-500/20',
      badge: 'Realtime'
    },
    {
      label: 'Network Throughput',
      value: formatSpeed(data.downloadBps),
      subtext: `↑ ${formatSpeed(data.uploadBps)} swarm seeding`,
      icon: HardDriveDownload,
      accent: 'text-cyan-400',
      border: 'border-cyan-500/20',
      badge: 'Live Engine'
    }
  ];

  return (
    <div className="space-y-3 mb-8">
      {/* Realtime Bar */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2 text-xs text-white/50">
          <Activity size={14} className="text-primary animate-pulse" />
          <span>Realtime System Telemetry</span>
        </div>
        <div className="flex items-center gap-2">
          {status === 'connected' ? (
            <div className="inline-flex items-center gap-2 text-[11px] px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>Live Sync (3s SSE)</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-[11px] px-3 py-1 rounded-full border border-yellow-500/30 bg-yellow-500/10 text-yellow-400 font-medium animate-pulse">
              <span className="w-2 h-2 rounded-full bg-yellow-400" />
              <span>Reconnecting Stream...</span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div 
              key={c.label} 
              className={`bg-white/[0.02] border ${status === 'reconnecting' ? 'border-amber-500/20 opacity-80' : 'border-white/[0.08]'} backdrop-blur-xl rounded-3xl p-6 shadow-xl flex flex-col justify-between transition-all hover:bg-white/[0.04] hover:border-white/20 group`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider font-semibold text-white/40">{c.label}</span>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/5 text-white/60 border border-white/10 group-hover:border-white/20 transition-colors">
                  {c.badge}
                </span>
              </div>
              <div className="flex items-baseline justify-between mt-1 mb-2">
                <span className={`text-3xl font-heading font-extrabold ${c.accent} tracking-tight`}>
                  {c.value}
                </span>
                <div className="p-2 rounded-xl bg-white/5 text-white/50 group-hover:text-white group-hover:bg-white/10 transition-colors">
                  <Icon size={18} />
                </div>
              </div>
              <div className="text-xs text-white/50 font-medium">
                {c.subtext}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
