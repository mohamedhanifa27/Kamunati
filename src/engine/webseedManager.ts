import { URL } from 'url';
import { Readable } from 'stream';

export interface SwarmStatusMetrics {
  activeSeeders: number;
  downloadSpeed: number;
}

/**
 * Checks whether an IP address or hostname belongs to a private, loopback, or metadata network.
 */
function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim();

  if (host === 'localhost' || host === '0.0.0.0' || host === '::1' || host === '[::1]') {
    return true;
  }

  // IPv4 checks
  // 127.0.0.0/8 (Loopback)
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  // 10.0.0.0/8 (Private)
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  // 172.16.0.0/12 (Private)
  if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  // 192.168.0.0/16 (Private)
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  // 169.254.0.0/16 (Link-local / Cloud metadata)
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(host)) return true;

  return false;
}

/**
 * Parses and validates the BEP 19 ws= (WebSeed) parameter from a magnet URI.
 * Strictly enforces http: or https: protocols and blocks private/local/metadata IPs
 * to prevent SSRF vulnerabilities.
 */
export function parseWebSeedUrl(magnetUri: string): string | null {
  if (!magnetUri || typeof magnetUri !== 'string') return null;

  const match = magnetUri.match(/[?&]ws=([^&]+)/i);
  if (!match || !match[1]) return null;

  try {
    const decoded = decodeURIComponent(match[1]);
    const parsed = new URL(decoded);
    
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    if (isPrivateOrLocalHost(parsed.hostname)) {
      return null;
    }

    return decoded;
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
export async function proxyWebSeedStream(
  webseedUrl: string, 
  reqHeaders: any, 
  reply: any,
  signal?: AbortSignal
): Promise<void> {
  const fetchHeaders: Record<string, string> = {};

  if (reqHeaders && reqHeaders.range) {
    fetchHeaders['range'] = reqHeaders.range;
  }

  const res = await fetch(webseedUrl, {
    method: 'GET',
    headers: fetchHeaders,
    signal
  });

  const responseHeaders: Record<string, string> = {
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*'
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
