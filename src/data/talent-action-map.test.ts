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

  it('extracts label-verified Lv.10 direct-element multipliers for Phase 7 v7.3 & Cryo Traveler kits', async () => {
    // Anastasya: skill.param1 (Tap Skill DMG), skill.param3 (Palestar Crown Cryo DMG), burst.param1 (To the New World Skill DMG)
    const anastasya = await resolveCharacterActionScalings('Anastasya', { auto: 6, skill: 10, burst: 10 });
    expect(anastasya.map((h) => h.id)).toEqual([
      'anastasya_tap_skill',
      'anastasya_crown_cryo',
      'anastasya_burst_init',
    ]);
    expect(anastasya.find((h) => h.id === 'anastasya_tap_skill')!.multiplier).toBeCloseTo(2.1276, 4);
    expect(anastasya.find((h) => h.id === 'anastasya_crown_cryo')!.multiplier).toBeCloseTo(1.152, 4);
    expect(anastasya.find((h) => h.id === 'anastasya_burst_init')!.multiplier).toBeCloseTo(3.6072, 4);
    expect(anastasya.every((h) => h.element === 'Cryo' && h.confidence === 'community_reference')).toBe(true);

    // Danica: skill.param1/4, burst.param1/3/4 (never CD/duration/shield/ATK bonus rows)
    const danica = await resolveCharacterActionScalings('Danica', { auto: 6, skill: 10, burst: 10 });
    expect(danica.map((h) => h.id)).toEqual([
      'danica_skill_init',
      'danica_anchor_coord',
      'danica_burst_h1',
      'danica_burst_h234',
      'danica_burst_h5',
    ]);
    expect(danica.find((h) => h.id === 'danica_skill_init')!.multiplier).toBeCloseTo(0.769536, 4);
    expect(danica.find((h) => h.id === 'danica_anchor_coord')!.multiplier).toBeCloseTo(0.68544, 4);
    expect(danica.find((h) => h.id === 'danica_burst_h1')!.multiplier).toBeCloseTo(1.346112, 4);
    expect(danica.find((h) => h.id === 'danica_burst_h234')!.multiplier).toBeCloseTo(0.212544, 4);
    expect(danica.find((h) => h.id === 'danica_burst_h5')!.multiplier).toBeCloseTo(1.558656, 4);
    // Regression guard: Danica burst.param7 (Max ATK Bonus 400) and skill.param11 (Duration 25s) must never leak in.
    for (const hit of danica) {
      expect(hit.multiplier).toBeLessThan(5);
      expect(hit.element).toBe('Electro');
    }

    // TravelerCryo: skill.param1/2, burst.param1 (never CD 15s / Duration 12s / Energy 60)
    const tCryo = await resolveCharacterActionScalings('TravelerCryo', { auto: 6, skill: 10, burst: 10 });
    expect(tCryo.map((h) => h.id)).toEqual([
      'traveler_cryo_skill',
      'traveler_cryo_ice_crystal',
      'traveler_cryo_burst_javelin',
    ]);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_skill')!.multiplier).toBeCloseTo(1.65024, 4);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_ice_crystal')!.multiplier).toBeCloseTo(0.385056, 4);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_burst_javelin')!.multiplier).toBeCloseTo(0.992358, 4);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_burst_javelin')!.hitsPerRotation).toBe(3);
  });
});
