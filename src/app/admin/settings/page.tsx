import React from 'react';
import { PrismaClient } from '@prisma/client';
import { Link } from 'next-view-transitions';
import { Settings, Server, Radio, Database, ShieldCheck, Cpu, Sparkles, SlidersHorizontal, ArrowUpRight } from 'lucide-react';
import { featureFlags } from '@/lib/featureFlags';
import { getHeroBannerConfig } from '@/lib/heroBannerConfig';

export const dynamic = 'force-dynamic';

const prisma = new PrismaClient();

export default async function AdminSettingsPage() {
  const [mediaCount, torrentCount, userCount, heroConfig] = await Promise.all([
    prisma.media.count(),
    prisma.torrentSource.count(),
    prisma.user.count(),
    getHeroBannerConfig(prisma),
  ]);

  let pinnedTitle: string | null = null;
  if (heroConfig.pinnedMediaId) {
    const pinnedMedia = await prisma.media.findUnique({
      where: { id: heroConfig.pinnedMediaId },
      select: { title: true },
    });
    pinnedTitle = pinnedMedia?.title || null;
  }

  const activePagesCount = Object.values(heroConfig.enabledPages).filter(Boolean).length;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-20">
      <div>
        <h1 className="text-3xl font-bold text-white font-heading">System & Engine Settings</h1>
        <p className="text-white/40 text-sm mt-1">Configure telemetry, monitor streaming engine connections, and view platform flags.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Engine Configuration */}
        <div className="bg-black/40 border border-white/10 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-3 text-primary">
            <Server size={22} />
            <h2 className="text-lg font-bold text-white">Torrent Engine Status</h2>
          </div>
          <p className="text-sm text-white/50">
            The streaming engine runs on port 8080 and handles peer-to-peer WebTorrent swarms with zerolatency transcoding.
          </p>
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-sm py-2 border-b border-white/5">
              <span className="text-white/60">Engine Port</span>
              <span className="font-mono text-white bg-white/10 px-2 py-0.5 rounded text-xs">8080</span>
            </div>
            <div className="flex items-center justify-between text-sm py-2 border-b border-white/5">
              <span className="text-white/60">Frontend Proxy</span>
              <span className="font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded text-xs">/api/v1/stream</span>
            </div>
            <div className="flex items-center justify-between text-sm py-2 border-b border-white/5">
              <span className="text-white/60">SSE Telemetry Cadence</span>
              <span className="font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded text-xs">3000 ms (Realtime)</span>
            </div>
            <div className="flex items-center justify-between text-sm py-2">
              <span className="text-white/60">Transcoder Strategy</span>
              <span className="font-mono text-violet-400 bg-violet-500/10 px-2 py-0.5 rounded text-xs">Direct MP4 / Fastify Zerolatency</span>
            </div>
          </div>
        </div>

        {/* Database & Catalog */}
        <div className="bg-black/40 border border-white/10 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-3 text-cyan-400">
            <Database size={22} />
            <h2 className="text-lg font-bold text-white">Database & Catalog</h2>
          </div>
          <p className="text-sm text-white/50">
            Persistent storage powered by SQLite and Prisma ORM for media titles, torrent associations, and watch telemetry.
          </p>
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-sm py-2 border-b border-white/5">
              <span className="text-white/60">Catalog Media Titles</span>
              <span className="font-bold text-white">{mediaCount.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between text-sm py-2 border-b border-white/5">
              <span className="text-white/60">Linked Torrent Sources</span>
              <span className="font-bold text-white">{torrentCount.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between text-sm py-2">
              <span className="text-white/60">Registered Accounts</span>
              <span className="font-bold text-white">{userCount.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Hero Banner Control Summary */}
      <div className="bg-black/40 border border-white/10 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-white">
            <Sparkles size={22} className="text-white" />
            <div>
              <h2 className="text-lg font-bold text-white">Hero Banner & Billboard Status</h2>
              <p className="text-sm text-white/50">Admin authority over hero visibility, smart selection, and page placement.</p>
            </div>
          </div>
          <Link
            href="/admin/rows"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 text-xs font-semibold transition-all active:scale-95"
          >
            <span>Open Customizer</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
            <span className="text-xs text-white/40 font-medium uppercase tracking-wider block">Global State</span>
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${heroConfig.isEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-white/30'}`} />
              <span className="font-semibold text-white text-sm">
                {heroConfig.isEnabled ? 'Hero Kept (Active)' : 'Hero Removed (Disabled)'}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
            <span className="text-xs text-white/40 font-medium uppercase tracking-wider block">Featured Title</span>
            <p className="font-semibold text-white text-sm truncate">
              {pinnedTitle ? `Pinned: ${pinnedTitle}` : 'Auto-Select Active'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
            <span className="text-xs text-white/40 font-medium uppercase tracking-wider block">Active Page Views</span>
            <p className="font-semibold text-white text-sm">
              {heroConfig.isEnabled ? `${activePagesCount} / 5 Pages Enabled` : 'Disabled Globally'}
            </p>
          </div>
        </div>
      </div>

      {/* Feature Flags */}
      <div className="bg-black/40 border border-white/10 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-3 text-emerald-400">
          <Cpu size={22} />
          <h2 className="text-lg font-bold text-white">Active System Flags</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
          {Object.entries(featureFlags).map(([key, value]) => (
            <div key={key} className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/5 text-xs">
              <span className="font-mono text-white/70">{key}</span>
              <span className={`px-2 py-0.5 rounded font-semibold ${
                value ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-white/40'
              }`}>
                {value ? 'ACTIVE' : 'OFF'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
