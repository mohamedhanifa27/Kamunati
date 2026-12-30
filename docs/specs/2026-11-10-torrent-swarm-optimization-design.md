# Design Document: Kamunati Sequential Torrent Swarm Optimization Suite

**Date:** 2026-11-10  
**Status:** Ready for Plan & Implementation (Reviewed & Approved)  
**Target:** Fastify Engine & Admin Streaming Architecture  

---

## 1. Intent and the "Why"
Kamunati is a sequential torrent streaming platform designed to stream video directly into the browser without requiring client-side torrent software. In sequential streaming, playback starts immediately by fetching the first pieces of a video file (`0, 1, 2...`) rather than using BitTorrent's traditional "rarest-first" distribution.

However, default engine instances suffer from five fundamental swarm-health bottlenecks:
1. **Cold-boot DHT delays:** An ephemeral DHT node is created per engine and takes 30–60 seconds to bootstrap routing nodes, delaying initial playback.
2. **Dead tracker latency:** Flat tracker lists include dead or ISP-blocked announces, causing connection timeouts.
3. **Choking by peers:** BitTorrent peers prioritize peers that upload back to them (tit-for-tat). Sequential streaming clients are often choked as pure leechers.
4. **Slow swarm discovery:** Without proactive Peer Exchange (PEX), expanding peer pools relies solely on slow tracker re-announces.
5. **Swarm death on rare titles:** If an older or rare title has low seeders, playback buffers or fails entirely.

This project delivers a modular, 5-phase optimization suite to resolve each bottleneck sequentially, ensuring rapid initial buffer times (<3 seconds) and resilient, bufferless playback.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
* **Sub-Second DHT Boot:** Share a persistent `bittorrent-dht` singleton across all engine instances, cached to disk (`data/dht-nodes.json`).
* **Active Tracker Pruning:** Scrape public UDP/HTTP trackers periodically (every 12 hours) to prune dead endpoints and rank announce tiers by latency.
* **Reciprocal Seeding:** Increase upload slots to 25+, enable optimistic unchoking, and prioritize connections with peers holding critical head pieces.
* **PEX Expansion:** Ensure `ut_pex` extension protocol flags are active to dynamically discover peers from connected swarms without waiting for tracker intervals.
* **WebSeed Fallback:** Support HTTP/HTTPS fallback mirrors (BEP 0019) to maintain playback when peer seeders drop below a playable threshold (<3 seeds).
* **Observability:** Expose real-time subsystem metrics (DHT node count, active tracker latencies, upload ratios) to the Admin Torrent Health Dashboard.

### Non-Goals
* Replacing `torrent-stream` or rewriting the core BitTorrent wire protocol from scratch.
* Circumventing DRM or interacting with unauthorized commercial content indexers.
* Modifying client browser video players (Video.js / HTML5 `<video>` elements remain unchanged).

### Anti-Goals
* **Never degrade playback for active streams:** Background tracker health scrapes and DHT routing maintenance must run asynchronously with zero CPU spikes or thread blocking.
* **No runaway disk or memory leaks:** DHT routing caches must be strictly capped (max 500 verified nodes), and completed torrent cache files must follow existing 24-hour cleanup policies.

---

## 3. Constraints
* **Runtime:** Node.js v20+ with Fastify v4 backend on port 8080 (or `PORT`).
* **Existing Libraries:** Built upon `torrent-stream`, `bittorrent-dht`, `torrent-discovery`, and SQLite/Prisma ORM.
* **Security Guardrails:** All info-hashes, tracker URLs, and WebSeed domains must pass strict sanitization checks (no path traversal, valid hex/base32 info-hashes, SSRF protection on HTTP fallbacks).

---

## 4. Architectural Approaches

### Considered Approaches
1. **Approach 1: Modular Engine Subsystems (Chosen)**  
   Create decoupled managers in `src/engine/` (`dhtManager.ts`, `trackerManager.ts`, `swarmOptimizer.ts`, `pexManager.ts`, `webseedManager.ts`). Fastify server lifecycle in `src/server.ts` boots and stops shared services cleanly.  
   *Tradeoff:* Requires clean lifecycle management and shared references, but offers maximum testability, isolation, and safety.
