import type { ArtifactSlot, StatKey } from '../types/genshin';

/**
 * Canonical Level 20 5-star maximum main stat values by slot.
 */
export const MAIN_STAT_MAX_VALUES: Record<ArtifactSlot, Partial<Record<StatKey, number>>> = {
  flower: { hp: 4780 },
  plume: { atk: 311 },
  sands: {
    hp_: 46.6,
    atk_: 46.6,
    def_: 58.3,
    enerRech_: 51.8,
    eleMas: 186.5,
  },
  goblet: {
    hp_: 46.6,
    atk_: 46.6,
    def_: 58.3,
    eleMas: 186.5,
    pyro_dmg_: 46.6,
    hydro_dmg_: 46.6,
    dendro_dmg_: 46.6,
    electro_dmg_: 46.6,
    anemo_dmg_: 46.6,
    cryo_dmg_: 46.6,
    geo_dmg_: 46.6,
    physical_dmg_: 58.3,
  },
  circlet: {
    hp_: 46.6,
    atk_: 46.6,
    def_: 58.3,
    critRate_: 31.1,
    critDMG_: 62.2,
    heal_: 35.9,
    eleMas: 186.5,
  },
};

export const MAX_ARTIFACT_LEVEL_BY_RARITY: Record<number, number> = {
  1: 4,
  2: 4,
  3: 12,
  4: 16,
  5: 20,
};

interface MainStatRarityCurve {
  level0: number;
  max: number;
}

/**
 * Canonical Genshin Impact artifact main-stat curves keyed by StatKey and rarity (1★..5★).
 * In-game main stats interpolate linearly from Lv.0 to the rarity's max level:
 *   5★ -> Lv.20, 4★ -> Lv.16, 3★ -> Lv.12, 2★ -> Lv.4, 1★ -> Lv.4.
 */
const MAIN_STAT_CURVES: Partial<Record<StatKey, Record<number, MainStatRarityCurve>>> = {
  hp: {
    5: { level0: 717, max: 4780 },
    4: { level0: 645, max: 3571 },
    3: { level0: 430, max: 1893 },
    2: { level0: 258, max: 551 },
    1: { level0: 129, max: 324 },
  },
  atk: {
    5: { level0: 47, max: 311 },
    4: { level0: 42, max: 232 },
    3: { level0: 28, max: 123 },
    2: { level0: 17, max: 36 },
    1: { level0: 8, max: 21 },
  },
  hp_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  atk_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  def_: {
    5: { level0: 8.7, max: 58.3 },
    4: { level0: 6.6, max: 43.5 },
    3: { level0: 4.4, max: 28.9 },
    2: { level0: 2.6, max: 8.7 },
    1: { level0: 1.3, max: 4.4 },
  },
  eleMas: {
    5: { level0: 28.0, max: 186.5 },
    4: { level0: 21.0, max: 139.3 },
    3: { level0: 14.0, max: 92.5 },
    2: { level0: 8.4, max: 28.0 },
    1: { level0: 4.2, max: 14.0 },
  },
  enerRech_: {
    5: { level0: 7.8, max: 51.8 },
    4: { level0: 5.8, max: 38.7 },
    3: { level0: 3.9, max: 25.7 },
    2: { level0: 2.3, max: 7.8 },
    1: { level0: 1.2, max: 3.9 },
  },
  critRate_: {
    5: { level0: 4.7, max: 31.1 },
    4: { level0: 3.5, max: 23.2 },
    3: { level0: 2.3, max: 15.4 },
    2: { level0: 1.4, max: 4.7 },
    1: { level0: 0.7, max: 2.3 },
  },
  critDMG_: {
    5: { level0: 9.3, max: 62.2 },
    4: { level0: 7.0, max: 46.4 },
    3: { level0: 4.7, max: 30.9 },
    2: { level0: 2.8, max: 9.3 },
    1: { level0: 1.4, max: 4.7 },
  },
  heal_: {
    5: { level0: 5.4, max: 35.9 },
    4: { level0: 4.0, max: 26.8 },
    3: { level0: 2.7, max: 17.8 },
    2: { level0: 1.6, max: 5.4 },
    1: { level0: 0.8, max: 2.7 },
  },
  physical_dmg_: {
    5: { level0: 8.7, max: 58.3 },
    4: { level0: 6.6, max: 43.5 },
    3: { level0: 4.4, max: 28.9 },
    2: { level0: 2.6, max: 8.7 },
    1: { level0: 1.3, max: 4.4 },
  },
  pyro_dmg_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  hydro_dmg_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  electro_dmg_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  anemo_dmg_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  dendro_dmg_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  cryo_dmg_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
  geo_dmg_: {
    5: { level0: 7.0, max: 46.6 },
    4: { level0: 5.2, max: 34.8 },
    3: { level0: 3.5, max: 23.1 },
    2: { level0: 2.1, max: 7.0 },
    1: { level0: 1.0, max: 3.5 },
  },
};

const FLAT_INTEGER_MAIN_STATS = new Set<StatKey>(['hp', 'atk']);

/**
 * Returns the canonical Genshin Impact artifact main-stat value for `(mainStatKey, rarity, level)`.
 * Percentage stats are returned in percentage-point units (e.g. `31.1` for 31.1% CRIT Rate, `58.3` for 58.3% DEF%).
 * Flat HP/ATK are rounded to integers; EM and percentage stats retain 1 decimal place (preserving `186.5` at 5★ +20).
 * Returns `0` for unrecognized main-stat keys.
 */
export function getArtifactMainStatValue(
  mainStatKey: StatKey,
  rarity: number = 5,
  level: number = 20,
): number {
  const curves = MAIN_STAT_CURVES[mainStatKey];
  if (!curves) return 0;

  const clampedRarity = Number.isFinite(rarity)
    ? Math.max(1, Math.min(5, Math.floor(rarity)))
    : 5;
  const curve = curves[clampedRarity] ?? curves[5];
  if (!curve) return 0;

  const maxLevel = MAX_ARTIFACT_LEVEL_BY_RARITY[clampedRarity] ?? 20;
  const clampedLevel = Number.isFinite(level)
    ? Math.max(0, Math.min(maxLevel, level))
    : maxLevel;

  if (clampedLevel === 0) return curve.level0;
  if (clampedLevel === maxLevel) return curve.max;

  const raw = curve.level0 + (curve.max - curve.level0) * (clampedLevel / maxLevel);
  if (FLAT_INTEGER_MAIN_STATS.has(mainStatKey)) {
    return Math.round(raw);
  }
  return Math.round(raw * 10) / 10;
}

/** Returns true when a Genshin `StatKey` represents a percentage stat (suffix `_`). */
export function isPercentStatKey(statKey: StatKey | string): boolean {
  return statKey.endsWith('_');
}
