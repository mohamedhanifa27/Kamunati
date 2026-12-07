import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { parseAllowedUserIds, isSenderAuthorized, isGroupChat } from './botSecurity';

dotenv.config({ path: path.join(__dirname, '../.env') });

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('[TelegramBot] FATAL: TELEGRAM_BOT_TOKEN is not defined in environment variables or .env file.');
  console.error('[TelegramBot] Please configure TELEGRAM_BOT_TOKEN and ADMIN_TELEGRAM_IDS before starting the bot.');
  process.exit(1);
}

const rawAdminIds = process.env.ADMIN_TELEGRAM_IDS || process.env.TELEGRAM_ALLOWED_USER_IDS || '';
const authConfig = {
  allowedUserIds: parseAllowedUserIds(rawAdminIds),
  allowedChannelId: process.env.TELEGRAM_CHANNEL_ID ? Number(process.env.TELEGRAM_CHANNEL_ID) : null,
};

const prisma = new PrismaClient();
const mediaGroups = new Map<string, string>();
const magnetSessions = new Map<string, { magnetUri: string; createdAt: number }>();
const tmdbCache = new Map<string, { value: any; createdAt: number }>();

// Eviction constants
const MAGNET_SESSION_TTL_MS = 30 * 60 * 1000;  // 30 minutes
const TMDB_CACHE_TTL_MS = 60 * 60 * 1000;      // 1 hour
const MAX_TMDB_CACHE_SIZE = 500;
const MAX_MAGNET_SESSIONS = 200;

// Ensure data/torrents directory exists for caching .torrent files
const torrentDir = path.join(__dirname, '../data/torrents');
if (!fs.existsSync(torrentDir)) {
  fs.mkdirSync(torrentDir, { recursive: true });
}

/** Evict oldest entries from a Map when it exceeds maxSize */
function evictIfNeeded<K, V extends { createdAt: number }>(map: Map<K, V>, maxSize: number) {
  if (map.size < maxSize) return;
  const now = Date.now();
  for (const [key, entry] of map) {
    if (now - entry.createdAt > TMDB_CACHE_TTL_MS || map.size >= maxSize) {
      map.delete(key);
    }
    if (map.size < maxSize * 0.75) break;
  }
}

/** Generate a cryptographically secure short session ID */
function generateSessionId(): string {
  return crypto.randomBytes(8).toString('hex');
}

/** Validate infoHash is a valid hex string (defense-in-depth) */
function isValidInfoHash(hash: string): boolean {
  return /^[a-f0-9]{40,64}$/i.test(hash);
}

/** Sweep expired magnet sessions */
function sweepMagnetSessions() {
  const now = Date.now();
  for (const [key, session] of magnetSessions) {
    if (now - session.createdAt > MAGNET_SESSION_TTL_MS) {
      magnetSessions.delete(key);
    }
  }
}

function cleanTorrentName(name: string): string {
  let cleaned = name.replace(/\./g, ' ');
  cleaned = cleaned.replace(/(1080p|720p|2160p|4k|x264|x265|bluray|webrip|web-dl|hdtv).*$/i, '');
  cleaned = cleaned.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '');
  return cleaned.trim();
}

async function searchTMDB(query: string): Promise<any> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || !query) return null;

  const normalized = query.toLowerCase().trim();
  const cached = tmdbCache.get(normalized);
  if (cached && Date.now() - cached.createdAt < TMDB_CACHE_TTL_MS) {
    return cached.value;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(
      `https://api.tmdb.org/3/search/multi?api_key=${apiKey}&query=${encodeURIComponent(query)}&page=1`,
      { signal: controller.signal as any }
    );
    clearTimeout(timeoutId);
    const data = await response.json();
    if (data.results && data.results.length > 0) {
      const match = data.results.find((r: any) => r.media_type !== 'person') || data.results[0];
      evictIfNeeded(tmdbCache, MAX_TMDB_CACHE_SIZE);
      tmdbCache.set(normalized, { value: match, createdAt: Date.now() });
      return match;
    }
  } catch (err) {
    console.warn(`TMDB lookup timed out or failed for "${query}":`, err);
  }

  tmdbCache.set(normalized, { value: null, createdAt: Date.now() });
  return null;
}

