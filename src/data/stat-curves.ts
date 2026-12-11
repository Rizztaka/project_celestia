import type { CharacterStats, Element, StatKey } from '../types/genshin';

export interface ResolvedLevelCharacterStats {
  hp: number;
  attack: number;
  defense: number;
  specializedStatKey: StatKey | null;
  specializedValue: number;
  ascension: number;
  ascensionInferred: boolean;
}

export interface ResolvedLevelWeaponStats {
  baseAtk: number;
  subStatKey: StatKey | null;
  subStatValue: number;
  ascension: number;
  ascensionInferred: boolean;
}

const CHAR_LEVEL_CHECKPOINTS: readonly [number, number, number][] = [
  // [level, 4-star level-only factor (Lv90=1), 5-star level-only factor (Lv90=1)]
  [1, 0.11978, 0.11443],
  [20, 0.30770, 0.29683],
  [40, 0.50545, 0.49285],
  [50, 0.60439, 0.59229],
  [60, 0.70332, 0.69276],
  [70, 0.80214, 0.79414],
  [80, 0.90107, 0.89667],
  [90, 1.0, 1.0],
];

/** Canonical character ascension weights [A0..A6] summing 38/27/36/27/27/27 (=182). */
const CHAR_ASCENSION_WEIGHTS: readonly number[] = [
  0,
  38 / 182,
  65 / 182,
  101 / 182,
  128 / 182,
  155 / 182,
  1,
];

/** Canonical character specialized ascension bonus fraction at [A0..A6]. */
const CHAR_SPECIALIZED_ASC_FRACTION: readonly number[] = [
  0,
  0,
  0.25,
  0.5,
  0.5,
  0.75,
  1.0,
];

const WEAPON_ATK_CHECKPOINTS: readonly [number, number, number, number][] = [
  // [level, 1-3★ level-only factor, 4★ level-only factor, 5★ level-only factor]
  [1, 0.13612, 0.13746, 0.10900],
  [20, 0.26105, 0.26711, 0.22481],
  [40, 0.45735, 0.45733, 0.40905],
  [50, 0.57380, 0.57505, 0.52500],
  [60, 0.68970, 0.69205, 0.64254],
  [70, 0.80455, 0.80800, 0.76186],
  [80, 0.91930, 0.92345, 0.88255],
  [90, 1.0, 1.0, 1.0],
];

const WEAPON_SUBSTAT_CHECKPOINTS: readonly [number, number][] = [
  [1, 0.21768],
  [20, 0.38463],
  [40, 0.56051],
  [50, 0.64846],
  [60, 0.73640],
  [70, 0.82412],
  [80, 0.91206],
  [90, 1.0],
];

const SPECIALIZED_STAT_LABEL_MAP: Record<string, StatKey> = {
  'hp': 'hp_',
  'hp%': 'hp_',
  'atk': 'atk_',
  'atk%': 'atk_',
  'def': 'def_',
  'def%': 'def_',
  'elemental mastery': 'eleMas',
  'energy recharge': 'enerRech_',
  'crit rate': 'critRate_',
  'crit dmg': 'critDMG_',
  'healing bonus': 'heal_',
  'physical dmg bonus': 'physical_dmg_',
  'pyro dmg bonus': 'pyro_dmg_',
  'hydro dmg bonus': 'hydro_dmg_',
  'dendro dmg bonus': 'dendro_dmg_',
  'electro dmg bonus': 'electro_dmg_',
  'anemo dmg bonus': 'anemo_dmg_',
  'cryo dmg bonus': 'cryo_dmg_',
  'geo dmg bonus': 'geo_dmg_',
};

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return max;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

function interpolateCheckpoints(
  level: number,
  table: readonly (readonly number[])[],
  colIdx: number,
): number {
  const lvl = Math.max(1, Math.min(90, level));
  if (lvl <= table[0][0]) return table[0][colIdx];
  for (let i = 1; i < table.length; i++) {
    const prev = table[i - 1];
    const curr = table[i];
    if (lvl <= curr[0]) {
      const span = curr[0] - prev[0];
      const t = span > 0 ? (lvl - prev[0]) / span : 0;
      return prev[colIdx] + t * (curr[colIdx] - prev[colIdx]);
    }
  }
  return table[table.length - 1][colIdx];
}

export function inferAscensionForLevel(level: number): {
  ascension: number;
  inferred: boolean;
} {
  const lvl = clampInt(level, 1, 90);
  if (lvl <= 20) return { ascension: 0, inferred: true };
  if (lvl <= 40) return { ascension: 1, inferred: true };
  if (lvl <= 50) return { ascension: 2, inferred: true };
  if (lvl <= 60) return { ascension: 3, inferred: true };
  if (lvl <= 70) return { ascension: 4, inferred: true };
  if (lvl <= 80) return { ascension: 5, inferred: true };
  return { ascension: 6, inferred: true };
}

export function clampAscensionForLevel(level: number, ascension?: number): {
  ascension: number;
  inferred: boolean;
} {
  if (ascension === undefined || !Number.isFinite(ascension)) {
    return inferAscensionForLevel(level);
  }
  const lvl = clampInt(level, 1, 90);
  const minAsc = inferAscensionForLevel(lvl).ascension;
  const maxAsc =
    lvl < 20 ? 0 : lvl < 40 ? 1 : lvl < 50 ? 2 : lvl < 60 ? 3 : lvl < 70 ? 4 : lvl < 80 ? 5 : 6;
  const clamped = Math.max(minAsc, Math.min(maxAsc, Math.floor(ascension)));
  return { ascension: clamped, inferred: false };
}

