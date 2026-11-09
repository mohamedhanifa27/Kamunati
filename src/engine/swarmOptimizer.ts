export interface SwarmConfig {
  connections: number;
  uploads: number;
  [key: string]: any;
}

interface GraceEntry {
  timer: NodeJS.Timeout;
  expiresAt: number;
  engine: any;
}

const activeGracePeriods = new Map<string, GraceEntry>();
const DEFAULT_GRACE_PERIOD_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Returns tuned swarm parameters for sequential streaming reciprocity.
 */
export function createSwarmConfig(overrides?: Partial<SwarmConfig>): SwarmConfig {
  return {
    connections: 120,
    uploads: 25,
    ...overrides
  };
}

/**
 * Prioritizes peer wires that hold pieces required for the immediate playback head.
 */
export function prioritizeWiresByBitfield(engine: any, targetPieceIndex: number): void {
  if (!engine || !engine.swarm || !Array.isArray(engine.swarm.wires)) return;
  try {
    engine.swarm.wires.sort((a: any, b: any) => {
      const aHas = a && a.peerPieces && typeof a.peerPieces.get === 'function' && Boolean(a.peerPieces.get(targetPieceIndex));
      const bHas = b && b.peerPieces && typeof b.peerPieces.get === 'function' && Boolean(b.peerPieces.get(targetPieceIndex));
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      return 0;
    });
  } catch {}
}

/**
 * Initiates an idle seeding grace period when active viewers drain to zero.
 * The engine continues reciprocal seeding of cached pieces without downloading new ones.
 */
export function scheduleSeedingGracePeriod(
  infoHash: string,
  engineInstance: any,
  gracePeriodMs = DEFAULT_GRACE_PERIOD_MS
): void {
  const key = infoHash.toLowerCase();

  // Clear existing timer if re-scheduled
  cancelSeedingGracePeriod(key);

  const expiresAt = Date.now() + gracePeriodMs;
  const timer = setTimeout(() => {
    activeGracePeriods.delete(key);
    try {
      if (engineInstance && typeof engineInstance.destroy === 'function') {
        engineInstance.destroy(() => {
          console.log(`[SwarmOptimizer] Grace period ended for ${key}, engine destroyed.`);
        });
      }
    } catch (err: any) {
      console.warn(`[SwarmOptimizer] Error destroying engine after grace period: ${err.message}`);
    }
  }, gracePeriodMs);

  activeGracePeriods.set(key, {
    timer,
    expiresAt,
    engine: engineInstance
  });
}

/**
 * Cancels active seeding grace period when a viewer attaches to the stream.
 */
export function cancelSeedingGracePeriod(infoHash: string): void {
  const key = infoHash.toLowerCase();
  const entry = activeGracePeriods.get(key);
  if (entry) {
    clearTimeout(entry.timer);
    activeGracePeriods.delete(key);
  }
}

/**
 * Retrieves remaining grace period duration for a given swarm.
 */
export function getGracePeriodStatus(infoHash: string): { inGracePeriod: boolean; remainingMs: number } {
  const key = infoHash.toLowerCase();
  const entry = activeGracePeriods.get(key);
  if (!entry) {
    return { inGracePeriod: false, remainingMs: 0 };
  }
  const remainingMs = Math.max(0, entry.expiresAt - Date.now());
  return {
    inGracePeriod: remainingMs > 0,
    remainingMs
  };
}
