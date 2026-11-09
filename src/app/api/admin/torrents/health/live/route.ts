// [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT]
import { NextResponse } from 'next/server';
import { featureFlags } from '@/lib/featureFlags';
import { getTorrentHealthPayload } from '@/lib/admin/torrentHealth';
import { requireAdminSession } from '@/lib/authGuard';

export async function GET(req: Request) {
  // [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT] Admin authorization guard
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  if (!featureFlags.adminTorrentLive) {
    return NextResponse.json({ error: 'NOT_IMPLEMENTED' }, { status: 501 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      let seq = 1;

      // 1. Initial snapshot with torrent data and pre-populated sparkline history
      try {
        const payload = await getTorrentHealthPayload();
        const msg = `data: ${JSON.stringify({ 
          type: 'snapshot', 
          seq, 
          data: payload.torrents, 
          history: payload.history,
          dht: payload.dht,
          trackers: payload.trackers
        })}\n\n`;
        controller.enqueue(new TextEncoder().encode(msg));
        seq++;
      } catch (err) {
        console.error('Torrent health SSE snapshot error:', err);
      }

      // 2. Poll for deltas every 3 seconds for responsive realtime telemetry
      const interval = setInterval(async () => {
        try {
          const payload = await getTorrentHealthPayload();
          const msg = `data: ${JSON.stringify({ 
            type: 'delta', 
            seq, 
            data: payload.torrents,
            dht: payload.dht,
            trackers: payload.trackers
          })}\n\n`;
          controller.enqueue(new TextEncoder().encode(msg));
          seq++;
        } catch (err) {
          console.error('Torrent health SSE delta error:', err);
        }
      }, 3000);

      req.signal.addEventListener('abort', () => {
        clearInterval(interval);
        try { controller.close(); } catch {}
      });
    }
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    }
  });
}
