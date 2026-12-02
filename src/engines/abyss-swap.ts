import type {
  Character,
  Element,
  TeamRecommendation,
  AbyssDualTeamPlan,
  AbyssChamberCoverage,
  AbyssHalfExplanation,
  AbyssMissingCounterFallback,
  ChamberHalfMetrics,
  EncounterTargetProfile,
  EnemyMovementTrait,
  RecommendationReliability,
  ReliabilityDependencyDetail,
  VerificationState,
} from '../types/genshin';
import {
  calculateEffectiveResMultiplier,
  calculateShieldBreakTime,
  calculateTeamResShred,
  isNightsoulCharacter,
  type ShieldType,
} from './combat-mechanics';
import {
  ABYSS_CYCLES,
  type AbyssCycleConfig,
  type AbyssChamberHalfConfig,
} from '../data/abyss-schedules';
import { getSavedCustomAbyss } from '../services/storage';
import { parseIsoCalendarDate } from '../services/recommendation-reliability';

export const SHIELD_COUNTER_ELEMENTS: Record<ShieldType, Element[]> = {
  Anemo: ['Pyro', 'Hydro', 'Electro', 'Cryo'],
  Pyro: ['Hydro', 'Electro', 'Geo'],
  Hydro: ['Dendro', 'Cryo', 'Electro'],
  Cryo: ['Pyro', 'Electro', 'Geo'],
  Electro: ['Pyro', 'Cryo', 'Dendro'],
  Geo: ['Geo'],
  Dendro: ['Pyro', 'Electro'],
  Nightspirit: ['Pyro', 'Hydro', 'Cryo', 'Electro', 'Dendro', 'Geo', 'Anemo'],
  Phlogiston: ['Pyro', 'Hydro', 'Cryo', 'Electro', 'Dendro', 'Geo', 'Anemo'],
};

function inferTargetProfile(halfConfig: AbyssChamberHalfConfig): EncounterTargetProfile {
  if (halfConfig.mechanics.targetProfile) return halfConfig.mechanics.targetProfile;
  if (halfConfig.mechanics.favorsAoE) return 'AoE';
  const totalCount = halfConfig.enemies.reduce((acc, e) => acc + (e.count ?? 1), 0);
  if (totalCount > 1 || halfConfig.enemies.length > 1) return 'Mixed';
  return 'Single-Target';
}

function collectMovementTraits(halfConfig: AbyssChamberHalfConfig): EnemyMovementTrait[] {
  return Array.from(
    new Set([
      ...(halfConfig.mechanics.movementTraits ?? []),
      ...halfConfig.enemies.flatMap((e) => e.movementTraits ?? []),
    ]),
  );
}

function evaluateTargetProfileFit(
  team: TeamRecommendation,
  profile: EncounterTargetProfile,
): { fit: 'Optimal' | 'Good' | 'Suboptimal'; scoreDelta: number; note?: string } {
  const tags = new Set(team.members.flatMap((m) => m.tags.map((t) => t.toLowerCase())));
  const archLower = team.archetype.toLowerCase();
  const hasGrouper =
    team.members.some((m) => m.element === 'Anemo' && m.roles.includes('Buffer/Shred')) ||
    tags.has('crowd-control') ||
    tags.has('grouping') ||
    tags.has('vv');
  const hasAoECapability =
    hasGrouper ||
    tags.has('aoe') ||
    tags.has('bloom') ||
    tags.has('burgeon') ||
    tags.has('electro-charged') ||
    tags.has('lunar-charged') ||
    tags.has('lunar-bloom') ||
    tags.has('overload') ||
    archLower.includes('bloom') ||
    archLower.includes('taser') ||
    archLower.includes('electro-charged') ||
    archLower.includes('freeze') ||
    archLower.includes('national');
  const hasStrongSingleTarget =
    team.members.some((m) => m.roles.includes('On-Field DPS')) &&
    (tags.has('single-target') ||
      tags.has('vaporize') ||
      tags.has('melt') ||
      tags.has('hyperbloom') ||
      tags.has('quicken') ||
      tags.has('spread') ||
      tags.has('aggravate') ||
      team.synergyScore >= 85);

  if (profile === 'AoE') {
    if (hasAoECapability) {
      return { fit: 'Optimal', scoreDelta: 20, note: 'Strong AoE/grouping coverage for multi-target waves' };
    }
    if (team.synergyScore >= 85) {
      return { fit: 'Good', scoreDelta: 5 };
    }
    return { fit: 'Suboptimal', scoreDelta: -15, note: 'Limited AoE cleave against multi-target encounter' };
  }

  if (profile === 'Single-Target') {
    if (hasStrongSingleTarget) {
      return { fit: 'Optimal', scoreDelta: 15, note: 'Focused single-target DPS well suited to boss HP pool' };
    }
    return { fit: 'Good', scoreDelta: 0 };
  }

  // Mixed
  if (hasAoECapability && hasStrongSingleTarget) {
    return { fit: 'Optimal', scoreDelta: 15 };
  }
  return { fit: 'Good', scoreDelta: 5 };
}

