'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { Activity, Wifi, Radio, BarChart3, TrendingUp } from 'lucide-react';

interface ActivityPoint {
  timestamp: number;
  time: string;
  downloadSpeed: number; // bps
  uploadSpeed: number; // bps
  activeStreams: number;
  activeUsers: number;
  bandwidthKbps: number;
}

interface DailyPoint {
  name: string;
  date: string;
  views: number;
  streams: number;
}

function formatSpeed(bytesPerSec: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '0.0 KB/s';
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

const CustomTooltip = ({ active, payload, label, mode }: any) => {
  if (active && payload && payload.length) {
    const item = payload[0].payload;
    return (
      <div className="bg-[#0e0e14]/95 backdrop-blur-xl border border-white/15 p-3.5 rounded-xl shadow-2xl animate-in fade-in zoom-in-95 duration-150 text-xs">
        <p className="text-white/40 mb-1.5 font-mono">{label || item.time || item.name}</p>
        {mode === 'bandwidth' && (
          <div className="space-y-1">
            <p className="font-semibold text-cyan-400 flex items-center justify-between gap-4">
              <span>Download:</span>
              <span className="font-mono">{formatSpeed(item.downloadSpeed)}</span>
            </p>
            <p className="font-semibold text-violet-400 flex items-center justify-between gap-4">
              <span>Upload:</span>
              <span className="font-mono">{formatSpeed(item.uploadSpeed)}</span>
            </p>
          </div>
        )}
        {mode === 'streams' && (
          <div className="space-y-1">
            <p className="font-semibold text-emerald-400 flex items-center justify-between gap-4">
              <span>Active Streams:</span>
              <span className="font-mono">{item.activeStreams}</span>
            </p>
            <p className="font-semibold text-blue-400 flex items-center justify-between gap-4">
              <span>Active Viewers:</span>
              <span className="font-mono">{item.activeUsers}</span>
            </p>
          </div>
        )}
        {mode === 'weekly' && (
          <p className="font-semibold text-white flex items-center justify-between gap-4">
            <span>Views:</span>
            <span className="font-mono text-primary">{item.views}</span>
          </p>
        )}
      </div>
    );
  }
  return null;
};

export default function LiveAnalyticsChart() {
  const [mode, setMode] = useState<'bandwidth' | 'streams' | 'weekly'>('bandwidth');
  const [realtimeData, setRealtimeData] = useState<ActivityPoint[]>([]);
  const [dailyData, setDailyData] = useState<DailyPoint[]>([]);
  const [status, setStatus] = useState<'connected' | 'reconnecting'>('connected');
  const [lastSeq, setLastSeq] = useState(0);

  const MAX_POINTS = 30; // 30 points at 3s = 90 seconds rolling window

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
            setLastSeq(parsed.seq);

            if (parsed.type === 'snapshot' && parsed.timeline) {
              if (parsed.timeline.realtimePoints) {
                setRealtimeData(parsed.timeline.realtimePoints);
              }
              if (parsed.timeline.dailyViews) {
                setDailyData(parsed.timeline.dailyViews);
              }
            } else if (parsed.type === 'delta' && parsed.point) {
              setRealtimeData(prev => {
                const next = [...prev, parsed.point];
                if (next.length > MAX_POINTS) {
                  return next.slice(-MAX_POINTS);
                }
                return next;
              });
            }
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

  // Compute live aggregates
  const latestPoint = realtimeData[realtimeData.length - 1];
  const currentBandwidthBps = latestPoint?.downloadSpeed || 0;
  const currentStreams = latestPoint?.activeStreams || 0;
  const currentUsers = latestPoint?.activeUsers || 0;

  const peakBandwidth = realtimeData.reduce((max, p) => Math.max(max, p.downloadSpeed), 0);
  const avgBandwidth = realtimeData.length > 0 
    ? Math.round(realtimeData.reduce((sum, p) => sum + p.downloadSpeed, 0) / realtimeData.length)
    : 0;

  const totalWeeklyViews = dailyData.reduce((sum, d) => sum + d.views, 0);

  // Pick chart data and keys based on mode
  let chartData: any[] = [];
  let dataKey = 'bandwidthKbps';
  let primaryColor = '#06B6D4';
  let gradientId = 'gradBandwidth';
  let title = 'Streaming Network Bandwidth';
  let headline = formatSpeed(currentBandwidthBps);
  let subtext = `Peak: ${formatSpeed(peakBandwidth)} • Window Average: ${formatSpeed(avgBandwidth)}`;

  if (mode === 'bandwidth') {
    chartData = realtimeData.map(p => ({
      ...p,
      value: Math.round(p.downloadSpeed / 1024) // in KB/s
    }));
    dataKey = 'value';
    primaryColor = '#06B6D4';
    gradientId = 'gradBandwidth';
    title = 'Realtime Swarm Bandwidth';
    headline = formatSpeed(currentBandwidthBps);
    subtext = `Peak: ${formatSpeed(peakBandwidth)} • Rolling Avg: ${formatSpeed(avgBandwidth)}`;
  } else if (mode === 'streams') {
    chartData = realtimeData.map(p => ({
      ...p,
      value: p.activeStreams
    }));
    dataKey = 'value';
    primaryColor = '#10B981';
    gradientId = 'gradStreams';
    title = 'Active Streaming Sessions';
    headline = `${currentStreams} Active Stream${currentStreams === 1 ? '' : 's'}`;
    subtext = `${currentUsers} registered active viewer${currentUsers === 1 ? '' : 's'} in swarms`;
  } else {
    chartData = dailyData.map(d => ({
      ...d,
      value: d.views,
    }));
    dataKey = 'value';
    primaryColor = '#8B5CF6';
    gradientId = 'gradWeekly';
    title = 'Platform Views (Last 7 Days)';
    headline = `${totalWeeklyViews.toLocaleString()} Total View${totalWeeklyViews === 1 ? '' : 's'}`;
    subtext = 'Aggregate playback activity over the last 7 days';
  }

  return (
    <div className="w-full flex flex-col p-6 md:p-7 bg-white/[0.02] backdrop-blur-xl border border-white/[0.08] rounded-3xl shadow-2xl relative overflow-hidden">
      {/* Glow behind graph */}
      <div 
        className="absolute -top-20 -left-20 w-72 h-72 rounded-full opacity-15 blur-3xl pointer-events-none"
        style={{ background: primaryColor }}
      />

      {/* Header with Title and Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 z-10">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-white/60 uppercase tracking-wider">{title}</h3>
            {mode !== 'weekly' && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                REALTIME
              </span>
            )}
          </div>
          <p className="text-3xl font-heading font-extrabold text-white mt-1 tracking-tight">{headline}</p>
          <p className="text-xs text-white/50 mt-1">{subtext}</p>
        </div>

        {/* Mode Selector */}
        <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-1 self-start sm:self-auto">
          <button
            onClick={() => setMode('bandwidth')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
              mode === 'bandwidth' 
                ? 'bg-primary text-white shadow-[0_0_12px_rgba(80,26,150,0.5)]' 
                : 'text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <Radio size={13} />
            <span>Bandwidth</span>
          </button>
          <button
            onClick={() => setMode('streams')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
              mode === 'streams' 
                ? 'bg-primary text-white shadow-[0_0_12px_rgba(80,26,150,0.5)]' 
                : 'text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <Activity size={13} />
            <span>Live Streams</span>
          </button>
          <button
            onClick={() => setMode('weekly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
              mode === 'weekly' 
                ? 'bg-primary text-white shadow-[0_0_12px_rgba(80,26,150,0.5)]' 
                : 'text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <BarChart3 size={13} />
            <span>7-Day Views</span>
          </button>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="w-full h-72 min-h-[280px] z-10">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
          >
            <defs>
              <linearGradient id="gradBandwidth" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="gradStreams" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#10B981" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="gradWeekly" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis 
              dataKey={mode === 'weekly' ? 'name' : 'time'} 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }}
              dy={10}
              interval="preserveStartEnd"
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }}
              tickFormatter={(v) => {
                if (mode === 'bandwidth') {
                  if (v >= 1024) return `${(v / 1024).toFixed(1)}M`;
                  return `${v}K`;
                }
                return v.toString();
              }}
            />
            <Tooltip content={<CustomTooltip mode={mode} />} cursor={{ stroke: 'rgba(255,255,255,0.15)', strokeWidth: 1 }} />
            <Area 
              type="monotone" 
              dataKey={dataKey} 
              stroke={primaryColor} 
              strokeWidth={2.5}
              fill={`url(#${gradientId})`} 
              isAnimationActive={false}
              activeDot={{ r: 5, fill: primaryColor, stroke: '#fff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
