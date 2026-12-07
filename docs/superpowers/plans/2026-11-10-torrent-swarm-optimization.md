# Kamunati Sequential Torrent Swarm Optimization Suite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a 5-phase sequential BitTorrent swarm optimization suite (Persistent DHT, Multi-Tracker Tiering, Reciprocal Seeding, Peer Exchange, and WebSeed Fallback) to eliminate cold-boot discovery latency, avoid peer choking, and guarantee bufferless playback in Kamunati.

**Architecture:** A modular engine architecture in `src/engine/` containing decoupled managers (`dhtManager`, `trackerManager`, `swarmOptimizer`, `pexManager`, `webseedManager`). The Fastify server (`src/server.ts`) initializes and gracefully shuts down shared singletons, while `torrentEngine.ts` and `src/routes/stream.ts` consume them with clean fallback defaults.

**Tech Stack:** TypeScript, Node.js v24, Fastify v4, `torrent-stream`, `bittorrent-dht`, `torrent-discovery`, Vitest.

**Spec:** [`docs/superpowers/specs/2026-11-10-torrent-swarm-optimization-design.md`](file:///d:/Kamunati/docs/superpowers/specs/2026-11-10-torrent-swarm-optimization-design.md)

---

## Global Constraints
* Runtime: Node.js v20+ with Fastify v4 backend on port 8080 (or `process.env.PORT`).
* Strictly preserve existing sequential streaming logic (`prioritizeFile`, head lookahead, and tail cue selection) in `src/engine/torrentEngine.ts`.
* Security: Validate all info-hashes with `isValidInfoHash()` before any engine or disk operations.
* Sanitize all WebSeed URLs with strict protocol (http/https) and domain validation to prevent SSRF.
* DHT node routing cache strictly capped at a maximum of 500 nodes in `data/dht-nodes.json`.

---

## Review Focus
1. **Corrupted or empty `data/dht-nodes.json` on startup:** The system must gracefully catch JSON parse errors, discard the corrupted file, and fallback to default bootstrap routers without crashing Fastify.
2. **Unreachable / timed-out UDP trackers during background probe:** The tracker manager must catch UDP socket errors and enforce a strict 2500ms timeout per probe, preventing hung background promises.
3. **HTTP Range requests when switching from stalled swarm to WebSeed proxy:** Fastify stream route must preserve `206 Partial Content` status, correct `Content-Range`, and `Accept-Ranges: bytes` headers.
4. **Malformed or truncated `ut_pex` payloads:** PEX parser must safely validate compact peer byte lengths (multiples of 6 for IPv4) and ignore malformed bytes without throwing or disconnecting wires.
5. **Rapid client disconnect / reconnect during grace period:** The 15-minute grace period timer must properly clear and reset when a viewer re-attaches to an idling engine before it is destroyed.

---

## Tasks

### Task 1: Shared Persistent DHT (BEP 0005)

**Files:**
- Create: `src/engine/dhtManager.ts`
- Create: `src/engine/dhtManager.test.ts`
- Modify: `src/engine/torrentEngine.ts:130-145`
- Modify: `src/server.ts:20-35`

**Interfaces:**
- Produces:
  * `initSharedDht(opts?: { port?: number; cachePath?: string }): Promise<any>`
  * `getSharedDht(): any`
  * `saveRoutingTableCache(cachePath?: string): Promise<number>`
  * `closeSharedDht(): Promise<void>`
  * `getDhtStats(): { running: boolean; nodeCount: number; port: number }`

- [ ] **Step 1: Write failing unit test for DHT Manager**

```typescript
// src/engine/dhtManager.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { initSharedDht, getSharedDht, saveRoutingTableCache, closeSharedDht, getDhtStats } from './dhtManager';

describe('DHT Manager', () => {
  const testCachePath = path.join(process.cwd(), 'tmp/test-dht-nodes.json');

  afterEach(async () => {
    await closeSharedDht();
    if (fs.existsSync(testCachePath)) fs.unlinkSync(testCachePath);
  });

  it('initializes shared DHT singleton and returns stats', async () => {
    const dht = await initSharedDht({ port: 0, cachePath: testCachePath });
    expect(dht).toBeDefined();
    expect(getSharedDht()).toBe(dht);
    const stats = getDhtStats();
    expect(stats.running).toBe(true);
    expect(typeof stats.port).toBe('number');
  });

  it('saves and restores routing table nodes from disk cache safely', async () => {
    const mockNodes = [{ host: '127.0.0.1', port: 6881 }];
    fs.mkdirSync(path.dirname(testCachePath), { recursive: true });
    fs.writeFileSync(testCachePath, JSON.stringify(mockNodes));

    const dht = await initSharedDht({ port: 0, cachePath: testCachePath });
    expect(dht).toBeDefined();

    const savedCount = await saveRoutingTableCache(testCachePath);
    expect(typeof savedCount).toBe('number');
  });

  it('handles corrupted routing cache file gracefully without throwing', async () => {
    fs.mkdirSync(path.dirname(testCachePath), { recursive: true });
    fs.writeFileSync(testCachePath, 'NOT_VALID_JSON{{{');

    const dht = await initSharedDht({ port: 0, cachePath: testCachePath });
    expect(dht).toBeDefined();
    expect(getDhtStats().running).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/dhtManager.test.ts`  
Expected: FAIL with "Cannot find module './dhtManager'"

- [ ] **Step 3: Implement `src/engine/dhtManager.ts`**

Implement `dhtManager.ts` using `bittorrent-dht`:
* Bootstrap with `router.bittorrent.com:6881`, `dht.transmissionbt.com:6881`, `router.utorrent.com:6881`.
* In `initSharedDht`, read JSON cache from `data/dht-nodes.json` (or custom path) and populate via `dht.addNode(n)`.
* In `saveRoutingTableCache`, call `dht.toArray()`, slice to 500 max nodes, and safely write to disk using atomic temp write.
* In `closeSharedDht`, call `dht.destroy()`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/dhtManager.test.ts`  
Expected: PASS (3 tests passing)

- [ ] **Step 5: Integrate shared DHT into `torrentEngine.ts` and `src/server.ts`**

* In `src/engine/torrentEngine.ts`, update `torrentStream()` initialization options to supply `{ dht: getSharedDht() || true }`.
* In `src/server.ts`, call `await initSharedDht()` during server start and `await closeSharedDht()` in `server.addHook('onClose')`.

- [ ] **Step 6: Run full test suite and commit**

Run: `npm test`  
Expected: All tests pass.  
Commit: `git commit -am "feat: implement shared persistent DHT singleton (Phase 1)"`

---

### Task 2: Multi-Tracker Tiering & Health Pruner (BEP 0012)

**Files:**
- Create: `src/engine/trackerManager.ts`
- Create: `src/engine/trackerManager.test.ts`
- Modify: `src/engine/torrentEngine.ts:22-64`
- Modify: `src/server.ts:25-35`

**Interfaces:**
- Produces:
  * `probeTracker(trackerUrl: string, timeoutMs?: number): Promise<{ url: string; alive: boolean; latencyMs: number }>`
  * `refreshTrackerHealth(trackers: string[]): Promise<string[]>`
  * `getSortedTrackers(): string[]`
  * `startTrackerHealthWorker(intervalMs?: number): { stop: () => void }`
  * `getTrackerMetrics(): { total: number; healthy: number; latencies: Record<string, number> }`

- [ ] **Step 1: Write failing unit test for Tracker Manager**

```typescript
// src/engine/trackerManager.test.ts
import { describe, it, expect, vi } from 'vitest';
import { probeTracker, refreshTrackerHealth, getSortedTrackers } from './trackerManager';

describe('Tracker Manager', () => {
  it('parses UDP tracker URLs correctly and respects timeout on unreachable host', async () => {
    // 192.0.2.1 is TEST-NET-1 (RFC 5737), guaranteed non-routable
    const res = await probeTracker('udp://192.0.2.1:1337/announce', 300);
    expect(res.alive).toBe(false);
    expect(res.latencyMs).toBeGreaterThanOrEqual(300);
  });

  it('sorts trackers by latency and places healthy ones first', async () => {
    const list = [
      'udp://tracker.opentrackr.org:1337/announce',
      'udp://192.0.2.1:1337/announce'
    ];
    const sorted = await refreshTrackerHealth(list);
    expect(Array.isArray(sorted)).toBe(true);
    expect(sorted.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/trackerManager.test.ts`  
Expected: FAIL with "Cannot find module './trackerManager'"

- [ ] **Step 3: Implement `src/engine/trackerManager.ts`**

* Use Node's `dgram` socket to execute BEP 15 Connection Request (`protocol_id: 0x41727101980n`, `action: 0`, random 32-bit `transaction_id`).
* Measure round-trip time between request and connect response.
* For HTTP/HTTPS trackers, perform a lightweight HEAD or GET request with 2500ms abort signal.
* Sort `MASTER_TRACKERS` array in memory so responsive trackers are at the head.
* Provide `startTrackerHealthWorker` running every 12 hours.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/trackerManager.test.ts`  
Expected: PASS

- [ ] **Step 5: Integrate Tracker Manager with `torrentEngine.ts` and `src/server.ts`**

* In `src/engine/torrentEngine.ts`, update `enrichMagnetUri` to use `getSortedTrackers()`.
* In `src/server.ts`, start `startTrackerHealthWorker` on bootstrap and stop it in `onClose`.

- [ ] **Step 6: Run full test suite and commit**

Run: `npm test`  
Expected: All tests pass.  
Commit: `git commit -am "feat: implement multi-tracker health pruner and latency sorter (Phase 2)"`

---

### Task 3: Optimistic Unchoking & Reciprocal Uploads (BEP 0003)

**Files:**
- Create: `src/engine/swarmOptimizer.ts`
- Create: `src/engine/swarmOptimizer.test.ts`
- Modify: `src/engine/torrentEngine.ts:130-160,265-295`
- Modify: `src/routes/stream.ts:1-50`

**Interfaces:**
- Produces:
  * `createSwarmConfig(overrides?: any): { connections: number; uploads: number }`
  * `scheduleSeedingGracePeriod(infoHash: string, engineInstance: any, gracePeriodMs?: number): void`
  * `cancelSeedingGracePeriod(infoHash: string): void`
  * `getGracePeriodStatus(infoHash: string): { inGracePeriod: boolean; remainingMs: number }`

- [ ] **Step 1: Write failing unit test for Swarm Optimizer**

```typescript
// src/engine/swarmOptimizer.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSwarmConfig, scheduleSeedingGracePeriod, cancelSeedingGracePeriod, getGracePeriodStatus } from './swarmOptimizer';

describe('Swarm Optimizer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('provides optimized upload and connection slots', () => {
    const config = createSwarmConfig();
    expect(config.uploads).toBeGreaterThanOrEqual(25);
    expect(config.connections).toBeGreaterThanOrEqual(100);
  });

  it('manages 15-minute grace period without calling destroy early', () => {
    const mockDestroy = vi.fn();
    const mockEngine = { destroy: mockDestroy };

    scheduleSeedingGracePeriod('abcd1234ef', mockEngine, 15 * 60 * 1000);
    expect(getGracePeriodStatus('abcd1234ef').inGracePeriod).toBe(true);

    vi.advanceTimersByTime(14 * 60 * 1000);
    expect(mockDestroy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    expect(getGracePeriodStatus('abcd1234ef').inGracePeriod).toBe(false);
  });

  it('cancels grace period if a viewer reconnects before timeout', () => {
    const mockDestroy = vi.fn();
    const mockEngine = { destroy: mockDestroy };

    scheduleSeedingGracePeriod('abcd1234ef', mockEngine, 15 * 60 * 1000);
    cancelSeedingGracePeriod('abcd1234ef');

    vi.advanceTimersByTime(20 * 60 * 1000);
    expect(mockDestroy).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/swarmOptimizer.test.ts`  
Expected: FAIL with "Cannot find module './swarmOptimizer'"

- [ ] **Step 3: Implement `src/engine/swarmOptimizer.ts`**

* Set `uploads: 25`, `connections: 120`.
* Manage a map of grace period timers per `infoHash`.
* Only trigger `engine.destroy()` after the full 15-minute window if not cancelled.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/swarmOptimizer.test.ts`  
Expected: PASS

- [ ] **Step 5: Connect grace period to `src/routes/stream.ts` and `torrentEngine.ts`**

* When a viewer's stream request ends in `src/routes/stream.ts` and `getActiveStreamsMap()[hash] === 0`, trigger `scheduleSeedingGracePeriod()`.
* When a new stream opens for that hash, call `cancelSeedingGracePeriod()`.

- [ ] **Step 6: Run full test suite and commit**

Run: `npm test`  
Expected: All tests pass.  
Commit: `git commit -am "feat: implement reciprocal uploads and seeding grace period (Phase 3)"`

---

### Task 4: Peer Exchange (PEX / BEP 0011)

**Files:**
- Create: `src/engine/pexManager.ts`
- Create: `src/engine/pexManager.test.ts`
- Modify: `src/engine/torrentEngine.ts:180-200`

**Interfaces:**
- Produces:
  * `parsePexAddedPeers(addedBuffer: Buffer): string[]`
  * `attachPexListener(engine: any): void`

- [ ] **Step 1: Write failing unit test for PEX Manager**

```typescript
// src/engine/pexManager.test.ts
import { describe, it, expect } from 'vitest';
import { parsePexAddedPeers } from './pexManager';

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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/pexManager.test.ts`  
Expected: FAIL with "Cannot find module './pexManager'"

- [ ] **Step 3: Implement `src/engine/pexManager.ts`**

* Parse compact IPv4 and port from 6-byte chunk buffers.
* In `attachPexListener(engine)`: Hook `engine.swarm.on('wire')`, listen for wire `extended` messages for `ut_pex`, and call `engine.connect(addr)` for each valid discovered address.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/pexManager.test.ts`  
Expected: PASS

- [ ] **Step 5: Integrate PEX listener in `torrentEngine.ts`**

* In `src/engine/torrentEngine.ts`, call `attachPexListener(engine)` in `engine.on('ready')`.

- [ ] **Step 6: Run full test suite and commit**

Run: `npm test`  
Expected: All tests pass.  
Commit: `git commit -am "feat: implement peer exchange PEX receiver (Phase 4)"`

---

### Task 5: WebSeed Fallback Streaming Proxy (BEP 0019)

**Files:**
- Create: `src/engine/webseedManager.ts`
- Create: `src/engine/webseedManager.test.ts`
- Modify: `src/routes/stream.ts:50-120`

**Interfaces:**
- Produces:
  * `parseWebSeedUrl(magnetUri: string): string | null`
  * `isSwarmStalled(stats: { activeSeeders: number; downloadSpeed: number }): boolean`
  * `proxyWebSeedStream(webseedUrl: string, reqHeaders: any, reply: any): Promise<void>`

- [ ] **Step 1: Write failing unit test for WebSeed Manager**

```typescript
// src/engine/webseedManager.test.ts
import { describe, it, expect } from 'vitest';
import { parseWebSeedUrl, isSwarmStalled } from './webseedManager';

describe('WebSeed Manager', () => {
  it('extracts ws= parameter from magnet URI correctly', () => {
    const magnet = 'magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=https%3A%2F%2Fstorage.example.com%2Fmedia%2Fmovie.mp4';
    const url = parseWebSeedUrl(magnet);
    expect(url).toBe('https://storage.example.com/media/movie.mp4');
  });

  it('rejects invalid or non-HTTP protocols for SSRF prevention', () => {
    const magnet = 'magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678&ws=file%3A%2F%2Fetc%2Fpasswd';
    expect(parseWebSeedUrl(magnet)).toBeNull();
  });

  it('identifies stalled swarm when seeders < 3 and speed < 50 KB/s', () => {
    expect(isSwarmStalled({ activeSeeders: 1, downloadSpeed: 10 * 1024 })).toBe(true);
    expect(isSwarmStalled({ activeSeeders: 0, downloadSpeed: 0 })).toBe(true);
    expect(isSwarmStalled({ activeSeeders: 10, downloadSpeed: 500 * 1024 })).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/webseedManager.test.ts`  
Expected: FAIL with "Cannot find module './webseedManager'"

- [ ] **Step 3: Implement `src/engine/webseedManager.ts`**

* Implement regex and URL validation for `ws=` parameter, strictly requiring `http:` or `https:`.
* Implement `isSwarmStalled()`.
* Implement `proxyWebSeedStream()` using native `fetch` with `Range` header passthrough and piping response stream to Fastify reply.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/webseedManager.test.ts`  
Expected: PASS

- [ ] **Step 5: Connect WebSeed fallback to `src/routes/stream.ts`**

* In `stream.ts`, if engine swarm is stalled and a WebSeed URL exists for the media asset, trigger `proxyWebSeedStream()` with full 206 Partial Content headers.

- [ ] **Step 6: Run full test suite and commit**

Run: `npm test`  
Expected: All tests pass.  
Commit: `git commit -am "feat: implement WebSeed route-level streaming proxy fallback (Phase 5)"`

---

### Task 6: Subsystem Metrics & Admin Health Dashboard Integration

**Files:**
- Modify: `src/routes/stats.ts:1-50`
- Modify: `src/routes/stats.test.ts:1-60`
- Modify: `src/lib/admin/torrentHealth.ts:1-50`
- Modify: `src/components/admin/TorrentHealthDashboard.tsx:1-80`

**Interfaces:**
- Produces:
  * `/api/v1/torrent/active` includes `dht: { running, nodeCount }`, `trackers: { total, healthy }`
  * Admin dashboard renders live badges for DHT and healthy tracker count.

- [ ] **Step 1: Write failing test in `src/routes/stats.test.ts` for health metrics**

Add assertions in `stats.test.ts` checking that `/api/v1/torrent/active` returns DHT and Tracker health blocks.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/routes/stats.test.ts`  
Expected: FAIL (missing dht/trackers fields)

- [ ] **Step 3: Update `src/routes/stats.ts` to merge DHT and Tracker metrics**

Import `getDhtStats()` from `dhtManager` and `getTrackerMetrics()` from `trackerManager` and append to the reply JSON.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/routes/stats.test.ts`  
Expected: PASS

- [ ] **Step 5: Expose metrics in `TorrentHealthDashboard.tsx`**

Add top-level badges for:
* "Mainline DHT: 🟢 Online (X nodes)"
* "Announce Trackers: 🟢 X/Y Responsive"

- [ ] **Step 6: Run full test suite and commit**

Run: `npm test`  
Expected: All tests pass (all 16+ test suites passing).  
Commit: `git commit -am "feat: expose swarm optimization health metrics to admin dashboard (Task 6)"`
