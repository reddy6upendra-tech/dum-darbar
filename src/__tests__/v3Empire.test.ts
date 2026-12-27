import { describe, expect, it } from 'vitest';
import { BRANCH_SLOTS, CHOTU_UPGRADES, computeTierProgress, DECOR_PRESETS, INGREDIENT_EMOJI, MAX_TIER, RECIPE_EMOJI, TIER_INFO } from '../lib/constants';
import { CameraController } from '../game/CameraController';
import type { Container } from 'pixi.js';

describe('v3 Deccan Empire rules', () => {
  it('defines progressive tiers 1 through 10 with strictly increasing XP thresholds', () => {
    expect(MAX_TIER).toBe(10);
    for (let t = 1; t < 10; t++) {
      expect(TIER_INFO[t + 1].minXp).toBeGreaterThan(TIER_INFO[t].minXp);
      expect(TIER_INFO[t].nextXp).toBe(TIER_INFO[t + 1].minXp);
    }
    expect(computeTierProgress(160000, 10)).toBe(100);
    expect(computeTierProgress(15000, 6)).toBe(0);
    expect(computeTierProgress(22500, 6)).toBeCloseTo(50, 1);
  });

  it('includes 3 new Hyderabadi dishes and ingredients', () => {
    expect(RECIPE_EMOJI.mirchi_salan).toBeTruthy();
    expect(RECIPE_EMOJI.pathar_gosht).toBeTruthy();
    expect(RECIPE_EMOJI.qubani_meetha).toBeTruthy();
    expect(INGREDIENT_EMOJI.stone_spices).toBeTruthy();
    expect(INGREDIENT_EMOJI.peanut_sesame).toBeTruthy();
    expect(INGREDIENT_EMOJI.apricot).toBeTruthy();
  });

  it('configures 3 adjacent sister branch plots starting at Tier 5', () => {
    expect(BRANCH_SLOTS).toHaveLength(3);
    expect(BRANCH_SLOTS[0]).toMatchObject({ slot: 1, minTier: 5, fee: 15000 });
    expect(BRANCH_SLOTS[1]).toMatchObject({ slot: 2, minTier: 7, fee: 30000 });
    expect(BRANCH_SLOTS[2]).toMatchObject({ slot: 3, minTier: 9, fee: 60000 });
  });

  it('expands camera pan bounds when empire mode is enabled', () => {
    const cam = new CameraController({
      scale: { set: () => undefined },
      position: { set: () => undefined },
    } as unknown as Container);
    cam.setEmpireMode(true);
    cam.focusOnWorld(1100, 200);
    expect(cam.getTargetOffset().x).toBe(-1100);
    expect(CHOTU_UPGRADES).toHaveLength(3);
    expect(DECOR_PRESETS.awning.length).toBeGreaterThanOrEqual(4);
  });
});
