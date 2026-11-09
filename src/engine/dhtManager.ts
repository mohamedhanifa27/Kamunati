import fs from 'fs';
import path from 'path';

// @ts-ignore
import DHT from 'bittorrent-dht';

let sharedDhtInstance: any = null;
let currentPort = 0;
const DEFAULT_BOOTSTRAP_NODES = [
  'router.bittorrent.com:6881',
  'dht.transmissionbt.com:6881',
  'router.utorrent.com:6881'
];
const DEFAULT_CACHE_PATH = path.join(process.cwd(), 'data/dht-nodes.json');
const MAX_CACHED_NODES = 500;

export interface DhtStats {
  running: boolean;
  nodeCount: number;
  port: number;
}

export async function initSharedDht(opts?: { port?: number; cachePath?: string }): Promise<any> {
  if (sharedDhtInstance) {
    return sharedDhtInstance;
  }

  const targetPort = opts?.port !== undefined ? opts.port : (process.env.DHT_PORT ? parseInt(process.env.DHT_PORT, 10) : 6881);
  const cachePath = opts?.cachePath || DEFAULT_CACHE_PATH;

  const dht = new DHT({
    bootstrap: DEFAULT_BOOTSTRAP_NODES
  });

  if (typeof dht.setMaxListeners === 'function') {
    dht.setMaxListeners(100);
  }

  // Prevent unhandled error crashes
  dht.on('error', (err: any) => {
    console.warn(`[DHT] Error: ${err.message}`);
  });

  // Bind to socket with EADDRINUSE fallback to port 0
  await new Promise<void>((resolve, reject) => {
    let resolved = false;

    const onError = (err: any) => {
      if (resolved) return;
      if (err && err.code === 'EADDRINUSE') {
        console.warn(`[DHT] Port ${targetPort} in use, falling back to ephemeral port 0`);
        try {
          dht.listen(0, () => {
            resolved = true;
            try {
              const addr = dht.address();
              currentPort = addr && typeof addr.port === 'number' ? addr.port : 0;
            } catch {
              currentPort = 0;
            }
            resolve();
          });
        } catch (retryErr) {
          resolved = true;
          reject(retryErr);
        }
      } else {
        resolved = true;
        reject(err);
      }
    };

    dht.once('error', onError);

    try {
      dht.listen(targetPort, () => {
        if (resolved) return;
        resolved = true;
        dht.removeListener('error', onError);
        try {
          const addr = dht.address();
          currentPort = addr && typeof addr.port === 'number' ? addr.port : targetPort;
        } catch {
          currentPort = targetPort;
        }
        resolve();
      });
    } catch (listenErr) {
      onError(listenErr);
    }
  });

  // Load cached routing nodes from disk after socket is bound
  try {
    if (fs.existsSync(cachePath)) {
      const data = fs.readFileSync(cachePath, 'utf8');
      const nodes = JSON.parse(data);
      if (Array.isArray(nodes)) {
        for (const n of nodes) {
          if (n && n.host && n.port) {
            dht.addNode({ host: n.host, port: n.port });
          }
        }
      }
    }
  } catch (err: any) {
    console.warn(`[DHT] Warning: Could not read DHT cache at ${cachePath}: ${err.message}`);
    // Discard corrupted cache file so subsequent startups start fresh
    try {
      if (fs.existsSync(cachePath)) {
        fs.unlinkSync(cachePath);
      }
    } catch {}
  }

  sharedDhtInstance = dht;
  return sharedDhtInstance;
}

export function getSharedDht(): any {
  return sharedDhtInstance;
}

export async function saveRoutingTableCache(customCachePath?: string): Promise<number> {
  if (!sharedDhtInstance) return 0;
  const cachePath = customCachePath || DEFAULT_CACHE_PATH;

  try {
    const rawNodes = typeof sharedDhtInstance.toArray === 'function' ? sharedDhtInstance.toArray() : [];
    const sanitizedNodes = (Array.isArray(rawNodes) ? rawNodes : [])
      .map((n: any) => ({ host: n.host, port: n.port }))
      .slice(0, MAX_CACHED_NODES);

    const dir = path.dirname(cachePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const tempPath = `${cachePath}.tmp-${Date.now()}`;
    fs.writeFileSync(tempPath, JSON.stringify(sanitizedNodes, null, 2), 'utf8');
    fs.renameSync(tempPath, cachePath);

    return sanitizedNodes.length;
  } catch (err: any) {
    console.warn(`[DHT] Warning: Failed to save DHT routing cache to ${cachePath}: ${err.message}`);
    return 0;
  }
}

export async function closeSharedDht(): Promise<void> {
  if (!sharedDhtInstance) return;

  const dht = sharedDhtInstance;
  sharedDhtInstance = null;
  currentPort = 0;

  await new Promise<void>((resolve) => {
    try {
      dht.destroy(() => resolve());
    } catch {
      resolve();
    }
  });
}

export function getDhtStats(): DhtStats {
  if (!sharedDhtInstance) {
    return { running: false, nodeCount: 0, port: 0 };
  }

  let nodeCount = 0;
  try {
    if (typeof sharedDhtInstance.toArray === 'function') {
      const nodes = sharedDhtInstance.toArray();
      nodeCount = Array.isArray(nodes) ? nodes.length : 0;
    }
  } catch {}

  return {
    running: true,
    nodeCount,
    port: currentPort
  };
}
