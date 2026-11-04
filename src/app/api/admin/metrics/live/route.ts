// [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT]
import { NextResponse } from 'next/server';
import { featureFlags } from '@/lib/featureFlags';
import { getDashboardMetrics, getActivityTimeline, ActivityPoint } from '@/lib/admin/metrics';
import { requireAdminSession } from '@/lib/authGuard';

// Keep connection open and send SSE updates in realtime
export async function GET(req: Request) {
  // [RECTIFICATION:SECURITY_CHECKS_ENHANCEMENT] Admin authorization guard
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  if (!featureFlags.adminRealtime || !featureFlags.adminLiveCards) {
    return NextResponse.json({ error: 'NOT_IMPLEMENTED' }, { status: 501 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      let seq = 1;

      // 1. Initial Snapshot with current metrics & activity timeline
      try {
        const [metrics, timeline] = await Promise.all([
          getDashboardMetrics(),
          getActivityTimeline()
        ]);
        const payload = `data: ${JSON.stringify({ 
          type: 'snapshot', 
          seq, 
          data: metrics,
          timeline 
        })}\n\n`;
        controller.enqueue(new TextEncoder().encode(payload));
        seq++;
      } catch (err) {
        console.error('SSE snapshot error:', err);
      }

      // 2. Deltas pushed every 3 seconds for smooth realtime streaming
      const interval = setInterval(async () => {
        try {
          const metrics = await getDashboardMetrics();
          const timestamp = Date.now();
          const point: ActivityPoint = {
            timestamp,
            time: new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            downloadSpeed: metrics.downloadBps,
            uploadSpeed: metrics.uploadBps,
            activeStreams: metrics.activeStreams,
            activeUsers: metrics.activeUsers,
            bandwidthKbps: Math.round(metrics.downloadBps / 1024)
          };

          const payload = `data: ${JSON.stringify({ 
            type: 'delta', 
            seq, 
            data: metrics,
            point 
          })}\n\n`;
          controller.enqueue(new TextEncoder().encode(payload));
          seq++;
        } catch (err) {
          console.error('SSE delta error:', err);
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
