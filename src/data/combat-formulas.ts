import type { Element } from '../types/genshin';
import { calculateEffectiveResMultiplier } from '../engines/combat-mechanics';

export { calculateEffectiveResMultiplier };

/**
 * Exact Genshin Impact Level Multipliers for Transformative & Quicken reactions (Lv.1..90).
 * Anchors verified against canonical game data; smooth exponential fit for unanchored levels.
 */
const ANCHOR_LEVEL_MULTIPLIERS: Record<number, number> = {
  1: 17.1656,
  20: 80.5847,
  40: 207.382,
  50: 323.597,
  60: 492.885,
  70: 765.640231,
  75: 914.229,
  80: 1077.443668,
  85: 1253.8357,
  90: 1446.853458,
};

function buildLevelMultiplierTable(): Record<number, number> {
  const table: Record<number, number> = {};
  const anchors = Object.keys(ANCHOR_LEVEL_MULTIPLIERS)
    .map(Number)
    .sort((a, b) => a - b);

  for (let lv = 1; lv <= 90; lv++) {
    if (ANCHOR_LEVEL_MULTIPLIERS[lv] !== undefined) {
      table[lv] = ANCHOR_LEVEL_MULTIPLIERS[lv];
      continue;
    }
    let low = anchors[0];
    let high = anchors[anchors.length - 1];
    for (let i = 0; i < anchors.length - 1; i++) {
      if (lv >= anchors[i] && lv <= anchors[i + 1]) {
        low = anchors[i];
        high = anchors[i + 1];
        break;
      }
    }
    const t = high === low ? 0 : (lv - low) / (high - low);
    // Log-linear (exponential) interpolation between verified anchors
    const lowVal = ANCHOR_LEVEL_MULTIPLIERS[low];
    const highVal = ANCHOR_LEVEL_MULTIPLIERS[high];
    table[lv] = lowVal * Math.pow(highVal / lowVal, t);
  }
  return table;
}

export const LEVEL_MULTIPLIERS: Record<number, number> = buildLevelMultiplierTable();

export function getLevelMultiplier(level: number): number {
  const clamped = Math.max(1, Math.min(90, Math.round(level)));
  return LEVEL_MULTIPLIERS[clamped] ?? LEVEL_MULTIPLIERS[90];
}

/**
 * Exact Genshin Impact Enemy DEF multiplier with DEF reduction & DEF ignore.
 */
export function calculateDefMultiplier(
  attackerLevel: number,
  enemyLevel: number,
  defReductionPct = 0,
  defIgnorePct = 0,
): number {
  const atkTerm = Math.max(1, attackerLevel) + 100;
  const clampedDefRed = Math.max(0, Math.min(0.9, defReductionPct / 100));
  const clampedDefIgnore = Math.max(0, Math.min(1, defIgnorePct / 100));
  const enemyTerm = Math.max(1, enemyLevel + 100) * (1 - clampedDefRed) * (1 - clampedDefIgnore);
  return atkTerm / (atkTerm + enemyTerm);
}

/**
 * Expected CRIT multiplier with CRIT Rate strictly clamped to [0, 1].
 */
export function calculateCritMultiplier(critRatePct: number, critDmgPct: number): number {
  const cr = Math.max(0, Math.min(1, critRatePct / 100));
  const cd = Math.max(0, critDmgPct / 100);
  return 1 + cr * cd;
}

/** Amplifying EM multiplier term: (2.78 * EM) / (EM + 1400) */
export function calculateEmBonusAmplifying(em: number): number {
  const e = Math.max(0, em);
  return (2.78 * e) / (e + 1400);
}

/** Additive (Quicken: Aggravate/Spread) EM multiplier term: (5 * EM) / (EM + 1200) */
export function calculateEmBonusAdditive(em: number): number {
  const e = Math.max(0, em);
  return (5 * e) / (e + 1200);
}

/** Transformative EM multiplier term: (16 * EM) / (EM + 2000) */
export function calculateEmBonusTransformative(em: number): number {
  const e = Math.max(0, em);
  return (16 * e) / (e + 2000);
}

export function calculateAmplifyingReactionMultiplier(
  reaction: 'vaporize' | 'melt',
  triggerElement: Element,
  em: number,
  reactionBonusPct = 0,
): number {
  let baseMult = 1.5;
  if (reaction === 'vaporize' && triggerElement === 'Hydro') baseMult = 2.0;
  else if (reaction === 'melt' && triggerElement === 'Pyro') baseMult = 2.0;

  return baseMult * (1 + calculateEmBonusAmplifying(em) + reactionBonusPct / 100);
}

export function calculateQuickenFlatBonus(
  reaction: 'aggravate' | 'spread',
  triggerLevel: number,
  em: number,
  reactionBonusPct = 0,
): number {
  const reactionMult = reaction === 'spread' ? 1.25 : 1.15;
  return (
    reactionMult *
    getLevelMultiplier(triggerLevel) *
    (1 + calculateEmBonusAdditive(em) + reactionBonusPct / 100)
  );
}

export type TransformativeReactionType =
  | 'overload'
  | 'shatter'
  | 'electrocharged'
  | 'superconduct'
  | 'swirl'
  | 'bloom'
  | 'hyperbloom'
  | 'burgeon';

const TRANSFORMATIVE_BASE_MULTIPLIERS: Record<TransformativeReactionType, number> = {
  overload: 2.75,
  shatter: 3.0,
  electrocharged: 2.0,
  superconduct: 1.5,
  swirl: 0.6,
  bloom: 2.0,
  hyperbloom: 3.0,
  burgeon: 3.0,
};

export function calculateTransformativeReactionDamage(params: {
  reaction: TransformativeReactionType;
  triggerLevel: number;
  em: number;
  reactionBonusPct?: number;
  enemyBaseResPct?: number;
  resShredPct?: number;
}): number {
  const baseMult = TRANSFORMATIVE_BASE_MULTIPLIERS[params.reaction];
  const levelMult = getLevelMultiplier(params.triggerLevel);
  const emBonus = calculateEmBonusTransformative(params.em);
  const rxnBonus = (params.reactionBonusPct ?? 0) / 100;
  const resMult = calculateEffectiveResMultiplier(
    params.enemyBaseResPct ?? 10,
    params.resShredPct ?? 0,
  );
  return baseMult * levelMult * (1 + emBonus + rxnBonus) * resMult;
}
