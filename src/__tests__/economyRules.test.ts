import { describe, expect, it } from 'vitest';
import { computeRatingAvg, computeTierProgress, computeUpgradeCost, formatDuration, formatRupees } from '../lib/constants';

describe('Dum Darbar economy formulas', () => {
  it('clamps ratings safely between 1.00 and 5.00', () => {
    expect(computeRatingAvg(50, 5)).toBe(5);
    expect(computeRatingAvg(0, 10)).toBe(1);
    expect(computeRatingAvg(23, 5)).toBe(4.6);
  });

  it('scales equipment upgrade costs exponentially with level', () => {
    expect(computeUpgradeCost(450, 1.75, 1)).toBe(450);
    expect(computeUpgradeCost(450, 1.75, 2)).toBe(788);
    expect(computeUpgradeCost(450, 1.75, 3)).toBe(1378);
  });

  it('computes tier progress percentage properly', () => {
    expect(computeTierProgress(0, 1)).toBe(0);
    expect(computeTierProgress(125, 1)).toBe(50);
    expect(computeTierProgress(250, 1)).toBe(100);
    expect(computeTierProgress(99999, 5)).toBe(100);
  });

  it('formats rupees and durations cleanly', () => {
    expect(formatRupees(12500)).toBe('₹12,500');
    expect(formatDuration(42)).toBe('42s');
    expect(formatDuration(125)).toBe('2:05');
  });
});