export function parseCharacterSpecializedStat(
  specializedStat?: string,
  specializedValue?: string,
): { key: StatKey | null; value90: number } {
  if (!specializedStat || !specializedValue) return { key: null, value90: 0 };
  const normLabel = specializedStat.trim().toLowerCase();
  const key = SPECIALIZED_STAT_LABEL_MAP[normLabel] ?? null;
  const numeric = Number.parseFloat(String(specializedValue).replace(/[^0-9.-]/g, ''));
  return {
    key,
    value90: Number.isFinite(numeric) ? numeric : 0,
  };
}

export function parseWeaponSubstat(
  subStatType?: StatKey | string,
  subStatValue?: string,
): { key: StatKey | null; value: number } {
  if (!subStatType || !subStatValue) return { key: null, value: 0 };
  const numeric = Number.parseFloat(String(subStatValue).replace(/[^0-9.-]/g, ''));
  return {
    key: subStatType as StatKey,
    value: Number.isFinite(numeric) ? numeric : 0,
  };
}

export function resolveCharacterStatsAtLevel(params: {
  rarity: 4 | 5;
  level: number;
  ascension?: number;
  base90: CharacterStats;
}): ResolvedLevelCharacterStats {
  const level = clampInt(params.level, 1, 90);
  const ascInfo = clampAscensionForLevel(level, params.ascension);
  const parsedSpec = parseCharacterSpecializedStat(
    params.base90.specializedStat,
    params.base90.specializedValue,
  );

  if (level === 90 && ascInfo.ascension === 6) {
    return {
      hp: params.base90.hp,
      attack: params.base90.attack,
      defense: params.base90.defense,
      specializedStatKey: parsedSpec.key,
      specializedValue: parsedSpec.value90,
      ascension: 6,
      ascensionInferred: ascInfo.inferred,
    };
  }

  const isFiveStar = params.rarity === 5;
  const ascShare = isFiveStar ? 0.31967 : 0.3;
  const levelFactor = interpolateCheckpoints(level, CHAR_LEVEL_CHECKPOINTS, isFiveStar ? 2 : 1);
  const ascFactor = CHAR_ASCENSION_WEIGHTS[ascInfo.ascension] ?? 1;
  const mult = (1 - ascShare) * levelFactor + ascShare * ascFactor;
  const specMult = CHAR_SPECIALIZED_ASC_FRACTION[ascInfo.ascension] ?? 1;

  return {
    hp: Number((params.base90.hp * mult).toFixed(2)),
    attack: Number((params.base90.attack * mult).toFixed(2)),
    defense: Number((params.base90.defense * mult).toFixed(2)),
    specializedStatKey: parsedSpec.key,
    specializedValue: Number((parsedSpec.value90 * specMult).toFixed(2)),
    ascension: ascInfo.ascension,
    ascensionInferred: ascInfo.inferred,
  };
}

export function resolveWeaponStatsAtLevel(params: {
  rarity: number;
  level: number;
  ascension?: number;
  baseAtk90: number;
  subStatType?: StatKey | string;
  subStatValue90?: string;
}): ResolvedLevelWeaponStats {
  const maxLvl = params.rarity <= 2 ? 70 : 90;
  const level = clampInt(params.level, 1, maxLvl);
  const ascInfo = clampAscensionForLevel(level, params.ascension);
  const parsedSub = parseWeaponSubstat(params.subStatType, params.subStatValue90);

  if (level >= maxLvl && ascInfo.ascension >= (params.rarity <= 2 ? 4 : 6)) {
    return {
      baseAtk: params.baseAtk90,
      subStatKey: parsedSub.key,
      subStatValue: parsedSub.value,
      ascension: ascInfo.ascension,
      ascensionInferred: ascInfo.inferred,
    };
  }

  const colIdx = params.rarity >= 5 ? 3 : params.rarity === 4 ? 2 : 1;
  const ascShare = params.rarity >= 5 ? 0.30703 : params.rarity === 4 ? 0.34246 : 0.2908;
  const levelFactor = interpolateCheckpoints(level, WEAPON_ATK_CHECKPOINTS, colIdx);
  const ascFactor = ascInfo.ascension / 6;
  const atkMult = (1 - ascShare) * levelFactor + ascShare * ascFactor;
  const subMult = interpolateCheckpoints(level, WEAPON_SUBSTAT_CHECKPOINTS, 1);

  return {
    baseAtk: Number((params.baseAtk90 * atkMult).toFixed(2)),
    subStatKey: parsedSub.key,
    subStatValue: Number((parsedSub.value * subMult).toFixed(2)),
    ascension: ascInfo.ascension,
    ascensionInferred: ascInfo.inferred,
  };
}

export function getElementalDmgStatKey(element: Element): StatKey {
  switch (element) {
    case 'Pyro':
      return 'pyro_dmg_';
    case 'Hydro':
      return 'hydro_dmg_';
    case 'Anemo':
      return 'anemo_dmg_';
    case 'Electro':
      return 'electro_dmg_';
    case 'Dendro':
      return 'dendro_dmg_';
    case 'Cryo':
      return 'cryo_dmg_';
    case 'Geo':
      return 'geo_dmg_';
  }
}