function evaluateBuffAlignment(
  team: TeamRecommendation,
  halfConfig: AbyssChamberHalfConfig,
  cycle: AbyssCycleConfig,
): { score: number; note?: string } {
  let score = 0;
  const matchedSignals: string[] = [];
  const teamElements = new Set(team.members.map((m) => m.element));
  const teamTags = new Set(team.members.flatMap((m) => m.tags.map((t) => t.toLowerCase())));
  const archLower = team.archetype.toLowerCase();

  const checkCriteria = (
    criteria?: {
      favoredElements?: Element[];
      favoredTags?: string[];
      favoredArchetypes?: string[];
    },
    weight = 1,
  ) => {
    if (!criteria) return;
    if (criteria.favoredElements) {
      const hit = criteria.favoredElements.filter((el) => teamElements.has(el));
      if (hit.length > 0) {
        score += Math.min(20, hit.length * 8) * weight;
        matchedSignals.push(`${hit.join('/')} buff synergy`);
      }
    }
    if (criteria.favoredTags) {
      const hit = criteria.favoredTags.filter((t) => teamTags.has(t.toLowerCase()));
      if (hit.length > 0) {
        score += Math.min(24, hit.length * 12) * weight;
        matchedSignals.push(`${hit[0]} alignment`);
      }
    }
    if (criteria.favoredArchetypes) {
      const hit = criteria.favoredArchetypes.find((a) => archLower.includes(a.toLowerCase()));
      if (hit) {
        score += 18 * weight;
        matchedSignals.push(`${hit} archetype bonus`);
      }
    }
  };

  checkCriteria(cycle.leyLineBuff, 1);
  checkCriteria(halfConfig.mechanics.chamberBuff, 0.75);

  const clamped = Math.min(40, Math.round(score));
  return {
    score: clamped,
    note: matchedSignals.length > 0 ? Array.from(new Set(matchedSignals)).join(' · ') : undefined,
  };
}

export interface HalfEvalResult {
  satisfied: boolean;
  status: string;
  scoreDelta: number;
  metrics: ChamberHalfMetrics;
  strengths: string[];
  risks: string[];
  missingRequirement?: string;
}

/**
 * Evaluates mechanic coverage, resistances, shield efficiency, targeting, movement,
 * and buff synergy for a single half.
 */
