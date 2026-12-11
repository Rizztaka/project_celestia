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
