// [RECTIFICATION:SINGLE_FILE_SERIES_EPISODES]
/**
 * Series Episode Resolver for Single-File and Multi-File Series Streams.
 * Automatically analyzes TV series metadata, embedded chapters, torrent file lists,
 * and filename patterns to map and stream individual episodes.
 */

export interface EpisodeMetadata {
  id: string;
  episodeNumber: number;
  seasonNumber?: number;
  title?: string | null;
  overview?: string | null;
  stillPath?: string | null;
  duration?: number | null; // in minutes
  torrents?: any[];
}

export interface ChapterMetadata {
  id: number | string;
  title: string;
  start: number; // in seconds
  end: number;   // in seconds
}

export interface ResolvedEpisode {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string | null;
  stillPath: string | null;
  startTimeSec: number;
  endTimeSec: number;
  durationSec: number;
  formattedStart: string;
  formattedEnd: string;
  formattedDuration: string;
  hasDistinctTorrent: boolean;
  fileIndex?: number;
  isMultiFile?: boolean;
}

export interface TorrentFileItem {
  index: number;
  name: string;
  path?: string;
  length?: number;
}

export function formatTimeSec(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;

  if (h > 0) {
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function formatDurationMinutes(sec: number): string {
  const mins = Math.max(1, Math.round(sec / 60));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  }
  return `${mins}m`;
}

/**
 * Checks whether a given filename is a playable video file.
 */
export function isVideoFile(filename: string, sizeInBytes?: number): boolean {
  if (!filename) return false;
  const lower = filename.toLowerCase();
  
  const videoExts = ['.mkv', '.mp4', '.avi', '.mov', '.webm', '.ts', '.m4v', '.wmv'];
  const hasExt = videoExts.some(ext => lower.endsWith(ext));
  if (!hasExt) return false;

  // Exclude tiny sample files (< 40MB) unless it's the only video file
  if (lower.includes('sample') && sizeInBytes && sizeInBytes < 40 * 1024 * 1024) {
    return false;
  }
  
  return true;
}

/**
 * Cleans raw filename text into a human-readable title.
 */
export function cleanEpisodeTitle(raw: string): string {
  if (!raw) return '';
  let t = raw;

  // Strip quality & resolution tags
  t = t.replace(/\b(2160p|1080p|1080i|720p|576p|480p|4k|uhd|fhd|hd|sd|hdr10\+?|hdr|dv|dolby\s*vision)\b/gi, '');
  // Strip source & rip types & streaming services
  t = t.replace(/\b(web-?dl|webrip|web|bluray|blu-ray|bdrip|brrip|dvdrip|hdtv|pdtv|dsr|remux|nf|amzn|atvp|dsnp|hmax|max|hulu)\b/gi, '');
  // Strip video/audio codecs & channels
  t = t.replace(/\b(x264|x265|h\.?264|h\.?265|hevc|avc|10bit|8bit|aac|ac3|eac3|dts(-hd)?|truehd|atmos|ddp?5\.1|dd5\.1|mp3)\b/gi, '');
  // Strip release groups and bracketed metadata
  t = t.replace(/\[[^\]]*\]|\([0-9]{4}\)|-[a-zA-Z0-9_]+$/g, '');
  // Replace punctuation/separators with spaces
  t = t.replace(/[._-]+/g, ' ').trim();
  // Strip leading numbering or labels that were left behind
  t = t.replace(/^(?:ep|episode|e)?\s*\d+\s*[-:.]\s*/i, '');
  t = t.replace(/\s+/g, ' ').trim();

  if (!t || t.toLowerCase() === 'complete' || t.toLowerCase() === 'season') {
    return '';
  }

  // Capitalize words nicely
  return t.replace(/\b\w/g, char => char.toUpperCase());
}

/**
 * Extracts season number, episode number, and clean title from a video filename.
 */