export function evaluateHalf(
  team: TeamRecommendation,
  halfConfig: AbyssChamberHalfConfig,
  _chamberNum: number,
  _isFirstHalf: boolean,
  cycle: AbyssCycleConfig,
): HalfEvalResult {
  const primaryEnemy = halfConfig.enemies[0];
  const enemyName = primaryEnemy?.name || 'Enemies';
  const enemyShort = enemyName.replace(/:.*/, '');

  if (!team.members || team.members.length === 0) {
    return {
      satisfied: false,
      status: `Warning: Incomplete team for ${enemyName}`,
      scoreDelta: 0,
      metrics: {},
      strengths: [],
      risks: [`Incomplete team assigned to ${enemyName}.`],
    };
  }

  const { mechanics } = halfConfig;
  let satisfied = true;
  let scoreDelta = 0;
  const statusPhrases: string[] = [];
  const strengths: string[] = [];
  const risks: string[] = [];
  let missingRequirement: string | undefined;

  const immuneElements = new Set<Element>(mechanics.prohibitedElements ?? []);
  for (const enemy of halfConfig.enemies) {
    (['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'] as Element[]).forEach((el) => {
      if ((enemy.baseRes[el] ?? 10) >= 100) {
        immuneElements.add(el);
      }
    });
  }
  const prohibitedList = Array.from(immuneElements);

  if (prohibitedList.length > 0) {
    const hasImmuneOnly = team.members.every((m) => immuneElements.has(m.element));
    const carry = team.members.find((m) => m.roles.includes('On-Field DPS'));
    const isCarryProhibited = carry && immuneElements.has(carry.element);
    const hasNonProhibitedDps = team.members.some(
      (m) =>
        (m.roles.includes('On-Field DPS') || m.roles.includes('Off-Field DPS')) &&
        !immuneElements.has(m.element),
    );

    if (hasImmuneOnly) {
      satisfied = false;
      scoreDelta -= 80;
      missingRequirement = `Non-${prohibitedList.join('/')} DPS`;
      const msg = `Caution: Heavy ${prohibitedList.join('/')} reliance against immune ${enemyName}`;
      statusPhrases.push(msg);
      risks.push(msg);
    } else if (isCarryProhibited && !hasNonProhibitedDps) {
      satisfied = false;
      scoreDelta -= 100;
      missingRequirement = `Non-${prohibitedList.join('/')} Carry`;
      const msg = `Critical: Carry ${carry.name} is immune to ${enemyName}`;
      statusPhrases.push(msg);
      risks.push(msg);
    } else if (hasNonProhibitedDps) {
      scoreDelta += 30;
      const msg = `Counters ${enemyShort} with non-${prohibitedList.join('/')} burst`;
      statusPhrases.push(msg);
      strengths.push(msg);
    } else {
      satisfied = false;
      scoreDelta -= 50;
      missingRequirement = `Non-${prohibitedList.join('/')} DPS`;
      const msg = `Caution: Missing effective non-${prohibitedList.join('/')} damage dealers`;
      statusPhrases.push(msg);
      risks.push(msg);
    }
  }

  if (mechanics.requiresBow) {
    const bowUser = team.members.find((m) => m.weapon === 'Bow');
    if (bowUser) {
      scoreDelta += 100;
      const msg = `Bow user equipped (${bowUser.name}) to disable flying ${enemyShort} thrusters`;
      statusPhrases.push(msg);
      strengths.push(msg);
    } else {
      satisfied = false;
      scoreDelta -= 300;
      missingRequirement = missingRequirement ?? 'Bow User';
      const msg = `Critical: No Bow user to ground flying ${enemyShort}`;
      statusPhrases.push(msg);
      risks.push(msg);
    }
  }

  let metrics: ChamberHalfMetrics = {};
  if (mechanics.shieldType && mechanics.shieldUnits !== undefined) {
    const shieldResult = calculateShieldBreakTime(
      mechanics.shieldType,
      mechanics.shieldUnits,
      team.members,
    );

    metrics = {
      shieldBreakTime: shieldResult.seconds === Infinity ? 999 : shieldResult.seconds,
      shieldBreakRating: shieldResult.rating,
      shieldBreakBreakdown: shieldResult.breakdown,
    };

    const isPyroLector =
      enemyName.toLowerCase().includes('pyro lector') ||
      (enemyName.toLowerCase().includes('lector') && mechanics.shieldType === 'Pyro');
    const targetLabel = isPyroLector ? 'Pyro Lector' : enemyShort;

    if (shieldResult.rating === 'Fast') {
      scoreDelta += 60;
      const msg =
        mechanics.shieldType === 'Pyro'
          ? `Rapid Hydro shield-shredder active for ${targetLabel} (${shieldResult.seconds}s)`
          : `Fast ${mechanics.shieldType} shield-break (${shieldResult.seconds}s) for ${targetLabel}`;
      statusPhrases.push(msg);
      strengths.push(msg);
    } else if (shieldResult.rating === 'Medium') {
      scoreDelta += 30;
      const msg = `Medium ${mechanics.shieldType} shield-break (${shieldResult.seconds}s) for ${targetLabel}`;
      statusPhrases.push(msg);
      strengths.push(msg);
    } else {
      satisfied = false;
      scoreDelta -= 100;
      missingRequirement = missingRequirement ?? `${mechanics.shieldType} Shield-Breaker`;
      const msg =
        mechanics.shieldType === 'Pyro'
          ? `Warning: Missing Hydro shield-breaker for ${targetLabel}`
          : `Warning: Slow / Ineffective ${mechanics.shieldType} shield breaking (${shieldResult.seconds}s) for ${targetLabel}`;
      statusPhrases.push(msg);
      risks.push(msg);
    }
  }

  if (mechanics.rotatingShields && mechanics.rotatingShields.length >= 2) {
    const teamElements = new Set(team.members.map((m) => m.element));
    const coveredShields = mechanics.rotatingShields.filter((sType) => {
      const counters = SHIELD_COUNTER_ELEMENTS[sType] ?? [];
      return counters.some((el) => teamElements.has(el));
    });
    if (teamElements.size >= 3 && coveredShields.length >= 2) {
      scoreDelta += 40;
      const msg = `Multi-element coverage (${Array.from(teamElements).join(', ')}) counters rotating shields`;
      statusPhrases.push(msg);
      strengths.push(msg);
    } else {
      satisfied = false;
      scoreDelta -= 45;
      missingRequirement = missingRequirement ?? 'Multi-Element Shield Coverage (3+ elements)';
      const msg = `Caution: Limited elemental variety against rotating ${mechanics.rotatingShields.join('/')} shields`;
      statusPhrases.push(msg);
      risks.push(msg);
    }
  }

  if (mechanics.favorsNightsoul) {
    const hasNightsoul = team.members.some((m) => isNightsoulCharacter(m));
    if (hasNightsoul) {
      scoreDelta += 40;
      const msg = `Nightsoul blessing: 300% faster Nightspirit shield break for ${enemyShort}`;
      statusPhrases.push(msg);
      strengths.push(msg);
    } else {
      satisfied = false;
      missingRequirement = missingRequirement ?? 'Natlan Nightsoul Character';
      const msg = `Standard shield break (slower without Natlan units against ${enemyShort})`;
      statusPhrases.push(msg);
      risks.push(msg);
    }
  }

  if (mechanics.punishesShields) {
    const hasShielder = team.members.some((m) =>
      m.tags.some((t) => t.toLowerCase().includes('shield')),
    );
    const hasHealer = team.members.some(
      (m) => m.roles.includes('Sustain') && !m.tags.some((t) => t.toLowerCase() === 'shielder'),
    );
    if (hasShielder && !hasHealer) {
      scoreDelta -= 30;
      risks.push(`Caution: Shield-reliant sustain triggers ${enemyShort} anti-shield buffs.`);
    } else if (hasHealer) {
      scoreDelta += 20;
      strengths.push(`Pure healer sustain avoids ${enemyShort} anti-shield mechanics.`);
    }
  }

  const targetProfile = inferTargetProfile(halfConfig);
  const movementTraits = collectMovementTraits(halfConfig);
  const waveCount =
    halfConfig.mechanics.waveCount ??
    Math.max(1, ...halfConfig.enemies.map((e) => e.wave ?? 1));

  const targetEval = evaluateTargetProfileFit(team, targetProfile);
  scoreDelta += targetEval.scoreDelta;
  if (targetEval.note) {
    if (targetEval.fit === 'Optimal') strengths.push(targetEval.note);
    else if (targetEval.fit === 'Suboptimal') risks.push(targetEval.note);
  }

  if (mechanics.favorsAoE) {
    const hasSustain = team.members.some((m) => m.roles.includes('Sustain'));
    if (hasSustain || team.synergyScore >= 90) {
      scoreDelta += 20;
      const msg = `High AoE burst & survivability ready for ${enemyShort}`;
      statusPhrases.push(msg);
      strengths.push(msg);
    } else {
      satisfied = false;
      const msg = `Caution: Risk of burst damage deaths against ${enemyShort}`;
      statusPhrases.push(msg);
      risks.push(msg);
    }
  }

  if (movementTraits.includes('Airborne') && !mechanics.requiresBow) {
    const hasRanged = team.members.some((m) => m.weapon === 'Bow' || m.weapon === 'Catalyst');
    if (hasRanged) {
      scoreDelta += 15;
      strengths.push(`Ranged attacker maintains uptime against airborne ${enemyShort}`);
    } else {
      scoreDelta -= 15;
      risks.push(`Melee-locked lineup loses uptime during ${enemyShort} airborne phases.`);
    }
  }

  if (movementTraits.includes('Aggressive') && !mechanics.favorsAoE) {
    const hasSustain = team.members.some((m) => m.roles.includes('Sustain'));
    if (hasSustain) {
      scoreDelta += 10;
    } else {
      scoreDelta -= 15;
      risks.push(`No dedicated Sustain against aggressive ${enemyShort} attacks.`);
    }
  }

  const carry = team.members.find((m) => m.roles.includes('On-Field DPS'));
  const isCarryProhibited = carry && immuneElements.has(carry.element);
  const subDps = team.members.find(
    (m) => m.roles.includes('Off-Field DPS') && !immuneElements.has(m.element),
  );
  const effectiveDps =
    (!isCarryProhibited ? carry : undefined) ||
    subDps ||
    team.members.find((m) => !immuneElements.has(m.element)) ||
    team.members[0];
  const dominantElement = effectiveDps?.element || 'Pyro';
  const shred = calculateTeamResShred(team.members, dominantElement);

  const avgEnemyRes =
    halfConfig.enemies.reduce((acc, e) => acc + (e.baseRes[dominantElement] ?? 10), 0) /
    Math.max(1, halfConfig.enemies.length);
  const maxEnemyRes = Math.max(
    ...halfConfig.enemies.map((e) => e.baseRes[dominantElement] ?? 10),
  );
  const targetEnemyRes = Math.max(avgEnemyRes, maxEnemyRes >= 50 ? maxEnemyRes : avgEnemyRes);
  const dmgMultiplier = calculateEffectiveResMultiplier(targetEnemyRes, shred.totalShred);

  if (targetEnemyRes >= 40 && targetEnemyRes < 100) {
    if (dmgMultiplier >= 0.85) {
      scoreDelta += 25;
      strengths.push(
        `RES shred (${shred.totalShred}%) neutralizes ${enemyShort}'s ${Math.round(targetEnemyRes)}% ${dominantElement} RES`,
      );
    } else if (dmgMultiplier < 0.7) {
      scoreDelta -= 35;
      risks.push(
        `High ${dominantElement} RES (${Math.round(targetEnemyRes)}%) reduces ${effectiveDps?.name ?? dominantElement} output (${Math.round(dmgMultiplier * 100)}% mult)`,
      );
    }
  } else if (shred.totalShred >= 30) {
    scoreDelta += 10;
  }

  const buffEval = evaluateBuffAlignment(team, halfConfig, cycle);
  scoreDelta += Math.round(buffEval.score * 0.5);

  metrics = {
    ...metrics,
    effectiveResShred: shred.totalShred,
    resShredSources: shred.sources,
    effectiveDmgMultiplier: Math.round(dmgMultiplier * 100) / 100,
    targetProfile,
    targetProfileFit: targetEval.fit,
    movementTraits,
    waveCount,
    buffAlignmentScore: buffEval.score,
    buffAlignmentNote: buffEval.note,
  };

  const status =
    statusPhrases.length > 0 ? statusPhrases.join(' · ') : 'Chamber mechanics fully handled.';

  return {
    satisfied,
    status,
    scoreDelta,
    metrics,
    strengths,
    risks,
    missingRequirement,
  };
}

