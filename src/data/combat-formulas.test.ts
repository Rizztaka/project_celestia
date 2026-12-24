import { describe, it, expect } from 'vitest';
import {
  calculateCritMultiplier,
  calculateDefMultiplier,
  calculateEffectiveResMultiplier,
  calculateEmBonusAmplifying,
  calculateEmBonusAdditive,
  calculateEmBonusTransformative,
  calculateTransformativeReactionDamage,
  LEVEL_MULTIPLIERS,
} from './combat-formulas';

describe('M13.4 Exact Genshin Combat Formulas', () => {
  it('computes exact DEF multiplier including DEF reduction and DEF ignore', () => {
    // Lv.90 attacker vs Lv.100 enemy -> (90 + 100) / ((90 + 100) + (100 + 100)) = 190 / 390 = 0.487179
    expect(calculateDefMultiplier(90, 100, 0, 0)).toBeCloseTo(190 / 390, 5);
    // Nahida C2 (30% DEF shred) + Raiden C2 (60% DEF ignore): (100+100)*(1-0.3)*(1-0.6) = 56; 190 / 246 = 0.77236
    expect(calculateDefMultiplier(90, 100, 30, 60)).toBeCloseTo(190 / (190 + 56), 5);
  });

  it('reuses RES piecewise formula properly across positive, 0, and negative resistance', () => {
    expect(calculateEffectiveResMultiplier(10, 0)).toBeCloseTo(0.9, 5);
    expect(calculateEffectiveResMultiplier(10, 40)).toBeCloseTo(1.15, 5);
    expect(calculateEffectiveResMultiplier(75, 0)).toBeCloseTo(0.25, 5);
  });

  it('clamps CRIT Rate strictly in [0, 1] and computes crit multiplier accurately', () => {
    expect(calculateCritMultiplier(120, 200)).toBeCloseTo(3.0, 5);
    expect(calculateCritMultiplier(-20, 150)).toBeCloseTo(1.0, 5);
    expect(calculateCritMultiplier(50, 100)).toBeCloseTo(1.5, 5);
  });

  it('computes amplifying, additive, and transformative EM scaling accurately', () => {
    // 278 * EM / (EM + 1400) -> at 200 EM: 55600 / 1600 = 34.75% (0.3475)
    expect(calculateEmBonusAmplifying(200)).toBeCloseTo((2.78 * 200) / 1600, 5);
    // 5 * EM / (EM + 1200) -> at 300 EM: 1500 / 1500 = 1.0
    expect(calculateEmBonusAdditive(300)).toBeCloseTo(1.0, 5);
    // 16 * EM / (EM + 2000) -> at 1000 EM: 16000 / 3000 = 5.3333
    expect(calculateEmBonusTransformative(1000)).toBeCloseTo(16 / 3, 5);
    expect(LEVEL_MULTIPLIERS[90]).toBeCloseTo(1446.85, 1);

    // Hyperbloom at Lv.90, 900 EM, 30% Deepwood shred vs 10% base Dendro RES -> resMult 1.1
    const dmg = calculateTransformativeReactionDamage({
      reaction: 'hyperbloom',
      triggerLevel: 90,
      em: 900,
      reactionBonusPct: 0,
      enemyBaseResPct: 10,
      resShredPct: 30,
    });
    expect(dmg).toBeGreaterThan(28000);
    expect(dmg).toBeLessThan(35000);
  });

  it('preserves exact verified LEVEL_MULTIPLIERS anchors and uses monotonic exponential interpolation', () => {
    expect(LEVEL_MULTIPLIERS[1]).toBeCloseTo(17.1656, 4);
    expect(LEVEL_MULTIPLIERS[20]).toBeCloseTo(80.5847, 4);
    expect(LEVEL_MULTIPLIERS[40]).toBeCloseTo(207.382, 3);
    expect(LEVEL_MULTIPLIERS[50]).toBeCloseTo(323.597, 3);
    expect(LEVEL_MULTIPLIERS[60]).toBeCloseTo(492.885, 3);
    expect(LEVEL_MULTIPLIERS[70]).toBeCloseTo(765.640231, 6);
    expect(LEVEL_MULTIPLIERS[75]).toBeCloseTo(914.229, 3);
    expect(LEVEL_MULTIPLIERS[80]).toBeCloseTo(1077.443668, 6);
    expect(LEVEL_MULTIPLIERS[85]).toBeCloseTo(1253.8357, 4);
    expect(LEVEL_MULTIPLIERS[90]).toBeCloseTo(1446.853458, 6);

    for (let lv = 2; lv <= 90; lv++) {
      expect(LEVEL_MULTIPLIERS[lv]).toBeGreaterThan(LEVEL_MULTIPLIERS[lv - 1]);
    }

    // Midpoints between anchors follow geometric mean (exponential fit), strictly below arithmetic mean
    const geoMid45 = Math.sqrt(LEVEL_MULTIPLIERS[40] * LEVEL_MULTIPLIERS[50]);
    const arithMid45 = (LEVEL_MULTIPLIERS[40] + LEVEL_MULTIPLIERS[50]) / 2;
    expect(LEVEL_MULTIPLIERS[45]).toBeCloseTo(geoMid45, 6);
    expect(LEVEL_MULTIPLIERS[45]).toBeLessThan(arithMid45);

    const geoMid65 = Math.sqrt(LEVEL_MULTIPLIERS[60] * LEVEL_MULTIPLIERS[70]);
    expect(LEVEL_MULTIPLIERS[65]).toBeCloseTo(geoMid65, 6);
  });
});
