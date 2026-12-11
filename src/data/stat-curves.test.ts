import { describe, it, expect } from 'vitest';
import genshindb from 'genshin-db';
import {
  inferAscensionForLevel,
  parseWeaponSubstat,
  resolveCharacterStatsAtLevel,
  resolveWeaponStatsAtLevel,
} from './stat-curves';

describe('M13.2 Character & Weapon Lv.1-90 Stat Curves', () => {
  it('returns exact Lv.90/A6 identity matching SSOT stats', () => {
    const res = resolveCharacterStatsAtLevel({
      rarity: 4,
      level: 90,
      ascension: 6,
      base90: {
        hp: 12397,
        attack: 191,
        defense: 771,
        specializedStat: 'Energy Recharge',
        specializedValue: '+26.7%',
      },
    });
    expect(res.hp).toBeCloseTo(12397, 0);
    expect(res.attack).toBeCloseTo(191, 0);
    expect(res.defense).toBeCloseTo(771, 0);
    expect(res.specializedStatKey).toBe('enerRech_');
    expect(res.specializedValue).toBeCloseTo(26.7, 1);
    expect(res.ascensionInferred).toBe(false);
  });

  it('scales Lv.80/A5 and Lv.80/A6 4-star and 5-star characters accurately vs genshin-db', () => {
    const bennettDb = genshindb.characters('Bennett')!;
    const lv80A5Db = bennettDb.stats(80);
    const lv80A6Db = bennettDb.stats(80, '+');
    const lv90Db = bennettDb.stats(90);

    const res80A5 = resolveCharacterStatsAtLevel({
      rarity: 4,
      level: 80,
      ascension: 5,
      base90: {
        hp: lv90Db.hp ?? 0,
        attack: lv90Db.attack ?? 0,
        defense: lv90Db.defense ?? 0,
        specializedStat: 'Energy Recharge',
        specializedValue: '+26.7%',
      },
    });
    const res80A6 = resolveCharacterStatsAtLevel({
      rarity: 4,
      level: 80,
      ascension: 6,
      base90: {
        hp: lv90Db.hp ?? 0,
        attack: lv90Db.attack ?? 0,
        defense: lv90Db.defense ?? 0,
        specializedStat: 'Energy Recharge',
        specializedValue: '+26.7%',
      },
    });

    expect(Math.abs(res80A5.attack - (lv80A5Db.attack ?? 0)) / (lv80A5Db.attack ?? 1)).toBeLessThan(0.015);
    expect(Math.abs(res80A5.hp - (lv80A5Db.hp ?? 0)) / (lv80A5Db.hp ?? 1)).toBeLessThan(0.015);
    expect(res80A5.specializedValue).toBeCloseTo(20.0, 0);
    expect(Math.abs(res80A6.attack - (lv80A6Db.attack ?? 0)) / (lv80A6Db.attack ?? 1)).toBeLessThan(0.015);
    expect(res80A6.specializedValue).toBeCloseTo(26.7, 1);

    const huTaoDb = genshindb.characters('Hu Tao')!;
    const huLv70A4Db = huTaoDb.stats(70);
    const huLv90Db = huTaoDb.stats(90);
    const hu70 = resolveCharacterStatsAtLevel({
      rarity: 5,
      level: 70,
      ascension: 4,
      base90: {
        hp: huLv90Db.hp ?? 0,
        attack: huLv90Db.attack ?? 0,
        defense: huLv90Db.defense ?? 0,
        specializedStat: 'CRIT DMG',
        specializedValue: '+38.4%',
      },
    });
    expect(Math.abs(hu70.hp - (huLv70A4Db.hp ?? 0)) / (huLv70A4Db.hp ?? 1)).toBeLessThan(0.015);
    expect(hu70.specializedValue).toBeCloseTo(19.2, 1);
  });

  it('infers minimum legal ascension at boundary levels and flags ascensionInferred', () => {
    expect(inferAscensionForLevel(80)).toEqual({ ascension: 5, inferred: true });
    expect(inferAscensionForLevel(85)).toEqual({ ascension: 6, inferred: true });
    expect(inferAscensionForLevel(90)).toEqual({ ascension: 6, inferred: true });
  });

  it('scales Lv.1-90 weapons accurately and parses substat strings deterministically', () => {
    expect(parseWeaponSubstat('critDMG_', '66.2%')).toEqual({ key: 'critDMG_', value: 66.2 });
    expect(parseWeaponSubstat('eleMas', '165')).toEqual({ key: 'eleMas', value: 165 });

    const favDb = genshindb.weapons('Favonius Sword')!;
    const fav80 = favDb.stats(80);
    const fav90 = favDb.stats(90);
    const res = resolveWeaponStatsAtLevel({
      rarity: 4,
      level: 80,
      ascension: 5,
      baseAtk90: fav90.attack ?? 0,
      subStatType: 'enerRech_',
      subStatValue90: '61.3%',
    });

    expect(Math.abs(res.baseAtk - (fav80.attack ?? 0)) / (fav80.attack ?? 1)).toBeLessThan(0.015);
    expect(Math.abs(res.subStatValue - (fav80.specialized ?? 0) * 100) / ((fav80.specialized ?? 1) * 100)).toBeLessThan(0.015);
  });
});