function buildHalfExplanation(
  half: 'First Half' | 'Second Half',
  team: TeamRecommendation,
  evals: HalfEvalResult[],
  cycle: AbyssCycleConfig,
): AbyssHalfExplanation {
  const strengths = Array.from(new Set(evals.flatMap((e) => e.strengths))).slice(0, 5);
  const risks = Array.from(new Set(evals.flatMap((e) => e.risks))).slice(0, 4);
  const satisfiedCount = evals.filter((e) => e.satisfied).length;

  const fits = evals.map((e) => e.metrics.targetProfileFit ?? 'Good');
  const targetProfileFit: 'Optimal' | 'Good' | 'Suboptimal' = fits.includes('Suboptimal')
    ? 'Suboptimal'
    : fits.filter((f) => f === 'Optimal').length >= 2
      ? 'Optimal'
      : 'Good';

  const buffNotes = Array.from(
    new Set(evals.map((e) => e.metrics.buffAlignmentNote).filter(Boolean) as string[]),
  );

  const movementNotes = Array.from(
    new Set(
      cycle.chambers.flatMap((ch) => {
        const cfg = half === 'First Half' ? ch.firstHalf : ch.secondHalf;
        const notes: string[] = [];
        if (cfg.mechanics.positioningTip) {
          notes.push(`C${ch.chamber}: ${cfg.mechanics.positioningTip}`);
        }
        return notes;
      }),
    ),
  );

  const summary =
    satisfiedCount === evals.length
      ? `${team.name} clears all ${evals.length}/3 ${half} mechanical checks with ${targetProfileFit.toLowerCase()} target-profile fit.`
      : `${team.name} satisfies ${satisfiedCount}/${evals.length} ${half} checks; address flagged counters before attempting 36★.`;

  return {
    half,
    summary,
    strengths,
    risks,
    buffSynergy: buffNotes.length > 0 ? buffNotes.join(' · ') : undefined,
    targetProfileFit,
    movementNotes,
  };
}

