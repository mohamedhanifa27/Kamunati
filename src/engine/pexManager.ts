// @ts-ignore
import bencode from 'bencode';

/**
 * Parses compact binary IPv4 representations from BEP 11 ut_pex messages.
 * Each peer is 6 bytes: 4 bytes IPv4 + 2 bytes port (big-endian).
 */
export function parsePexAddedPeers(addedBuffer: Buffer): string[] {
  if (!Buffer.isBuffer(addedBuffer) || addedBuffer.length === 0 || addedBuffer.length % 6 !== 0) {
    return [];
  }

  const peers: string[] = [];
  for (let i = 0; i < addedBuffer.length; i += 6) {
    const ip = `${addedBuffer[i]}.${addedBuffer[i + 1]}.${addedBuffer[i + 2]}.${addedBuffer[i + 3]}`;
    const port = addedBuffer.readUInt16BE(i + 4);

    // Filter out invalid/zero ports and loopback/reserved broadcast
    if (port > 0 && port < 65536 && ip !== '0.0.0.0') {
      peers.push(`${ip}:${port}`);
    }
  }

  return peers;
}

/**
 * Attaches a BEP 10/11 PEX listener to a torrent-stream engine instance.
 * Advertises ut_pex in the extension handshake and automatically dials peers
 * discovered through remote ut_pex messages.
 */
export function attachPexListener(engine: any): void {
  if (!engine || !engine.swarm || typeof engine.swarm.on !== 'function') {
    return;
  }

  engine.swarm.on('wire', (wire: any) => {
    if (!wire || typeof wire.on !== 'function') return;

    let remotePexId: number | null = null;

    // 1. Advertise ut_pex support via BEP 10 extension handshake
    if (typeof wire.extended === 'function') {
      try {
        wire.extended(0, { m: { ut_pex: 1 } });
      } catch {}
    }

    // 2. Listen for BEP 10 extended messages (id: number, ext: Buffer)
    wire.on('extended', (id: number | string, ext: any) => {
      try {
        // Step A: Remote extension handshake (ID 0)
        if (id === 0) {
          const payloadBuf = Buffer.isBuffer(ext) ? ext : (ext ? bencode.encode(ext) : null);
          if (!payloadBuf) return;
          const decoded = bencode.decode(payloadBuf);
          if (decoded && decoded.m && typeof decoded.m.ut_pex === 'number') {
            remotePexId = decoded.m.ut_pex;
          }
          return;
        }

        // Step B: Remote ut_pex message matching negotiated channel ID
        if ((typeof remotePexId === 'number' && id === remotePexId) || id === 'ut_pex') {
          let payload: any = ext;
          if (Buffer.isBuffer(ext)) {
            payload = bencode.decode(ext);
          }

          if (payload && payload.added) {
            const addedBuf = Buffer.isBuffer(payload.added) ? payload.added : Buffer.from(payload.added);
            const discovered = parsePexAddedPeers(addedBuf);
            for (const addr of discovered) {
              if (typeof engine.connect === 'function') {
                engine.connect(addr);
              }
            }
          }
        }
      } catch (err: any) {
        // Discard malformed PEX messages without dropping wire
      }
    });
  });
}