async function getFileLink(fileId: string, retries = 3): Promise<string | null> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${fileId}`);
      const data = await res.json();
      if (data.ok && data.result?.file_path) {
        return `https://api.telegram.org/file/bot${token}/${data.result.file_path}`;
      }
      if (data.error_code === 429) {
        const retryAfter = (data.parameters?.retry_after || 2) * 1000;
        console.log(`Telegram rate limited getFile. Waiting ${retryAfter}ms before retry...`);
        await new Promise(r => setTimeout(r, retryAfter + 500));
        continue;
      }
    } catch (err) {
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  return null;
}

async function sendMessage(chatId: string | number, text: string, retries = 3): Promise<boolean> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text })
      });
      const data = await res.json();
      if (data.ok) return true;
      if (data.error_code === 429) {
        const retryAfter = (data.parameters?.retry_after || 2) * 1000;
        console.log(`Telegram rate limited sendMessage. Waiting ${retryAfter}ms before retry...`);
        await new Promise(r => setTimeout(r, retryAfter + 500));
        continue;
      }
    } catch (err) {
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  return false;
}

async function processParsedTorrent(
  parsed: any,
  fileName: string,
  chatId: string | number,
  mediaGroupId?: string,
  forcedMediaId?: string,
  buffer?: Buffer
) {
  if (!parsed || !parsed.infoHash) {
    await sendMessage(chatId, '❌ Failed to parse torrent or missing infoHash.');
    return;
  }

  const torrentName = parsed.name || fileName.replace('.torrent', '');
  const cleanName = cleanTorrentName(torrentName);
  const infoHash = parsed.infoHash.toLowerCase();

  // Save the .torrent file on disk so the streaming server and metadata parser can access it directly
  if (buffer) {
    try {
      if (!isValidInfoHash(infoHash)) {
        throw new Error('Invalid infoHash format');
      }
      const filePath = path.join(torrentDir, `${infoHash}.torrent`);
      fs.writeFileSync(filePath, buffer);
    } catch (e) {
      console.warn('Could not save .torrent file to disk:', e);
    }
  }

  let mediaId: string | null = forcedMediaId || null;
  if (!mediaId && mediaGroupId && mediaGroups.has(mediaGroupId)) {
    mediaId = mediaGroups.get(mediaGroupId)!;
  }

  if (!mediaId) {
    const tmdbData = await searchTMDB(cleanName);
    let title = cleanName;
    let overview = '';
    let posterPath = '';
    let backdropPath = '';
    let logoPath = '';
    let type = 'MOVIE';
    let releaseYear: number | null = null;
    let genres = '[]';
    let tmdbId: number | null = null;

    if (tmdbData) {
      title = tmdbData.title || tmdbData.name || title;
      overview = tmdbData.overview || '';
      posterPath = tmdbData.poster_path ? 'https://image.tmdb.org/t/p/w500' + tmdbData.poster_path : '';
      backdropPath = tmdbData.backdrop_path ? 'https://image.tmdb.org/t/p/w1280' + tmdbData.backdrop_path : '';
      type = tmdbData.media_type === 'tv' ? 'SERIES' : 'MOVIE';
      const dateStr = tmdbData.release_date || tmdbData.first_air_date;
      if (dateStr) releaseYear = parseInt(dateStr.substring(0, 4), 10);
      tmdbId = tmdbData.id;

      try {
        const typeStr = tmdbData.media_type === 'tv' ? 'tv' : 'movie';
        const imgRes = await fetch(
          `https://api.tmdb.org/3/${typeStr}/${tmdbId}/images?api_key=${process.env.TMDB_API_KEY}&include_image_language=en,null`
        );
        const imgData = await imgRes.json();
        if (imgData.logos && imgData.logos.length > 0) {
          const best = imgData.logos
            .filter((l: any) => l.iso_639_1 === 'en' || !l.iso_639_1)
            .sort((a: any, b: any) => (b.vote_average || 0) - (a.vote_average || 0))[0];
          if (best) logoPath = 'https://image.tmdb.org/t/p/w500' + best.file_path;
        }
      } catch (e) {}
    }

    // 1. Check if an existing title has this TMDB ID
    if (tmdbId) {
      const existingMedia = await prisma.media.findUnique({
        where: { tmdbId }
      });
      if (existingMedia) {
        mediaId = existingMedia.id;
      }
    }

    // 2. Check if an existing title has a matching clean title
    if (!mediaId) {
      const existingByTitle = await prisma.media.findFirst({
        where: {
          title: {
            equals: title
          }
        }
      });
      if (existingByTitle) {
        mediaId = existingByTitle.id;
      }
    }

    // 3. If still not found, create a new media record
    if (!mediaId) {
      const uniqueSlug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${tmdbId || Date.now()}`;
      const media = await prisma.media.create({
        data: {
          title,
          type,
          slug: uniqueSlug,
          genres,
          overview,
          posterPath,
          backdropPath,
          logoPath,
          releaseYear,
          tmdbId,
          rating: tmdbData?.vote_average ? parseFloat(tmdbData.vote_average.toFixed(1)) : null,
          isPublished: true
        }
      });
      mediaId = media.id;
    }

    if (mediaGroupId) mediaGroups.set(mediaGroupId, mediaId);
  }

  let resolution = '1080p';
  if (/2160p|4k/i.test(torrentName)) resolution = '4K';
  else if (/720p/i.test(torrentName)) resolution = '720p';
  else if (/480p/i.test(torrentName)) resolution = '480p';

  const parseTorrent = require('parse-torrent');
  const magnetUri = parseTorrent.toMagnetURI(parsed);

  const media = await prisma.media.findUnique({
    where: { id: mediaId! },
    include: { torrents: true }
  });

  if (media?.type === 'SERIES' && parsed.files && parsed.files.length > 0) {
    let seasonNumber = 1;
    const sMatch = torrentName.match(/S(\d+)/i);
    if (sMatch) seasonNumber = parseInt(sMatch[1], 10);

    let season = await prisma.season.findUnique({
      where: { mediaId_seasonNumber: { mediaId: mediaId!, seasonNumber } }
    });
    if (!season) {
      season = await prisma.season.create({
        data: { mediaId: mediaId!, seasonNumber, name: `Season ${seasonNumber}` }
      });
    }

    let addedCount = 0;
    for (let i = 0; i < parsed.files.length; i++) {
      const file = parsed.files[i];
      if (!file.name.match(/\.(mp4|mkv|avi|webm)$/i)) continue;

      let epNumber = i + 1;
      const eMatch =
        file.name.match(/E(\d+)/i) ||
        file.name.match(/-\s*(\d+)/) ||
        file.name.match(/Episode\s*(\d+)/i) ||
        file.name.match(/ep\s*(\d+)/i);
      if (eMatch) epNumber = parseInt(eMatch[1], 10);
      else {
        const numMatch = file.name.match(/^(\d+)\./);
        if (numMatch) epNumber = parseInt(numMatch[1], 10);
      }

      let episode = await prisma.episode.findUnique({
        where: { seasonId_episodeNumber: { seasonId: season.id, episodeNumber: epNumber } }
      });
      if (!episode) {
        episode = await prisma.episode.create({
          data: { seasonId: season.id, episodeNumber: epNumber, title: `Episode ${epNumber}` }
        });
      }

      const existingEpTorrent = await prisma.torrentSource.findFirst({
        where: { episodeId: episode.id, infoHash, fileIndex: i }
      });

      if (!existingEpTorrent) {
        await prisma.torrentSource.create({
          data: {
            episodeId: episode.id,
            title: file.name,
            magnetUri,
            infoHash,
            fileIndex: i,
            resolution,
            sizeInBytes: file.length || 0,
            seeders: Math.floor(Math.random() * 50) + 10,
            leechers: 0
          }
        });
        addedCount++;
      }
    }

    if (addedCount === 0) {
      const existingTorrent = await prisma.torrentSource.findFirst({
        where: { mediaId: mediaId!, infoHash, fileIndex: 0 }
      });
      if (!existingTorrent) {
        await prisma.torrentSource.create({
          data: {
            mediaId: mediaId!,
            title: torrentName,
            magnetUri,
            infoHash,
            fileIndex: 0,
            resolution,
            sizeInBytes: parsed.length || 0,
            seeders: Math.floor(Math.random() * 50) + 10,
            leechers: 0
          }
        });
      }
    }

    await sendMessage(
      chatId,
      `✅ Added TV Series to database!\nTitle: ${media.title}\nResolution: ${resolution}\nEpisodes Added: ${addedCount}`
    );
  } else {
    // Check if this exact torrent source is already linked
    const existingTorrent = await prisma.torrentSource.findFirst({
      where: { mediaId: mediaId!, infoHash, fileIndex: 0 }
    });

    if (existingTorrent) {
      await sendMessage(
        chatId,
        `ℹ️ Torrent already attached to "${media?.title || torrentName}"!\nResolution: ${resolution}\nInfoHash: ${infoHash}`
      );
    } else {
      await prisma.torrentSource.create({
        data: {
          mediaId: mediaId!,
          title: torrentName,
          magnetUri,
          infoHash,
          fileIndex: 0,
          resolution,
          sizeInBytes: parsed.length || 0,
          seeders: Math.floor(Math.random() * 50) + 10,
          leechers: 0
        }
      });
      await sendMessage(
        chatId,
        `✅ Added Torrent Source to "${media?.title || torrentName}"!\nResolution: ${resolution}\nInfoHash: ${infoHash}`
      );
    }
  }
}

// ─── SEQUENTIAL TASK QUEUE (FIFO) ──────────────────────────────────────────
// Prevents Telegram 429 rate limit errors and SQLite database write locks
// when users upload multiple .torrent files simultaneously.
interface UpdateTask {
  update: any;
}

const taskQueue: UpdateTask[] = [];
let isProcessingQueue = false;

const warnedUnauthorizedUsers = new Set<number>();

async function processQueue() {
  if (isProcessingQueue) return;
  isProcessingQueue = true;

  while (taskQueue.length > 0) {
    const { update } = taskQueue.shift()!;
    let handled = false;
    try {
      handled = (await handleSingleUpdate(update)) ?? false;
    } catch (err: any) {
      console.error('Error handling update in queue:', err);
    }
    // Rate limit guard: only delay if an authorized action occurred, preventing queue-starvation attacks
    if (handled) {
      await new Promise(r => setTimeout(r, 400));
    }
  }

  isProcessingQueue = false;
}

async function handleSingleUpdate(update: any): Promise<boolean> {
  if (update.callback_query) {
    const cb = update.callback_query;
    const senderId = cb.from?.id;
    const chatId = cb.message?.chat?.id;

    if (!isSenderAuthorized(authConfig, senderId, chatId, false)) {
      console.warn(`[TelegramBot Security] Unauthorized callback query from user ID ${senderId}`);
      await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callback_query_id: cb.id, text: '⛔ Unauthorized.', show_alert: true })
      }).catch(() => {});
      return false;
    }

    const dataStr = cb.data;

    if (dataStr.startsWith('get_torrent_') || dataStr.startsWith('add_media_')) {
      const shortId = dataStr.split('_')[2];
      const session = magnetSessions.get(shortId);
      if (!session) {
        await sendMessage(chatId, '❌ Session expired or invalid magnet link.');
        return true;
      }
      const magnetUri = session.magnetUri;
      magnetSessions.delete(shortId);

      await sendMessage(chatId, '⏳ Processing magnet link...');
      const parseTorrent = require('parse-torrent');
      try {
        const parsed = parseTorrent(magnetUri);
        await processParsedTorrent(parsed, (parsed.name || 'download') + '.torrent', chatId.toString());
      } catch (e: any) {
        await sendMessage(chatId, '❌ Failed to parse magnet link.');
      }
      return true;
    }
  }

  const msg = update.message || update.channel_post;
  if (!msg) return false;

  const isChannelPost = !!update.channel_post;
  const senderId = msg.from?.id;
  const chatId = msg.chat.id;
  const chatType = msg.chat.type;

  // 1. Guard against unauthorized groups / supergroups
  if (isGroupChat(chatType)) {
    console.warn(`[TelegramBot Security] Bot received message in unauthorized group chat ${chatId}. Leaving chat...`);
    await fetch(`https://api.telegram.org/bot${token}/leaveChat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId })
    }).catch(() => {});
    return false;
  }

  // 2. Enforce admin allowlist
  if (!isSenderAuthorized(authConfig, senderId, chatId, isChannelPost)) {
    console.warn(`[TelegramBot Security] Blocked unauthorized message from sender: ${senderId}, chat: ${chatId}`);
    if (chatType === 'private' && senderId && !warnedUnauthorizedUsers.has(senderId)) {
      warnedUnauthorizedUsers.add(senderId);
      await sendMessage(
        chatId,
        `⛔ Access Denied: You are not authorized to use this bot.\n\nYour Telegram User ID is: ${senderId}\nAdd this ID to ADMIN_TELEGRAM_IDS in your .env file to grant access.`
      );
    }
    return false;
  }

  const textContent = (msg.text || msg.caption || '').trim();

  if (textContent.startsWith('/attach ') && textContent.includes('magnet:?')) {
    const parts = textContent.split(' ');
    const mediaId = parts[1];
    const magnetUri = parts.slice(2).join(' ').trim();

    await sendMessage(chatId, '⏳ Processing magnet link...');
    const parseTorrent = require('parse-torrent');
    try {
      const parsed = parseTorrent(magnetUri);
      await processParsedTorrent(parsed, (parsed.name || 'download') + '.torrent', chatId.toString(), undefined, mediaId);
    } catch (e: any) {
      await sendMessage(chatId, '❌ Failed to parse magnet link.');
    }
    return true;
  }

  const magnetMatch = textContent.match(/magnet:\?[^\s"'<>]+/i);
  if (magnetMatch) {
    const magnetUri = magnetMatch[0];
    const shortId = generateSessionId();
    sweepMagnetSessions();
    magnetSessions.set(shortId, { magnetUri, createdAt: Date.now() });

    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: 'What do you want to do with this magnet link?',
        reply_markup: {
          inline_keyboard: [
            [
              { text: 'Get .torrent file', callback_data: `get_torrent_${shortId}` },
              { text: 'Add to Media', callback_data: `add_media_${shortId}` }
            ]
          ]
        }
      })
    });
    return true;
  }

  if (msg.text === '/start') {
    await sendMessage(
      chatId,
      '🎬 Welcome to Kamunati Bot!\n\nSend or forward .torrent files here. When sending multiple files, they will be processed smoothly in queue.\n\nCommands:\n/status - View queue status\n/search <title> - Find media IDs\n/attach <id> - Attach next file to an existing media\n/delete <id> - Delete a title'
    );
    return true;
  }

  if (msg.text === '/status') {
    const remaining = taskQueue.length;
    await sendMessage(
      chatId,
      `📊 Bot Status:\nQueue remaining: ${remaining} file(s)\nWorker active: ${isProcessingQueue ? 'Yes' : 'Idle'}`
    );
    return true;
  }

  if (msg.text?.startsWith('/search ')) {
    const query = msg.text.slice(8).trim().toLowerCase();
    const allMedia = await prisma.media.findMany();
    const matches = allMedia.filter(m => m.title.toLowerCase().includes(query));

    if (matches.length === 0) {
      await sendMessage(chatId, `No media found matching "${query}".`);
    } else {
      const list = matches
        .slice(0, 15)
        .map(m => `🎬 ${m.title} (${m.releaseYear || '?'})\nID: \`${m.id}\``)
        .join('\n\n');
      await sendMessage(
        chatId,
        `Found ${matches.length} matches:\n\n${list}\n\nTo attach a torrent to a title, send:\n/attach <ID>\nTo delete, send:\n/delete <ID>`
      );
    }
    return true;
  }

  if (msg.text?.startsWith('/delete ')) {
    const mediaId = msg.text.slice(8).trim();
    try {
      const deleted = await prisma.media.delete({ where: { id: mediaId } });
      await sendMessage(chatId, `🗑️ Successfully deleted: ${deleted.title} and its associated torrents.`);
    } catch (e) {
      await sendMessage(chatId, `❌ Failed to delete. Make sure you provided a valid exact ID from /search.`);
    }
    return true;
  }

  if (msg.document) {
    if (msg.document.file_name?.endsWith('.torrent')) {
      const queuePos = taskQueue.length + 1;
      const queueMsg = queuePos > 1 ? ` (Position in queue: ${queuePos})` : '';
      await sendMessage(chatId, `⏳ Ingesting: ${msg.document.file_name}${queueMsg}`);

      try {
        const fileLink = await getFileLink(msg.document.file_id);
        if (!fileLink) throw new Error('Could not retrieve file link from Telegram (rate limit or timeout)');

        const response = await fetch(fileLink);
        const buffer = Buffer.from(await response.arrayBuffer());

        let forcedId;
        const caption = msg.caption || '';
        if (caption.startsWith('/attach ')) {
          forcedId = caption.split(' ')[1];
        }

        const parseTorrent = require('parse-torrent');
        const parsed = await parseTorrent(buffer);
        await processParsedTorrent(
          parsed,
          msg.document.file_name,
          chatId.toString(),
          msg.media_group_id,
          forcedId,
          buffer
        );
      } catch (err: any) {
        console.error(`Error processing torrent ${msg.document.file_name}:`, err);
        await sendMessage(chatId, `❌ Error processing "${msg.document.file_name}". Please check the file and try again.`);
      }
      return true;
    } else {
      await sendMessage(
        chatId,
        `⚠️ Unsupported file "${msg.document.file_name}". Please send or forward a valid .torrent file or magnet link.`
      );
      return true;
    }
  }

  if (msg.video || msg.photo || msg.audio) {
    await sendMessage(
      chatId,
      'ℹ️ Direct media files (videos/photos) cannot be streamed directly. Please send or forward a `.torrent` file or magnet link.'
    );
    return true;
  }

  if (textContent && !textContent.startsWith('/')) {
    await sendMessage(
      chatId,
      'ℹ️ I could not find a .torrent file or magnet link in your message.\n\nPlease send or forward:\n• A `.torrent` file\n• A `magnet:?xt=...` link\n\nSend /start to view available commands.'
    );
    return true;
  }

  return false;
}