export function parseEpisodeFromFilename(
  rawFilename: string,
  fallbackIndex: number = 0,
  dbEpisodes?: EpisodeMetadata[]
): {
  seasonNumber: number;
  episodeNumber: number;
  title: string;
} {
  const basename = rawFilename.split(/[\\/]/).pop() || rawFilename;
  const withoutExt = basename.replace(/\.[a-z0-9]{2,4}$/i, '');

  let seasonNumber = 1;
  let episodeNumber = fallbackIndex + 1;
  let extractedTitle = '';

  // Pattern 1: S01E02, S1E3, s02e15
  const sxxExxMatch = withoutExt.match(/[sS](\d{1,2})[.\s_-]*[eE](\d{1,3})/);
  if (sxxExxMatch) {
    seasonNumber = parseInt(sxxExxMatch[1], 10);
    episodeNumber = parseInt(sxxExxMatch[2], 10);
    const afterMatch = withoutExt.slice(sxxExxMatch.index! + sxxExxMatch[0].length);
    extractedTitle = cleanEpisodeTitle(afterMatch);
  } else {
    // Pattern 2: 1x02, 02x15
    const nxnnMatch = withoutExt.match(/(?:^|[.\s_(\[-])(\d{1,2})[xX](\d{1,3})(?:[.\s_)\]-]|$)/);
    if (nxnnMatch) {
      seasonNumber = parseInt(nxnnMatch[1], 10);
      episodeNumber = parseInt(nxnnMatch[2], 10);
      const afterMatch = withoutExt.slice(nxnnMatch.index! + nxnnMatch[0].length);
      extractedTitle = cleanEpisodeTitle(afterMatch);
    } else {
      // Pattern 3: Season 1 Episode 2
      const seasonEpMatch = withoutExt.match(/season[.\s_-]*0*(\d{1,2})[.\s_-]*(?:episode|ep)[.\s_-]*0*(\d{1,3})/i);
      if (seasonEpMatch) {
        seasonNumber = parseInt(seasonEpMatch[1], 10);
        episodeNumber = parseInt(seasonEpMatch[2], 10);
        const afterMatch = withoutExt.slice(seasonEpMatch.index! + seasonEpMatch[0].length);
        extractedTitle = cleanEpisodeTitle(afterMatch);
      } else {
        // Pattern 4: Episode 02, Ep 02, E02, Part 2
        const epOnlyMatch = withoutExt.match(/(?:episode|ep|part|pt)[.\s_-]*0*(\d{1,3})/i);
        if (epOnlyMatch) {
          episodeNumber = parseInt(epOnlyMatch[1], 10);
          const afterMatch = withoutExt.slice(epOnlyMatch.index! + epOnlyMatch[0].length);
          extractedTitle = cleanEpisodeTitle(afterMatch);
        } else {
          // Pattern 5: Leading number: "01 - Pilot" or "1. Pilot"
          const leadingNumMatch = withoutExt.match(/^0*(\d{1,3})\s*[-–._\s]\s*(.*)$/);
          if (leadingNumMatch) {
            episodeNumber = parseInt(leadingNumMatch[1], 10);
            extractedTitle = cleanEpisodeTitle(leadingNumMatch[2]);
          } else {
            // Pattern 6: Standalone number surrounded by delimiters: e.g. "Series.Name.01.mkv"
            const middleNumMatch = withoutExt.match(/[._\s-]0*(\d{1,3})(?:[._\s-]|$)/);
            if (middleNumMatch) {
              episodeNumber = parseInt(middleNumMatch[1], 10);
              extractedTitle = cleanEpisodeTitle(withoutExt.replace(middleNumMatch[0], ' '));
            }
          }
        }
      }
    }
  }

  // Check if DB has official episode title for this (seasonNumber, episodeNumber)
  if (dbEpisodes && dbEpisodes.length > 0) {
    const dbMatch = dbEpisodes.find(e => 
      e.episodeNumber === episodeNumber && 
      (!e.seasonNumber || e.seasonNumber === seasonNumber)
    );
    if (dbMatch && dbMatch.title && dbMatch.title.trim().length > 0) {
      return {
        seasonNumber,
        episodeNumber,
        title: dbMatch.title.trim()
      };
    }
  }

  // If no DB match, use extracted clean title or fallback
  const finalTitle = extractedTitle || `Episode ${episodeNumber}`;

  return {
    seasonNumber,
    episodeNumber,
    title: finalTitle
  };
}

/**
 * Resolves TV series episodes when each episode is a separate file in a multi-file torrent.
 */