export function buildMissingCounterFallbacks(
  teamA: TeamRecommendation,
  teamB: TeamRecommendation,
  firstEvals: HalfEvalResult[],
  secondEvals: HalfEvalResult[],
  ownedChars: Character[],
  cycle: AbyssCycleConfig,
): AbyssMissingCounterFallback[] {
  const fallbacks: AbyssMissingCounterFallback[] = [];
  const usedIds = new Set([...teamA.members, ...teamB.members].map((m) => m.id));
  const benchChars = ownedChars.filter((c) => !usedIds.has(c.id));

  const inspectHalf = (
    half: 'First Half' | 'Second Half',
    evals: HalfEvalResult[],
  ) => {
    evals.forEach((ev, idx) => {
      if (ev.satisfied || !ev.missingRequirement) return;
      const ch = cycle.chambers[idx];
      if (!ch) return;
      const cfg = half === 'First Half' ? ch.firstHalf : ch.secondHalf;
      const req = ev.missingRequirement;

      let matches: Character[];
      let reasonLabel = '';
      let strategyTip: string;

      if (req === 'Bow User') {
        matches = benchChars.filter((c) => c.weapon === 'Bow');
        reasonLabel = 'Bow user to shoot airborne weakpoints';
        strategyTip = 'Slot any Bow user (even low-investment) purely to ground the boss during takeoff.';
      } else if (req === 'Natlan Nightsoul Character') {
        matches = benchChars.filter((c) => isNightsoulCharacter(c));
        reasonLabel = 'Nightsoul hits shred ward 300% faster';
        strategyTip = 'Without Natlan units, use rapid multi-hit elemental reactions (Burning, Electro-Charged, Hyperbloom) to force the bar.';
      } else if (req.includes('Shield-Breaker') && cfg.mechanics.shieldType) {
        const counterEls = SHIELD_COUNTER_ELEMENTS[cfg.mechanics.shieldType] ?? [];
        matches = benchChars.filter(
          (c) =>
            counterEls.includes(c.element) ||
            (cfg.mechanics.shieldType === 'Geo' && c.weapon === 'Claymore'),
        );
        reasonLabel = `Counters ${cfg.mechanics.shieldType} shield`;
        strategyTip = `Bring off-field ${counterEls.slice(0, 2).join('/')} application to break the ${cfg.mechanics.shieldType} ward without stalling rotation time.`;
      } else if (req.includes('Non-')) {
        const prohibited = new Set(cfg.mechanics.prohibitedElements ?? []);
        matches = benchChars.filter(
          (c) =>
            !prohibited.has(c.element) &&
            (c.roles.includes('On-Field DPS') || c.roles.includes('Off-Field DPS')),
        );
        reasonLabel = 'Deals full damage against immune enemies';
        strategyTip = 'Swap halves or pivot your carry element away from the immune aura.';
      } else {
        matches = benchChars.filter(
          (c) => c.roles.includes('Off-Field DPS') || c.roles.includes('Buffer/Shred'),
        );
        reasonLabel = 'Adds extra elemental variety for rotating shields';
        strategyTip = 'Include at least 3 distinct elements so rotating barriers never wall your team.';
      }

      fallbacks.push({
        half,
        chamber: ch.chamber,
        missingRequirement: req,
        ownedSubstitutes: matches.slice(0, 3).map((c) => ({
          characterId: c.id,
          characterName: c.name,
          element: c.element,
          reason: reasonLabel,
        })),
        strategyTip,
      });
    });
  };

  inspectHalf('First Half', firstEvals);
  inspectHalf('Second Half', secondEvals);
  return fallbacks;
}

