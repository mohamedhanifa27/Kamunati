import { describe, it, expect, vi } from 'vitest';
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

  it('attaches PEX listener to swarm wires and connects discovered peers', () => {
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

    // Simulate incoming wire with extended ut_pex message
    let extendedHandler: any = null;
    const mockWire = {
      on: (event: string, cb: any) => {
        if (event === 'extended') extendedHandler = cb;
      }
    };

    wireHandler(mockWire);
    expect(extendedHandler).toBeTypeOf('function');

    // Send valid ut_pex message
    const pexPayload = {
      added: Buffer.from([192, 168, 1, 50, 0x1a, 0xe1])
    };
    extendedHandler('ut_pex', pexPayload);
    expect(mockConnect).toHaveBeenCalledWith('192.168.1.50:6881');
  });
});
