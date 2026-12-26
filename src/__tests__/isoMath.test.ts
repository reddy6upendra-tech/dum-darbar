import { describe, expect, it } from 'vitest';
import { clampGrid, depthSortKey, gridToScreen, screenToGrid } from '../game/IsoMath';

describe('IsoMath 2:1 projection', () => {
  it('round-trips grid coordinates accurately through screen space', () => {
    const samples = [
      { gx: 0, gy: 0 },
      { gx: 5.5, gy: 4.2 },
      { gx: 11, gy: 2 },
      { gx: 3.25, gy: 9.75 },
    ];
    for (const s of samples) {
      const screen = gridToScreen(s.gx, s.gy);
      const back = screenToGrid(screen.x, screen.y);
      expect(back.gx).toBeCloseTo(s.gx, 6);
      expect(back.gy).toBeCloseTo(s.gy, 6);
    }
  });

  it('produces monotonic depth sort keys down-screen', () => {
    expect(depthSortKey(5, 5)).toBeGreaterThan(depthSortKey(3, 3));
    expect(depthSortKey(4, 4, 24)).toBeGreaterThan(depthSortKey(4, 4, 5));
  });

  it('clamps avatar coordinates safely inside courtyard bounds', () => {
    const low = clampGrid(-3, -1);
    const high = clampGrid(99, 42);
    expect(low.gx).toBeGreaterThanOrEqual(0.5);
    expect(low.gy).toBeGreaterThanOrEqual(0.5);
    expect(high.gx).toBeLessThanOrEqual(11.5);
    expect(high.gy).toBeLessThanOrEqual(11.5);
  });
});