export function resolveSeriesEpisodesFromFiles(
  files: TorrentFileItem[],
  dbEpisodes?: EpisodeMetadata[],
  mediaTitle?: string
): ResolvedEpisode[] {
  if (!Array.isArray(files) || files.length === 0) return [];

  const videoFiles = files.filter(f => isVideoFile(f.name || f.path || '', f.length));
  if (videoFiles.length === 0) return [];

  const mapped = videoFiles.map((file, idx) => {
    const filename = file.name || file.path || '';
    const { seasonNumber, episodeNumber, title } = parseEpisodeFromFilename(filename, idx, dbEpisodes);

    // Look up DB metadata for stillPath and overview
    const dbMatch = (dbEpisodes || []).find(e => 
      e.episodeNumber === episodeNumber && 
      (!e.seasonNumber || e.seasonNumber === seasonNumber)
    );

    const formattedDuration = file.length 
      ? `${(file.length / (1024 * 1024)).toFixed(0)} MB`
      : '';

    return {
      id: `file-ep-${file.index}-${seasonNumber}-${episodeNumber}`,
      fileIndex: file.index,
      seasonNumber,
      episodeNumber,
      title: title || `Episode ${episodeNumber}`,
      overview: dbMatch?.overview || null,
      stillPath: dbMatch?.stillPath || null,
      startTimeSec: 0,
      endTimeSec: 0,
      durationSec: dbMatch?.duration ? dbMatch.duration * 60 : 0,
      formattedStart: `Ep. ${episodeNumber}`,
      formattedEnd: '',
      formattedDuration,
      hasDistinctTorrent: false,
      isMultiFile: true
    };
  });

  // Sort naturally by Season Number then Episode Number
  mapped.sort((a, b) => {
    if (a.seasonNumber !== b.seasonNumber) {
      return a.seasonNumber - b.seasonNumber;
    }
    return a.episodeNumber - b.episodeNumber;
  });

  return mapped;
}

/**
 * Determines whether a media item is a series with multiple episodes contained in a single video file.
 */
export function isSingleFileSeries(media: any, torrentFiles?: any[]): boolean {
  if (!media) return false;
  const isSeriesType = media.type === 'SERIES' || media.category === 'TV_SERIES';
  if (!isSeriesType) return false;

  // If torrent files listing is available, check video file count
  if (Array.isArray(torrentFiles) && torrentFiles.length > 0) {
    const videoFiles = torrentFiles.filter((f: any) => isVideoFile(f.name || f.path || '', f.length));
    if (videoFiles.length > 1) return false; // Multi-file series!
    if (videoFiles.length === 1) return true;  // Single-file series!
  }

  const seasons = media.seasons || [];
  const allEpisodes: any[] = [];
  seasons.forEach((s: any) => {
    if (Array.isArray(s.episodes)) allEpisodes.push(...s.episodes);
  });

  if (allEpisodes.length <= 1) return false;

  // Check if episodes have their own distinct torrent files
  const distinctTorrents = allEpisodes.filter(e => Array.isArray(e.torrents) && e.torrents.length > 0);
  if (distinctTorrents.length >= allEpisodes.length && allEpisodes.length > 1) {
    const firstHash = distinctTorrents[0]?.torrents?.[0]?.infoHash;
    const firstIdx = distinctTorrents[0]?.torrents?.[0]?.fileIndex;
    const allSame = distinctTorrents.every(e => 
      e.torrents[0]?.infoHash === firstHash && (e.torrents[0]?.fileIndex || 0) === (firstIdx || 0)
    );
    if (!allSame) {
      return false; // Real multi-file or multi-torrent separate episodes
    }
  }

  return true;
}

/**
 * Automatically maps all episodes of a TV series within a single video file.
 */
