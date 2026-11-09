import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createSwarmConfig, scheduleSeedingGracePeriod, cancelSeedingGracePeriod, getGracePeriodStatus } from './swarmOptimizer';

describe('Swarm Optimizer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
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
    expect(getGracePeriodStatus('abcd1234ef').inGracePeriod).toBe(false);
  });
});
