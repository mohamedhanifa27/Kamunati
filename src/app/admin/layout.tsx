'use client';

import React, { useEffect, useState } from 'react';
import { useTransitionRouter as useRouter } from 'next-view-transitions';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Clapperboard, Activity, Users, Settings, Search, Bell, LogOut, MessageSquare, SlidersHorizontal, ShieldCheck } from 'lucide-react';
import { Link } from 'next-view-transitions';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    setIsAuthorized(true);
  }, [router]);

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#09090c] flex items-center justify-center text-white/50 text-sm">
        Authenticating...
      </div>
    );
  }

  const navItems = [
    { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/admin/media', label: 'Media Library', icon: Clapperboard },
    { href: '/admin/rows', label: 'Landing Rows', icon: SlidersHorizontal },
    { href: '/admin/reviews', label: 'Reviews', icon: MessageSquare },
    { href: '/admin/torrents', label: 'Torrent Health', icon: Activity },
    { href: '/admin/users', label: 'Users', icon: Users },
    { href: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="admin-root min-h-screen bg-[#09090c] text-white flex selection:bg-white/20">
      {/* Sidebar - Apple Translucent Squircle Container */}
      <aside className="w-64 bg-neutral-900/60 backdrop-blur-2xl border-r border-white/[0.08] flex flex-col z-20 shrink-0">
        <div className="h-16 flex items-center justify-between px-6 border-b border-white/[0.06]">
          <Link href="/admin" className="flex items-center gap-2 group">
            <img src="/logo.svg" alt="Kamunati" className="h-7 object-contain opacity-90 group-hover:opacity-100 transition-opacity" />
            <span className="text-[10px] font-bold text-white/80 uppercase tracking-widest bg-white/[0.08] px-2 py-0.5 rounded-full border border-white/[0.08]">
              Admin
            </span>
          </Link>
        </div>
        
        <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-medium transition-all duration-150 active:scale-[0.98] ${
                  isActive
                    ? 'bg-white text-black shadow-sm font-semibold admin-nav-active'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Icon size={18} className={isActive ? 'text-black' : 'text-white/60'} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        
        {/* Exit Admin - Neutral Apple style (No red) */}
        <div className="p-4 border-t border-white/[0.06]">
          <button 
            onClick={() => router.push('/')}
            className="flex items-center gap-3 px-4 py-2.5 w-full rounded-2xl text-xs font-semibold text-white/60 hover:text-white hover:bg-white/[0.06] transition-all duration-150 active:scale-[0.98]"
          >
            <LogOut size={16} /> Exit to Site
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
        {/* Frosted Apple Header */}
        <header className="h-16 bg-[#0a0a0e]/70 backdrop-blur-2xl border-b border-white/[0.06] flex items-center justify-between px-8 z-10 shrink-0">
          <div className="relative group w-80">
            <div className="relative z-10 flex items-center bg-white/[0.04] backdrop-blur-md rounded-full px-4 py-2 border border-white/[0.08] focus-within:border-white/20 focus-within:bg-white/[0.07] transition-all">
              <Search size={16} className="text-white/40 group-focus-within:text-white transition-colors" />
              <input 
                type="text" 
                placeholder="Search media, torrents, or users..." 
                className="bg-transparent border-none outline-none text-xs text-white ml-3 w-full placeholder:text-white/30"
              />
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-xs text-white/60 bg-white/[0.04] px-3.5 py-1.5 rounded-full border border-white/[0.08]">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              System Healthy
            </div>
            <button className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-center text-white/60 hover:text-white transition-all active:scale-95">
              <Bell size={15} />
            </button>
            <div 
              title="Admin Account"
              className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center font-bold text-xs shadow-sm"
            >
              <ShieldCheck size={16} />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-8 relative bg-[#09090c]">
          {children}
        </main>
      </div>
    </div>
  );
}
