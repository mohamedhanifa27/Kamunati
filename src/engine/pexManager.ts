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
 * Attaches a unidirectional BEP 11 PEX listener to a torrent-stream engine instance.
 * Automatically discovers and dials peers received via ut_pex extension messages.
 */
export function attachPexListener(engine: any): void {
  if (!engine || !engine.swarm || typeof engine.swarm.on !== 'function') {
    return;
  }

  engine.swarm.on('wire', (wire: any) => {
    if (!wire || typeof wire.on !== 'function') return;

    wire.on('extended', (type: string, message: any) => {
      if (type === 'ut_pex' && message && message.added) {
        try {
          const addedBuf = Buffer.isBuffer(message.added) ? message.added : Buffer.from(message.added);
          const discovered = parsePexAddedPeers(addedBuf);
          for (const addr of discovered) {
            if (typeof engine.connect === 'function') {
              engine.connect(addr);
            }
          }
        } catch (err: any) {
          // Ignore malformed PEX messages gracefully without dropping the wire
        }
      }
    });
  });
}