/**
 * Evaluates Floor 12 chamber mechanic coverage for a First Half and Second Half team pair.
 */
export function evaluateChamberMechanicCoverage(
  teamA: TeamRecommendation,
  teamB: TeamRecommendation,
  cycle?: AbyssCycleConfig,
): {
  coverage: AbyssChamberCoverage[];
  totalScore: number;
  firstHalfExplanation: AbyssHalfExplanation;
  secondHalfExplanation: AbyssHalfExplanation;
  firstEvals: HalfEvalResult[];
  secondEvals: HalfEvalResult[];
} {
  const activeCycle = cycle || ABYSS_CYCLES[0];
  let score = teamA.synergyScore + teamB.synergyScore;
  const coverage: AbyssChamberCoverage[] = [];
  const firstEvals: HalfEvalResult[] = [];
  const secondEvals: HalfEvalResult[] = [];

  for (const chamberConfig of activeCycle.chambers) {
    const chamberNum = chamberConfig.chamber;

    const resFirst = evaluateHalf(
      teamA,
      chamberConfig.firstHalf,
      chamberNum,
      true,
      activeCycle,
    );
    const resSecond = evaluateHalf(
      teamB,
      chamberConfig.secondHalf,
      chamberNum,
      false,
      activeCycle,
    );

    firstEvals.push(resFirst);
    secondEvals.push(resSecond);
    score += resFirst.scoreDelta + resSecond.scoreDelta;

    coverage.push({
      chamber: chamberNum,
      firstHalfStatus: resFirst.status,
      secondHalfStatus: resSecond.status,
      firstHalfSatisfied: resFirst.satisfied,
      secondHalfSatisfied: resSecond.satisfied,
      firstHalfMetrics: resFirst.metrics,
      secondHalfMetrics: resSecond.metrics,
    });
  }

  return {
    coverage,
    totalScore: score,
    firstHalfExplanation: buildHalfExplanation('First Half', teamA, firstEvals, activeCycle),
    secondHalfExplanation: buildHalfExplanation('Second Half', teamB, secondEvals, activeCycle),
    firstEvals,
    secondEvals,
  };
}