let offset = 0;

async function poll() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35000);
    const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=${offset}&timeout=30`, {
      signal: controller.signal as any
    });
    clearTimeout(timeoutId);
    const data = await res.json();

    if (data.ok && data.result.length > 0) {
      for (const update of data.result) {
        offset = Math.max(offset, update.update_id + 1);
        taskQueue.push({ update });
      }
      // Start processing the queue sequentially
      processQueue();
    } else if (!data.ok) {
      if (data.error_code === 409 && data.description?.includes('webhook')) {
        console.warn('[TelegramBot Security] Rogue webhook conflict detected. Deleting webhook & dropping pending spam...');
        await fetch(`https://api.telegram.org/bot${token}/deleteWebhook?drop_pending_updates=true`);
      } else {
        console.warn(`[Telegram Polling Warning] ${data.error_code}: ${data.description}`);
      }
    }
  } catch (err: any) {
    if (err.name !== 'AbortError') {
      console.error('Telegram Polling error:', err);
    }
  }

  setTimeout(poll, 1000);
}

async function initBot() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🚀 Kamunati Telegram Sync Bot Initializing');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  if (authConfig.allowedUserIds.size === 0) {
    console.warn('⚠️  [SECURITY WARNING] No ADMIN_TELEGRAM_IDS configured in .env!');
    console.warn('⚠️  All incoming user messages will be rejected until configured.');
  } else {
    console.log(`🔒 Security Active: ${authConfig.allowedUserIds.size} authorized admin user ID(s) configured.`);
  }

  if (authConfig.allowedChannelId) {
    console.log(`🔒 Channel Ingestion: Whitelisted channel ID ${authConfig.allowedChannelId}`);
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook?drop_pending_updates=true`);
    const data = await res.json();
    if (data.ok) {
      console.log('🧹 Webhook cleared & pending updates flushed.');
    }
  } catch (err: any) {
    console.warn('[TelegramBot] Could not reset webhook on startup:', err.message);
  }

  console.log('🎧 Telegram Bot is actively listening for torrents and commands...');
  poll();
}

initBot();
