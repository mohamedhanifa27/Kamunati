import { describe, it, expect, vi } from 'vitest';
import bencode from 'bencode';
import { parsePexAddedPeers, attachPexListener } from './pexManager';

describe('PEX Manager', () => {
  it('parses compact 6-byte IPv4 peer binary representations accurately', () => {
    // 192.168.1.50:6881 -> [192, 168, 1, 50, 0x1A, 0xE1]
    const buf = Buffer.from([192, 168, 1, 50, 0x1a, 0xe1]);
    const peers = parsePexAddedPeers(buf);
    expect(peers).toEqual(['192.168.1.50:6881']);
  });

  it('handles multiple compact peers in a single buffer', () => {
    const buf = Buffer.from([
      10, 0, 0, 1, 0x1f, 0x90, // 10.0.0.1:8080
      172, 16, 0, 2, 0x04, 0xd2  // 172.16.0.2:1234
    ]);
    const peers = parsePexAddedPeers(buf);
    expect(peers).toEqual(['10.0.0.1:8080', '172.16.0.2:1234']);
  });

  it('ignores malformed buffers that are not multiples of 6 bytes', () => {
    const buf = Buffer.from([192, 168, 1, 50, 0x1a]); // 5 bytes
    const peers = parsePexAddedPeers(buf);
    expect(peers).toEqual([]);
  });

  it('negotiates BEP 10 extension handshake and decodes bencoded ut_pex messages', () => {
    const mockConnect = vi.fn();
    let wireHandler: any = null;

    const mockEngine = {
      connect: mockConnect,
      swarm: {
        on: (event: string, cb: any) => {
          if (event === 'wire') wireHandler = cb;
        }
      }
    };

    attachPexListener(mockEngine);
    expect(wireHandler).toBeTypeOf('function');

    const mockExtended = vi.fn();
    let extendedHandler: any = null;

    const mockWire = {
      peerExtensions: { extended: true },
      extended: mockExtended,
      on: (event: string, cb: any) => {
        if (event === 'extended') extendedHandler = cb;
      }
    };

    wireHandler(mockWire);

    // Verify ut_pex was advertised in extension handshake (ID 0)
    expect(mockExtended).toHaveBeenCalledWith(0, { m: { ut_pex: 1 } });
    expect(extendedHandler).toBeTypeOf('function');

    // Simulate remote peer sending extension handshake giving ut_pex ID = 2
    const remoteHandshake = bencode.encode({
      m: { ut_pex: 2 }
    });
    extendedHandler(0, remoteHandshake);

    // Now simulate remote peer sending ut_pex message on channel 2
    const pexPayload = bencode.encode({
      added: Buffer.from([192, 168, 1, 50, 0x1a, 0xe1])
    });
    extendedHandler(2, pexPayload);

    expect(mockConnect).toHaveBeenCalledWith('192.168.1.50:6881');
  });
});
