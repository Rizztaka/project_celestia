import { describe, it, expect } from 'vitest';
import { resolveCharacterActionScalings } from './talent-action-map';

describe('M13.3 Talent Action Mapping & Lazy Talent Loader', () => {
  it('extracts exact Lv.9/Lv.10 multipliers from lazy talent-scaling JSON for core kits', async () => {
    const xianglingBurst = await resolveCharacterActionScalings('Xiangling', {
      auto: 1,
      skill: 9,
      burst: 10,
    });
    expect(xianglingBurst.some((h) => h.attackType === 'burst' && h.snapshots)).toBe(true);
    const pyronadoTick = xianglingBurst.find((h) => h.id === 'xiangling_pyronado_swing');
    expect(pyronadoTick).toBeDefined();
    expect(pyronadoTick!.multiplier).toBeGreaterThan(1.8);
    expect(pyronadoTick!.confidence).toBe('verified_data');

    const furinaActions = await resolveCharacterActionScalings('Furina', {
      auto: 1,
      skill: 10,
      burst: 10,
    });
    expect(furinaActions.some((h) => h.scalingStat === 'hp' && !h.snapshots)).toBe(true);
    // Regression guard: Salon Solitaire DMG params (param3/4/5) must never revert to skill Duration param2 (30s).
    for (const hit of furinaActions) {
      expect(hit.multiplier).toBeLessThan(0.5);
    }

    const huTaoActions = await resolveCharacterActionScalings('HuTao', { auto: 10, skill: 10, burst: 10 });
    expect(huTaoActions.find((h) => h.id === 'hutao_charged')!.multiplier).toBeCloseTo(2.42565, 3);

    const raidenActions = await resolveCharacterActionScalings('RaidenShogun', { auto: 6, skill: 9, burst: 10 });
    expect(raidenActions.find((h) => h.id === 'raiden_musou_isshin_n1')!.multiplier).toBeCloseTo(0.798, 2);

    const mavuikaActions = await resolveCharacterActionScalings('Mavuika', { auto: 1, skill: 10, burst: 10 });
    expect(mavuikaActions.find((h) => h.id === 'mavuika_flamestrider_ca')!.multiplier).toBeCloseTo(1.955, 2);

    const chascaActions = await resolveCharacterActionScalings('Chasca', { auto: 1, skill: 10, burst: 10 });
    expect(chascaActions.find((h) => h.id === 'chasca_shining_shell')!.multiplier).toBeCloseTo(2.998, 2);
  });

  it('returns explicit Approximation fallback when a kit has no custom hit map', async () => {
    const odetteActions = await resolveCharacterActionScalings('Odette', {
      auto: 9,
      skill: 9,
      burst: 9,
    });
    expect(odetteActions.length).toBeGreaterThan(0);
    expect(odetteActions.every((h) => h.confidence === 'approximation')).toBe(true);
  });
});