const VALID_RELIABILITY_STATUSES = new Set(['reliable', 'qualified', 'historical', 'unsupported']);
const VALID_MODES = new Set([
  'current',
  'planning_preview',
  'archive_simulation',
  'sandbox_simulation',
]);
const VALID_VERIFICATIONS = new Set(['verified', 'provisional', 'stale', 'unregistered']);
const VALID_TEMPORALS = new Set(['upcoming', 'active', 'expired', 'not_applicable']);
const VALID_POLICIES = new Set(['schedule_window', 'version_bound', 'patch_cadence', 'sandbox']);
const VALID_RISK_TIERS = new Set(['high', 'low']);

function isValidDependencyDetail(dep: unknown): boolean {
  if (!dep || typeof dep !== 'object') return false;
  const d = dep as Record<string, unknown>;
  return (
    typeof d.datasetId === 'string' &&
    d.datasetId.length > 0 &&
    typeof d.required === 'boolean' &&
    typeof d.verification === 'string' &&
    VALID_VERIFICATIONS.has(d.verification) &&
    typeof d.policy === 'string' &&
    VALID_POLICIES.has(d.policy) &&
    typeof d.riskTier === 'string' &&
    VALID_RISK_TIERS.has(d.riskTier) &&
    (d.version === undefined || typeof d.version === 'string') &&
    (d.verifiedAt === undefined || typeof d.verifiedAt === 'string') &&
    (d.reason === undefined || typeof d.reason === 'string')
  );
}

function isValidReliabilityEnvelope(value: unknown): value is RecommendationReliability {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;

  if (
    typeof r.status !== 'string' ||
    !VALID_RELIABILITY_STATUSES.has(r.status) ||
    typeof r.mode !== 'string' ||
    !VALID_MODES.has(r.mode) ||
    typeof r.isActionable !== 'boolean' ||
    typeof r.verification !== 'string' ||
    !VALID_VERIFICATIONS.has(r.verification) ||
    typeof r.temporalState !== 'string' ||
    !VALID_TEMPORALS.has(r.temporalState) ||
    !Array.isArray(r.provenanceIds) ||
    !r.provenanceIds.every((id) => typeof id === 'string' && id.length > 0) ||
    !Array.isArray(r.warnings) ||
    !r.warnings.every((w) => typeof w === 'string')
  ) {
    return false;
  }

  if (r.evaluatedAt !== undefined) {
    if (typeof r.evaluatedAt !== 'string' || parseIsoCalendarDate(r.evaluatedAt) === null) {
      return false;
    }
  }

  if (!Array.isArray(r.dependencies)) {
    return false;
  }
  if (!r.dependencies.every(isValidDependencyDetail)) {
    return false;
  }
  const deps = r.dependencies as ReliabilityDependencyDetail[];
  const seenDepIds = new Set<string>();
  for (const dep of deps) {
    if (seenDepIds.has(dep.datasetId)) {
      return false;
    }
    seenDepIds.add(dep.datasetId);
  }

  const registeredDepIds = new Set(
    deps.filter((d) => d.verification !== 'unregistered').map((d) => d.datasetId),
  );
  const provIdSet = new Set(r.provenanceIds as string[]);

  if (registeredDepIds.size !== provIdSet.size) {
    return false;
  }
  for (const id of provIdSet) {
    if (!registeredDepIds.has(id)) {
      return false;
    }
  }

  const requiredDeps = deps.filter((d) => d.required);
  const expectedVerification: VerificationState =
    requiredDeps.length === 0 || requiredDeps.some((d) => d.verification === 'unregistered')
      ? 'unregistered'
      : requiredDeps.some((d) => d.verification === 'stale')
        ? 'stale'
        : requiredDeps.some((d) => d.verification === 'provisional')
          ? 'provisional'
          : 'verified';

  if (r.verification !== expectedVerification) {
    return false;
  }

  if (requiredDeps.some((d) => d.verification === 'unregistered')) {
    if (r.status !== 'unsupported' || r.isActionable) {
      return false;
    }
  }

  if (r.status === 'unsupported' && r.isActionable) return false;
  if (r.mode !== 'current' && (r.isActionable || r.status === 'reliable')) return false;
  if (
    (r.temporalState === 'upcoming' || r.temporalState === 'expired') &&
    (r.isActionable || r.status === 'reliable')
  ) {
    return false;
  }
  if (r.verification === 'unregistered' && (r.status !== 'unsupported' || r.isActionable)) {
    return false;
  }

  if (r.status === 'reliable') {
    if (r.verification !== 'verified' || !r.isActionable || r.provenanceIds.length === 0) {
      return false;
    }
    if (requiredDeps.length === 0) {
      return false;
    }
    if (!requiredDeps.every((d) => d.verification === 'verified' && provIdSet.has(d.datasetId))) {
      return false;
    }
  }

  if (r.status === 'historical' && (r.mode !== 'archive_simulation' || r.isActionable)) {
    return false;
  }

  return true;
}

