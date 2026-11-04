'use client';

import React, { useState } from 'react';
import { Layers, Image as ImageIcon, HardDrive, ListTree, MessageSquare, Shield, FileText } from 'lucide-react';

import DetailsTab from './editor/DetailsTab';
import ArtworkTab from './editor/ArtworkTab';
import MediaTab from './editor/MediaTab';
import ReviewsTab from './editor/ReviewsTab';

interface MediaEditorProps {
  initialData: any;
  onSave?: (data: any) => void;
}

export default function MediaEditor({ initialData, onSave }: MediaEditorProps) {
  const [activeTab, setActiveTab] = useState('details');

  const isSeriesOrCollection = initialData?.type === 'SERIES' || initialData?.category === 'COLLECTION' || initialData?.category === 'TV_SERIES';

  const tabs = [
    { id: 'details', label: 'Details', icon: FileText },
    { id: 'artwork', disabled: !initialData?.id, label: 'Artwork', icon: ImageIcon },
    { id: 'media', disabled: !initialData?.id, label: 'Media & Torrents', icon: HardDrive },
    { id: 'seasons', label: initialData?.category === 'COLLECTION' ? 'Collection Parts' : 'Seasons & Episodes', icon: ListTree, hidden: !isSeriesOrCollection, disabled: !initialData?.id },
    { id: 'subtitles', disabled: !initialData?.id, label: 'Subtitles', icon: Layers },
    { id: 'reviews', disabled: !initialData?.id, label: 'Reviews', icon: MessageSquare },
    { id: 'rights', disabled: !initialData?.id, label: 'Rights & Publishing', icon: Shield },
  ];

  return (
    <div className="flex flex-col md:flex-row gap-6">
      {/* Sidebar Tabs - Apple Squircle Pill Navigation */}
      <div className="w-full md:w-60 shrink-0 flex flex-col gap-1.5">
        {tabs.filter(t => !t.hidden).map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => !tab.disabled && setActiveTab(tab.id)} 
              disabled={tab.disabled}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl transition-all duration-150 text-xs font-semibold text-left active:scale-[0.98] ${
                isActive 
                  ? 'bg-white text-black shadow-sm' 
                  : tab.disabled 
                    ? 'text-white/20 cursor-not-allowed' 
                    : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Icon size={16} className={isActive ? 'text-black' : 'text-white/50'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content Area - Apple Glass Card */}
      <div className="flex-1 bg-white/[0.02] border border-white/[0.08] rounded-3xl p-6 md:p-8 shadow-2xl backdrop-blur-xl min-h-[600px]">
        {activeTab === 'details' && <DetailsTab data={initialData} />}
        {activeTab === 'artwork' && <ArtworkTab data={initialData} />}
        {activeTab === 'media' && <MediaTab data={initialData} />}
        {activeTab === 'reviews' && <ReviewsTab mediaId={initialData?.id} />}
        
        {activeTab === 'seasons' && (
          <div className="text-white/50 text-sm py-12 text-center">
            {initialData?.category === 'COLLECTION' ? 'Collection Parts Manager' : 'Seasons & Episodes Manager'}
            <p className="text-xs text-white/30 mt-2">Parts and episodes are managed automatically through TMDB and torrent file indexing.</p>
          </div>
        )}
        {activeTab === 'subtitles' && <div className="text-white/50 text-sm py-12 text-center">Subtitles Manager</div>}
        {activeTab === 'rights' && <div className="text-white/50 text-sm py-12 text-center">Rights & Publishing Manager</div>}
      </div>
    </div>
  );
}
