import { URL } from 'url';
import { Readable } from 'stream';

export interface SwarmStatusMetrics {
  activeSeeders: number;
  downloadSpeed: number;
}

/**
 * Parses and validates the BEP 19 ws= (WebSeed) parameter from a magnet URI.
 * Strictly enforces http: or https: protocols to prevent SSRF vulnerabilities.
 */
export function parseWebSeedUrl(magnetUri: string): string | null {
  if (!magnetUri || typeof magnetUri !== 'string') return null;

  const match = magnetUri.match(/[?&]ws=([^&]+)/i);
  if (!match || !match[1]) return null;

  try {
    const decoded = decodeURIComponent(match[1]);
    const parsed = new URL(decoded);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Checks if a swarm is currently stalled or dead (<3 active seeders and <50 KB/s download speed).
 */
export function isSwarmStalled(stats: SwarmStatusMetrics): boolean {
  if (!stats) return true;
  return stats.activeSeeders < 3 && stats.downloadSpeed < 50 * 1024;
}

/**
 * Transparently proxies HTTP byte-range requests directly from an HTTP WebSeed mirror
 * to the client video player, ensuring zero buffering when peer swarms are depleted.
 */
export async function proxyWebSeedStream(webseedUrl: string, reqHeaders: any, reply: any): Promise<void> {
  const fetchHeaders: Record<string, string> = {};

  if (reqHeaders && reqHeaders.range) {
    fetchHeaders['range'] = reqHeaders.range;
  }

  const res = await fetch(webseedUrl, {
    method: 'GET',
    headers: fetchHeaders
  });

  const responseHeaders: Record<string, string> = {
    'Accept-Ranges': 'bytes'
  };

  const forwardHeaders = ['content-range', 'content-length', 'content-type'];
  for (const h of forwardHeaders) {
    const val = res.headers.get(h);
    if (val) {
      responseHeaders[h] = val;
    }
  }

  reply.status(res.status);
  reply.headers(responseHeaders);

  if (res.body) {
    if (typeof (Readable as any).fromWeb === 'function' && typeof ReadableStream !== 'undefined' && res.body instanceof ReadableStream) {
      reply.send((Readable as any).fromWeb(res.body));
    } else {
      reply.send(res.body);
    }
  } else {
    reply.send();
  }
}