2. **Approach 2: Monolithic Inline Injection in `torrentEngine.ts` (Rejected)**  
   Write all logic directly inside `torrentEngine.ts` as inline helper functions.  
   *Tradeoff:* Pushes a 472-line file past 700+ lines, tightly couples streaming logic with background network scraping, and prevents isolated unit testing.

---

## 5. Detailed Phase Specifications (In Order)

### Phase 1: Shared Persistent DHT (BEP 0005)
* **Component:** `src/engine/dhtManager.ts`
* **Implementation:**
  * Initialize a singleton `DHT` instance from `bittorrent-dht`.
  * Bind to configurable UDP port (default: 6881, fallback to ephemeral port).
  * Load bootstrap nodes: `router.bittorrent.com:6881`, `dht.transmissionbt.com:6881`, `router.utorrent.com:6881`.
  * **Persistence:** On server shutdown (`onClose`), call `dht.toArray()` and persist up to 500 node addresses (`{ host, port }`) to `data/dht-nodes.json`. On server startup, read this cache and call `dht.addNode(node)` for instant warmup.
  * **Engine Injection:** In `src/engine/torrentEngine.ts`, pass `{ dht: getSharedDht() }` into `torrentStream(input, opts)`.

### Phase 2: Multi-Tracker Tiering & Health Pruner (BEP 0012)
* **Component:** `src/engine/trackerManager.ts`
* **Implementation:**
  * Background worker executes BEP 15 UDP `action: 0` (Connection Request) against all URLs in `MASTER_TRACKERS` with a 2500ms timeout. (Stateless latency check, zero risk of rate limits or missing info-hashes).
  * Measures response round-trip time and packet success rate.
  * Prunes dead or timed-out trackers from the active rotation.
  * Sorts `MASTER_TRACKERS` so responsive, low-latency UDP endpoints are at the head of announce lists.
  * Automatically enriches magnet URIs with verified healthy announce tiers.

### Phase 3: Optimistic Unchoking & Reciprocal Uploads (BEP 0003)
* **Component:** `src/engine/swarmOptimizer.ts`
* **Implementation:**
  * Configure `torrent-stream` options: increase `uploads` to `25` (up from default `10`).
  * Add piece availability wire sorting: when incoming wires connect, inspect bitfields to prioritize peers holding pieces needed for the current playback head.
  * **Grace Period Seeding:** When active stream viewers drop to zero (`getActiveStreamCount(infoHash) === 0`), initiate a 15-minute grace period. The engine remains seeding *only* the cached pieces already downloaded during playback (never downloading unrequested pieces in the background), keeping the server's peer reputation high.

### Phase 4: Peer Exchange (PEX / BEP 0011) & Extension Protocol
* **Component:** `src/engine/pexManager.ts`
* **Implementation:**
  * Unidirectional (receive-only) PEX consumer.
  * Decorates wire handshakes to advertise extension compatibility.
  * When a peer wire connects, listen on `wire.on('extended')` for `ut_pex` messages, decode the compact `added` peer lists, and pipe discovered peers into `engine.connect(addr)`.

### Phase 5: WebSeeds (BEP 0019 / HTTP Fallback Streaming Proxy)
* **Component:** `src/engine/webseedManager.ts` & `src/routes/stream.ts`
* **Implementation:**
  * Route-level HTTP streaming proxy pattern: When a torrent stream experiences a stalled swarm (active seeders < 3 and download speed < 50 KB/s) and a WebSeed URL (`ws=` or database `webseedUrl`) is configured, `/api/v1/stream/:infoHash` transparently proxies HTTP Range requests from the remote WebSeed mirror directly to the browser player.
  * Fully avoids monkey-patching `torrent-stream` internal piece verification closures, ensuring zero buffering and guaranteed 100% uptime for rare media.

---

## 6. What's Left to the Builder
* Specific interval timing constants (12-hour tracker ping interval, 15-minute seed grace period).
* File path validation and automatic creation of `data/` directory for `dht-nodes.json`.
* Writing Vitest unit tests for each manager in `src/engine/__tests__/`.
