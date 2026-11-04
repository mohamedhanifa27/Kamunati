import React from 'react';
import { PrismaClient } from '@prisma/client';
import { Link } from 'next-view-transitions';
import { Film, Edit3, Plus, Trash2, Library } from 'lucide-react';
import { getDashboardMetrics } from '@/lib/admin/metrics';
import LiveDashboardCards from '@/components/admin/LiveDashboardCards';
import LiveAnalyticsChart from '@/components/admin/LiveAnalyticsChart';

export const dynamic = 'force-dynamic';

const prisma = new PrismaClient();

export default async function AdminDashboardPage() {
  const mediaList = await prisma.media.findMany({
    orderBy: { createdAt: 'desc' },
    include: { torrents: true }
  });

  const snapshot = await getDashboardMetrics();

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-heading font-bold text-white tracking-tight">Dashboard Overview</h1>
          <p className="text-white/40 text-sm mt-1">Manage movies, collections, and torrent associations.</p>
        </div>
        <Link 
          href="/admin/media/new" 
          className="bg-white hover:bg-neutral-200 text-black px-5 py-2.5 rounded-full text-xs font-semibold tracking-wide flex items-center gap-2 transition-all duration-150 active:scale-95 shadow-md"
        >
          <Plus size={16} />
          <span>Add Media</span>
        </Link>
      </div>

      <LiveDashboardCards initialData={snapshot} />

      <div>
        <LiveAnalyticsChart />
      </div>

      {/* Apple-style Squircle Table Container */}
      <div className="bg-white/[0.02] border border-white/[0.08] rounded-3xl overflow-hidden shadow-2xl backdrop-blur-xl">
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white tracking-tight">Recent Media Titles</h2>
          <span className="text-xs text-white/40">{mediaList.length} total titles</span>
        </div>

        <table className="w-full text-left text-sm text-white/80">
          <thead className="bg-white/[0.02] text-white/40 text-[11px] font-semibold uppercase tracking-wider border-b border-white/[0.06]">
            <tr>
              <th className="px-6 py-3.5">Title</th>
              <th className="px-6 py-3.5">Category</th>
              <th className="px-6 py-3.5">Torrent Status</th>
              <th className="px-6 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {mediaList.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-16 text-center text-white/30 text-sm">
                  No media found. Click "Add Media" to get started.
                </td>
              </tr>
            )}
            {mediaList.map((media) => {
              const isCol = media.category === 'COLLECTION';
              return (
                <tr key={media.id} className="hover:bg-white/[0.03] transition-colors group">
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-3.5">
                      {media.posterPath ? (
                        <img src={media.posterPath} alt={media.title} className="w-10 h-14 object-cover rounded-xl border border-white/10 shadow-sm shrink-0" />
                      ) : (
                        <div className="w-10 h-14 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center shrink-0">
                          {isCol ? <Library size={16} className="text-white/40" /> : <Film size={16} className="text-white/40" />}
                        </div>
                      )}
                      <div>
                        <span className="font-semibold text-white group-hover:text-white/90 transition-colors block text-sm">{media.title}</span>
                        <span className="text-xs text-white/40 block mt-0.5">{isCol && media.yearRange ? media.yearRange : (media.releaseYear || 'Unknown Year')}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3.5">
                    <span className="bg-white/[0.06] px-2.5 py-1 rounded-full text-[10px] tracking-wider uppercase border border-white/[0.08] font-semibold text-white/80">
                      {isCol ? 'Collection' : media.type}
                    </span>
                  </td>
                  <td className="px-6 py-3.5">
                    {media.torrents && media.torrents.length > 0 ? (
                      <span className="text-emerald-400 text-xs flex items-center gap-1.5 font-medium">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" /> Linked ({media.torrents.length})
                      </span>
                    ) : (
                      <span className="text-amber-400 text-xs flex items-center gap-1.5 font-medium">
                        <span className="w-2 h-2 rounded-full bg-amber-400" /> Pending Torrent
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link 
                        href={`/admin/media/${media.id}`} 
                        className="p-2 hover:bg-white/10 rounded-xl text-white/50 hover:text-white transition-all active:scale-95"
                        title="Edit Details"
                      >
                        <Edit3 size={16} />
                      </Link>
                      <button 
                        className="p-2 hover:bg-white/10 rounded-xl text-white/40 hover:text-white transition-all active:scale-95"
                        title="Remove"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