function preserveSwapReliability(
  existing: RecommendationReliability | undefined,
): RecommendationReliability {
  if (isValidReliabilityEnvelope(existing)) {
    return existing;
  }
  return {
    status: 'unsupported',
    mode: 'current',
    isActionable: false,
    verification: 'unregistered',
    temporalState: 'not_applicable',
    provenanceIds: [],
    warnings: [
      'Original Abyss plan is missing valid or semantically consistent reliability metadata; swapAbyssDualHalves() refuses to reconstruct missing reliability as trusted.',
    ],
    dependencies: [],
  };
}

/**
 * 1-Click Swap Halves: Swaps First Half and Second Half teams and re-evaluates chamber coverage,
 * explanations, and fallback recommendations while preserving valid reliability metadata or
 * returning a conservative unsupported envelope if missing, malformed, or inconsistent.
 */
export function swapAbyssDualHalves(
  plan: AbyssDualTeamPlan,
  cycle?: AbyssCycleConfig,
): AbyssDualTeamPlan {
  const swapSingle = (p: AbyssDualTeamPlan): AbyssDualTeamPlan => {
    const swappedFirst = { ...p.secondHalfTeam };
    const swappedSecond = { ...p.firstHalfTeam };
    const activeCycle =
      cycle ||
      (p.cycleId === 'custom-sandbox'
        ? getSavedCustomAbyss()
        : p.cycleId
          ? ABYSS_CYCLES.find((c) => c.id === p.cycleId)
          : undefined) ||
      ABYSS_CYCLES[0];

    const evalRes = evaluateChamberMechanicCoverage(
      swappedFirst,
      swappedSecond,
      activeCycle,
    );

    return {
      ...p,
      firstHalfTeam: swappedFirst,
      secondHalfTeam: swappedSecond,
      chamberCoverage: evalRes.coverage,
      overallScore: Math.max(0, evalRes.totalScore),
      mechanicCoverageScore: Math.max(0, evalRes.totalScore),
      firstHalfExplanation: evalRes.firstHalfExplanation,
      secondHalfExplanation: evalRes.secondHalfExplanation,
      reliability: preserveSwapReliability(p.reliability),
    };
  };

  const swappedPrimary = swapSingle(plan);
  if (plan.allPairs && plan.allPairs.length > 0) {
    const swappedAll = plan.allPairs.map((p) => swapSingle(p));
    swappedPrimary.allPairs = swappedAll;
    swappedPrimary.primaryPair = swappedAll[0];
    swappedPrimary.comfortPair = swappedAll.find((p) => p.variantType === 'comfort');
    swappedPrimary.alternativePair = swappedAll.find((p) => p.variantType === 'alternative');
  }
  return swappedPrimary;
}