export function resolveSeriesEpisodesInSingleFile(
  episodes: EpisodeMetadata[],
  chapters?: ChapterMetadata[],
  totalDurationSec?: number,
  defaultSeasonNumber: number = 1
): ResolvedEpisode[] {
  if (!episodes || episodes.length === 0) return [];

  const sortedEpisodes = [...episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
  const numEpisodes = sortedEpisodes.length;
  const duration = (totalDurationSec && totalDurationSec > 0) ? totalDurationSec : (numEpisodes * 45 * 60);

  // Strategy 1: Check if chapters match episodes
  const validChapters = (chapters || []).filter(c => c.end > c.start);
  let matchedByChapters = false;
  const chapterBounds: { start: number; end: number }[] = [];

  if (validChapters.length >= numEpisodes) {
    const epRegex = /(?:episode|ep|part|ch|chapter)\s*0?(\d+)/i;
    let matchCount = 0;

    const indexedChapters = new Map<number, ChapterMetadata>();
    validChapters.forEach((ch, idx) => {
      const m = ch.title.match(epRegex);
      if (m && m[1]) {
        const epNum = parseInt(m[1], 10);
        if (epNum > 0 && epNum <= numEpisodes && !indexedChapters.has(epNum)) {
          indexedChapters.set(epNum, ch);
          matchCount++;
        }
      }
    });

    if (matchCount >= Math.min(2, numEpisodes)) {
      matchedByChapters = true;
      sortedEpisodes.forEach(ep => {
        const ch = indexedChapters.get(ep.episodeNumber);
        if (ch) {
          chapterBounds.push({ start: ch.start, end: ch.end });
        } else {
          const idx = ep.episodeNumber - 1;
          const start = (idx / numEpisodes) * duration;
          const end = ((idx + 1) / numEpisodes) * duration;
          chapterBounds.push({ start, end });
        }
      });
    } else if (validChapters.length === numEpisodes) {
      matchedByChapters = true;
      validChapters.forEach(ch => {
        chapterBounds.push({ start: ch.start, end: ch.end });
      });
    }
  }

  // Strategy 2: Use episode.duration if provided (convert minutes to seconds)
  const hasMetadataDurations = !matchedByChapters && sortedEpisodes.every(e => typeof e.duration === 'number' && e.duration > 0);
  let totalMetadataSec = 0;
  if (hasMetadataDurations) {
    totalMetadataSec = sortedEpisodes.reduce((acc, e) => acc + (e.duration || 0) * 60, 0);
  }

  let accumulatedSec = 0;

  return sortedEpisodes.map((ep, idx) => {
    let startSec = 0;
    let endSec = 0;

    if (matchedByChapters && chapterBounds[idx]) {
      startSec = chapterBounds[idx].start;
      endSec = chapterBounds[idx].end;
    } else if (hasMetadataDurations && totalMetadataSec > 0) {
      const scale = duration / totalMetadataSec;
      const epSec = (ep.duration || 45) * 60 * scale;
      startSec = accumulatedSec;
      endSec = Math.min(duration, accumulatedSec + epSec);
      accumulatedSec = endSec;
    } else {
      const segmentSec = duration / numEpisodes;
      startSec = idx * segmentSec;
      endSec = Math.min(duration, (idx + 1) * segmentSec);
    }

    const durationSec = Math.max(1, endSec - startSec);
    const seasonNumber = ep.seasonNumber || defaultSeasonNumber;
    const title = ep.title || `Episode ${ep.episodeNumber}`;

    return {
      id: ep.id,
      seasonNumber,
      episodeNumber: ep.episodeNumber,
      title,
      overview: ep.overview || null,
      stillPath: ep.stillPath || null,
      startTimeSec: Math.round(startSec * 10) / 10,
      endTimeSec: Math.round(endSec * 10) / 10,
      durationSec: Math.round(durationSec),
      formattedStart: formatTimeSec(startSec),
      formattedEnd: formatTimeSec(endSec),
      formattedDuration: formatDurationMinutes(durationSec),
      hasDistinctTorrent: Array.isArray(ep.torrents) && ep.torrents.length > 0
    };
  });
}

/**
 * Finds the active episode matching the given timestamp in the single video stream.
 */
export function getCurrentEpisodeAtTime(
  resolvedEpisodes: ResolvedEpisode[],
  currentTimeSec: number
): ResolvedEpisode | null {
  if (!resolvedEpisodes || resolvedEpisodes.length === 0) return null;

  const found = resolvedEpisodes.find(
    ep => currentTimeSec >= ep.startTimeSec && currentTimeSec < ep.endTimeSec
  );

  if (found) return found;

  if (currentTimeSec < resolvedEpisodes[0].startTimeSec) {
    return resolvedEpisodes[0];
  }
  return resolvedEpisodes[resolvedEpisodes.length - 1];
}

/**
 * Calculates current playback metrics relative to the current episode within the single file.
 */
export function getEpisodePlaybackMetrics(
  episode: ResolvedEpisode,
  totalCurrentTimeSec: number
) {
  const relativeSec = Math.max(0, Math.min(episode.durationSec, totalCurrentTimeSec - episode.startTimeSec));
  const percent = episode.durationSec > 0 ? (relativeSec / episode.durationSec) * 100 : 0;
  const isNearEnd = (episode.durationSec - relativeSec) <= 15;

  return {
    relativeCurrentTimeSec: relativeSec,
    relativeDurationSec: episode.durationSec,
    formattedRelativeCurrentTime: formatTimeSec(relativeSec),
    formattedRelativeDuration: formatTimeSec(episode.durationSec),
    progressPercent: Math.min(100, Math.max(0, percent)),
    isNearEnd
  };
}
