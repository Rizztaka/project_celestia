import type {
  Character,
  TeamRecommendation,
  AbyssDualTeamPlan,
  AbyssChamberCoverage,
  AbyssHalfExplanation,
  OwnedCharacterProfile,
  OwnedWeapon,
  RecommendationExecutionContext,
  RecommendationReliability,
} from '../types/genshin';
import { CHARACTERS_CORE as CHARACTERS } from '../data/characters-core';
import { computeBestTeamsInternal } from './team-generator';
import { synthesizeTeamRotation } from './rotation-synthesizer';
import { NATLAN_NIGHTSOUL_IDS } from './combat-mechanics';
import {
  ABYSS_CYCLES,
  type AbyssCycleConfig,
} from '../data/abyss-schedules';
import { isSameCharacterOrTraveler } from './team-rules';
import {
  evaluateChamberMechanicCoverage,
  buildMissingCounterFallbacks,
  swapAbyssDualHalves,
  type HalfEvalResult,
} from './abyss-swap';
import {
  evaluateEngineBoundaryReliability,
  evaluateScheduledEngineReliability,
} from '../services/engine-reliability';
import { getSavedWeapons } from '../services/storage';

export { NATLAN_NIGHTSOUL_IDS, evaluateChamberMechanicCoverage, swapAbyssDualHalves };

function calculateResonance(members: Character[]): string[] {
  const counts: Record<string, number> = {};
  for (const m of members) {
    counts[m.element] = (counts[m.element] || 0) + 1;
  }
  const resonances: string[] = [];
  if ((counts['Pyro'] ?? 0) >= 2) resonances.push('Fervent Flames: +25% ATK');
  if ((counts['Hydro'] ?? 0) >= 2) resonances.push('Soothing Water: +25% Max HP');
  if ((counts['Dendro'] ?? 0) >= 2) resonances.push('Sprawling Greenery: +50 to +100 EM');
  if ((counts['Cryo'] ?? 0) >= 2) resonances.push('Shattering Ice: +15% CRIT Rate against Frozen/Cryo');
  if ((counts['Geo'] ?? 0) >= 2) resonances.push('Enduring Rock: +15% Shield Strength & +15% DMG dealt');
  if ((counts['Anemo'] ?? 0) >= 2) resonances.push('Impetuous Winds: -15% Stamina & +10% Movement Speed');
  if ((counts['Electro'] ?? 0) >= 2) resonances.push('High Voltage: Electro reactions generate Energy particles');
  return resonances;
}

/**
 * Builds a fallback team of 4 characters from available pool when standard archetypes do not match.
 */
function buildFallbackTeam(pool: Character[], teamId: string, teamName: string): TeamRecommendation {
  const chosen: Character[] = [];

  const carry = pool.find((c) => c.roles.includes('On-Field DPS')) || pool[0];
  if (carry) chosen.push(carry);

  const buffer = pool.find(
    (c) => !chosen.some((x) => isSameCharacterOrTraveler(x, c)) && c.roles.includes('Buffer/Shred'),
  );
  if (buffer) chosen.push(buffer);

  const subDps = pool.find(
    (c) => !chosen.some((x) => isSameCharacterOrTraveler(x, c)) && c.roles.includes('Off-Field DPS'),
  );
  if (subDps) chosen.push(subDps);

  const sustain = pool.find(
    (c) => !chosen.some((x) => isSameCharacterOrTraveler(x, c)) && c.roles.includes('Sustain'),
  );
  if (sustain) chosen.push(sustain);

  for (const c of pool) {
    if (chosen.length >= 4) break;
    if (!chosen.some((x) => isSameCharacterOrTraveler(x, c))) chosen.push(c);
  }

  const stepped = synthesizeTeamRotation(chosen);

  return {
    id: teamId,
    name: teamName,
    archetype: 'Custom Flex',
    members: chosen,
    synergyScore: 78,
    comfortScore: chosen.some((m) => m.roles.includes('Sustain')) ? 85 : 65,
    reasons: ['Balanced combat composition constructed from remaining roster.'],
    rotation: stepped.summaryString || 'Execute support skills followed by carry combo.',
    steppedRotation: stepped,
    resonance: calculateResonance(chosen),
  };
}

/**
 * Synthesizes encounter-adapted team variants when a player owns a required counter
 * (e.g., Bow user, shield-breaker, Nightsoul unit) that wasn't picked in top raw-synergy teams.
 */
function injectEncounterCounterCandidates(
  baseTeams: TeamRecommendation[],
  availablePool: Character[],
  cycle: AbyssCycleConfig,
): TeamRecommendation[] {
  const injected: TeamRecommendation[] = [];
  const needsBow = cycle.chambers.some(
    (c) => c.firstHalf.mechanics.requiresBow || c.secondHalf.mechanics.requiresBow,
  );
  const needsHydroShieldBreak = cycle.chambers.some(
    (c) =>
      c.firstHalf.mechanics.shieldType === 'Pyro' ||
      c.secondHalf.mechanics.shieldType === 'Pyro',
  );
  const needsGeoShieldBreak = cycle.chambers.some(
    (c) =>
      c.firstHalf.mechanics.shieldType === 'Geo' ||
      c.secondHalf.mechanics.shieldType === 'Geo',
  );

  const tryInject = (
    predicate: (c: Character) => boolean,
    tag: string,
    reason: string,
  ) => {
    if (baseTeams.some((t) => t.members.some(predicate))) return;
    const specialist =
      availablePool.find((c) => predicate(c) && (c.roles.includes('Off-Field DPS') || c.roles.includes('Buffer/Shred'))) ||
      availablePool.find(predicate);
    if (!specialist || baseTeams.length === 0) return;

    for (const base of baseTeams.slice(0, 3)) {
      if (base.members.length < 4) continue;
      if (base.members.some((m) => isSameCharacterOrTraveler(m, specialist))) continue;
      const replaceIdx =
        base.members.findIndex((m) => !m.roles.includes('On-Field DPS') && !m.roles.includes('Sustain')) !== -1
          ? base.members.findIndex((m) => !m.roles.includes('On-Field DPS') && !m.roles.includes('Sustain'))
          : base.members.length - 1;
      const newMembers = [...base.members];
      newMembers[replaceIdx] = specialist;
      const stepped = synthesizeTeamRotation(newMembers);
      injected.push({
        ...base,
        id: `${base.id}-${tag}-${specialist.id}`,
        name: `${base.name} (${specialist.name} Tech)`,
        members: newMembers,
        synergyScore: Math.max(60, base.synergyScore - 6),
        reasons: [...base.reasons, reason],
        rotation: stepped.summaryString || base.rotation,
        steppedRotation: stepped,
        resonance: calculateResonance(newMembers),
      });
    }
  };

  if (needsBow) {
    tryInject((c) => c.weapon === 'Bow', 'bow', 'Tech slot: Bow user added to ground airborne Abyss boss.');
  }
  if (needsHydroShieldBreak) {
    tryInject((c) => c.element === 'Hydro', 'hydro', 'Tech slot: Hydro applicator added for Pyro shield break.');
  }
  if (needsGeoShieldBreak) {
    tryInject((c) => c.element === 'Geo' || c.weapon === 'Claymore', 'geo', 'Tech slot: Geo/Claymore added for Geo armor break.');
  }

  return injected;
}

function evaluateAbyssReliability(
  activeCycle: AbyssCycleConfig,
  executionContext?: RecommendationExecutionContext,
): RecommendationReliability {
  const isCustomSandbox = Boolean(activeCycle.isCustom || activeCycle.id === 'custom-sandbox');
  const baseRequired = [
    'characters_v7_2_batch7',
    'team_archetypes_v7_2',
    'rotations_v7_2_catalog',
    'weapons_v7_2_signatures',
  ];
  const optionalDatasetIds = ['artifact_weights_v7_2'];

  if (isCustomSandbox) {
    return evaluateEngineBoundaryReliability({
      mode: 'sandbox_simulation',
      requiredDatasetIds: [...baseRequired, 'custom-sandbox'],
      optionalDatasetIds,
      executionContext,
    });
  }

  return evaluateScheduledEngineReliability({
    schedule: { type: 'abyss', entityId: activeCycle.id },
    entityVersion: activeCycle.version,
    requiredDatasetIds: [...baseRequired, activeCycle.id],
    optionalDatasetIds,
    executionContext,
  });
}

const ABYSS_PLAN_MARKER = true;
void ABYSS_PLAN_MARKER;

/**
 * Solves the unified Spiral Abyss Floor 12 pairing:
 * Finds two completely disjoint teams (TeamA ∩ TeamB = ∅) prioritizing 100% chamber mechanics clearance,
 * then returns Top-3 distinct pairings (Primary Best-in-Slot, Comfort/High Sustain, Accessible/Alternative)
 * along with half explanations and missing-counter fallbacks.
 */
export function solveAbyssDualTeams(
  ownedIds: string[],
  rosterProfiles?: Record<string, OwnedCharacterProfile>,
  cycle?: AbyssCycleConfig,
  executionContext?: RecommendationExecutionContext,
  ownedWeaponsOverride?: OwnedWeapon[],
): AbyssDualTeamPlan {
  const activeCycle = cycle || ABYSS_CYCLES[0];
  const reliability = evaluateAbyssReliability(activeCycle, executionContext);
  const ownedSet = new Set(ownedIds);
  const rawOwnedChars = CHARACTERS.filter((c) => ownedSet.has(c.id));

  // Deduplicate Traveler forms, picking the highest-invested variant
  const travelerChars = rawOwnedChars.filter((c) => isSameCharacterOrTraveler(c, 'TravelerAnemo'));
  let chosenTraveler: Character | undefined;
  if (travelerChars.length > 0) {
    chosenTraveler = travelerChars.sort((a, b) => {
      const pA = rosterProfiles?.[a.id];
      const pB = rosterProfiles?.[b.id];
      const scoreA = (pA?.level ?? a.level ?? 90) * 10 + (pA?.constellation ?? a.constellation ?? 0);
      const scoreB = (pB?.level ?? b.level ?? 90) * 10 + (pB?.constellation ?? b.constellation ?? 0);
      return scoreB - scoreA;
    })[0];
  }

  const ownedChars = rawOwnedChars.filter((c) => {
    if (isSameCharacterOrTraveler(c, 'TravelerAnemo')) {
      return c.id === chosenTraveler?.id;
    }
    return true;
  });
  const uniqueOwnedIds = ownedChars.map((c) => c.id);

  // Graceful partial draft when fewer than 8 distinct characters are owned
  if (ownedChars.length < 8) {
    const team1 = buildFallbackTeam(ownedChars, 'abyss-half-1', 'Abyss First Half');
    const remainingForTeam2 = ownedChars.filter(
      (c) => !team1.members.some((m) => isSameCharacterOrTraveler(m, c)),
    );
    const team2 = buildFallbackTeam(remainingForTeam2, 'abyss-half-2', 'Abyss Second Half');
    const evalRes = evaluateChamberMechanicCoverage(team1, team2, activeCycle);
    const partialPlan: AbyssDualTeamPlan = {
      firstHalfTeam: team1,
      secondHalfTeam: team2,
      chamberCoverage: evalRes.coverage,
      overallScore: Math.max(0, evalRes.totalScore),
      mechanicCoverageScore: Math.max(0, evalRes.totalScore),
      cycleId: activeCycle.id,
      variantType: 'primary',
      label: 'Primary Best-in-Slot',
      description: 'Partial draft composition due to limited character roster.',
      firstHalfExplanation: evalRes.firstHalfExplanation,
      secondHalfExplanation: evalRes.secondHalfExplanation,
      missingCounterFallbacks: buildMissingCounterFallbacks(
        team1,
        team2,
        evalRes.firstEvals,
        evalRes.secondEvals,
        ownedChars,
        activeCycle,
      ),
      warnings: [
        `Roster Shortfall: Floor 12 requires at least 8 distinct characters (4 for First Half, 4 for Second Half). Your roster only has ${ownedChars.length} distinct characters. Showing partial draft.`,
      ],
      reliability,
    };
    partialPlan.allPairs = [partialPlan];
    partialPlan.primaryPair = partialPlan;
    return partialPlan;
  }

  // 1. Generate candidate primary teams + encounter-adapted tech variants
  const ownedWeapons = ownedWeaponsOverride ?? getSavedWeapons();
  const rawCandidateTeams = computeBestTeamsInternal(
    uniqueOwnedIds,
    undefined,
    rosterProfiles,
    ownedWeapons,
  ).items;
  const candidateTeams = [
    ...rawCandidateTeams,
    ...injectEncounterCounterCandidates(rawCandidateTeams, ownedChars, activeCycle),
  ];

  interface ScoredPair {
    firstHalfTeam: TeamRecommendation;
    secondHalfTeam: TeamRecommendation;
    coverage: AbyssChamberCoverage[];
    totalScore: number;
    satisfiedCount: number;
    comfortScore: number;
    synergyScore: number;
    firstHalfExplanation: AbyssHalfExplanation;
    secondHalfExplanation: AbyssHalfExplanation;
    firstEvals: HalfEvalResult[];
    secondEvals: HalfEvalResult[];
  }

  const evaluatedPairs: ScoredPair[] = [];
  const evaluatedPairKeys = new Set<string>();

  const considerPair = (teamA: TeamRecommendation, teamB: TeamRecommendation) => {
    if (
      teamA.members.some((m) => !ownedSet.has(m.id)) ||
      teamB.members.some((m) => !ownedSet.has(m.id))
    ) {
      return;
    }

    const hasOverlap = teamB.members.some((mB) =>
      teamA.members.some((mA) => isSameCharacterOrTraveler(mA, mB)),
    );
    if (hasOverlap) {
      return;
    }

    if (!teamA.steppedRotation) {
      teamA.steppedRotation = synthesizeTeamRotation(teamA.members);
    }
    if (!teamB.steppedRotation) {
      teamB.steppedRotation = synthesizeTeamRotation(teamB.members);
    }

    const testOrientation = (t1: TeamRecommendation, t2: TeamRecommendation) => {
      const key = `${t1.members.map((m) => m.id).sort().join(',')}|${t2.members.map((m) => m.id).sort().join(',')}`;
      if (evaluatedPairKeys.has(key)) return;
      evaluatedPairKeys.add(key);

      const res = evaluateChamberMechanicCoverage(t1, t2, activeCycle);
      const satisfiedCount = res.coverage.reduce(
        (acc, c) => acc + (c.firstHalfSatisfied ? 1 : 0) + (c.secondHalfSatisfied ? 1 : 0),
        0,
      );

      evaluatedPairs.push({
        firstHalfTeam: t1,
        secondHalfTeam: t2,
        coverage: res.coverage,
        totalScore: res.totalScore,
        satisfiedCount,
        comfortScore: t1.comfortScore + t2.comfortScore,
        synergyScore: t1.synergyScore + t2.synergyScore,
        firstHalfExplanation: res.firstHalfExplanation,
        secondHalfExplanation: res.secondHalfExplanation,
        firstEvals: res.firstEvals,
        secondEvals: res.secondEvals,
      });
    };

    testOrientation(teamA, teamB);
    testOrientation(teamB, teamA);
  };

  // 2. Pair top candidates against disjoint secondary candidates (including encounter tech variants)
  const primaryPool = candidateTeams.slice(0, 12);
  for (const team1 of primaryPool) {
    const remainingChars = ownedChars.filter(
      (c) => !team1.members.some((m) => isSameCharacterOrTraveler(m, c)),
    );

    if (remainingChars.length >= 4) {
      const remainingIds = remainingChars.map((c) => c.id);
      const rawSecondary = computeBestTeamsInternal(
        remainingIds,
        undefined,
        rosterProfiles,
        ownedWeapons,
      ).items;
      const secondaryTeams = [
        ...rawSecondary,
        ...injectEncounterCounterCandidates(rawSecondary, remainingChars, activeCycle),
      ];

      if (secondaryTeams.length > 0) {
        for (const team2 of secondaryTeams.slice(0, 8)) {
          considerPair(team1, team2);
        }
      } else {
        const fallbackTeam2 = buildFallbackTeam(
          remainingChars,
          `team-sub-${team1.id}`,
          'Secondary Composition',
        );
        considerPair(team1, fallbackTeam2);
      }
    }
  }

  // 3. Fallback if no pair was discovered
  if (evaluatedPairs.length === 0) {
    const team1 = buildFallbackTeam(ownedChars, 'abyss-fallback-1', 'First Half Vanguard');
    const remainingForHalf2 = ownedChars.filter(
      (c) => !team1.members.some((h) => isSameCharacterOrTraveler(h, c)),
    );
    const team2 = buildFallbackTeam(remainingForHalf2, 'abyss-fallback-2', 'Second Half Rearguard');
    considerPair(team1, team2);

    if (evaluatedPairs.length === 0) {
      const res = evaluateChamberMechanicCoverage(team1, team2, activeCycle);
      evaluatedPairs.push({
        firstHalfTeam: team1,
        secondHalfTeam: team2,
        coverage: res.coverage,
        totalScore: res.totalScore,
        satisfiedCount: 0,
        comfortScore: team1.comfortScore + team2.comfortScore,
        synergyScore: team1.synergyScore + team2.synergyScore,
        firstHalfExplanation: res.firstHalfExplanation,
        secondHalfExplanation: res.secondHalfExplanation,
        firstEvals: res.firstEvals,
        secondEvals: res.secondEvals,
      });
    }
  }

  const rankScore = (pair: ScoredPair) => pair.satisfiedCount * 1000 + pair.totalScore;
  evaluatedPairs.sort((a, b) => rankScore(b) - rankScore(a));

  const toPlan = (
    sp: ScoredPair,
    variantType: 'primary' | 'comfort' | 'alternative',
    label: string,
    description: string,
  ): AbyssDualTeamPlan => {
    const warnings: string[] = [];
    if (sp.firstHalfTeam.members.length < 4 || sp.secondHalfTeam.members.length < 4) {
      warnings.push('Incomplete Composition: One or both halves have fewer than 4 characters.');
    }
    const fallbacks = buildMissingCounterFallbacks(
      sp.firstHalfTeam,
      sp.secondHalfTeam,
      sp.firstEvals,
      sp.secondEvals,
      ownedChars,
      activeCycle,
    );
    return {
      firstHalfTeam: sp.firstHalfTeam,
      secondHalfTeam: sp.secondHalfTeam,
      chamberCoverage: sp.coverage,
      overallScore: Math.max(0, sp.totalScore),
      mechanicCoverageScore: Math.max(0, sp.totalScore),
      cycleId: activeCycle.id,
      variantType,
      label,
      description,
      firstHalfExplanation: sp.firstHalfExplanation,
      secondHalfExplanation: sp.secondHalfExplanation,
      ...(fallbacks.length > 0 ? { missingCounterFallbacks: fallbacks } : {}),
      ...(warnings.length > 0 ? { warnings } : {}),
      reliability,
    };
  };

  const bestScored = evaluatedPairs[0];
  const primaryPair = toPlan(
    bestScored,
    'primary',
    'Primary Best-in-Slot',
    'Optimal pairing maximizing elemental shield shredding, boss counter mechanics, and combat synergy.',
  );

  const areDifferentPairs = (p1: ScoredPair, p2: ScoredPair) => {
    const s1A = new Set(p1.firstHalfTeam.members.map((m) => m.id));
    const s1B = new Set(p1.secondHalfTeam.members.map((m) => m.id));
    const isSameOrient =
      s1A.size === p2.firstHalfTeam.members.length &&
      s1B.size === p2.secondHalfTeam.members.length &&
      p2.firstHalfTeam.members.every((m) => s1A.has(m.id)) &&
      p2.secondHalfTeam.members.every((m) => s1B.has(m.id));
    const isSwappedOrient =
      s1B.size === p2.firstHalfTeam.members.length &&
      s1A.size === p2.secondHalfTeam.members.length &&
      p2.firstHalfTeam.members.every((m) => s1B.has(m.id)) &&
      p2.secondHalfTeam.members.every((m) => s1A.has(m.id));
    return !isSameOrient && !isSwappedOrient;
  };

  let comfortScored = evaluatedPairs.slice(1).find((p) => {
    if (!areDifferentPairs(p, bestScored)) return false;
    const hasSustainA = p.firstHalfTeam.members.some((m) => m.roles.includes('Sustain'));
    const hasSustainB = p.secondHalfTeam.members.some((m) => m.roles.includes('Sustain'));
    return (hasSustainA && hasSustainB) || p.comfortScore >= 160;
  });
  if (!comfortScored) {
    comfortScored = evaluatedPairs
      .slice(1)
      .filter((p) => areDifferentPairs(p, bestScored))
      .sort((a, b) => b.comfortScore - a.comfortScore)[0];
  }

  const comfortPair = comfortScored
    ? toPlan(
        comfortScored,
        'comfort',
        'Comfort / High Sustain',
        'High-safety composition featuring dedicated shielders and healers for maximum error tolerance.',
      )
    : undefined;

  const getCarryIds = (p: ScoredPair) => {
    const cA = p.firstHalfTeam.members.find((m) => m.roles.includes('On-Field DPS'))?.id;
    const cB = p.secondHalfTeam.members.find((m) => m.roles.includes('On-Field DPS'))?.id;
    return new Set([cA, cB].filter(Boolean));
  };
  const primaryCarries = getCarryIds(bestScored);

  let alternativeScored = evaluatedPairs.slice(1).find((p) => {
    if (!areDifferentPairs(p, bestScored)) return false;
    if (comfortScored && !areDifferentPairs(p, comfortScored)) return false;
    const pCarries = getCarryIds(p);
    return Array.from(pCarries).some((cId) => !primaryCarries.has(cId));
  });

  if (!alternativeScored) {
    alternativeScored = evaluatedPairs.slice(1).find((p) => {
      if (!areDifferentPairs(p, bestScored)) return false;
      if (comfortScored && !areDifferentPairs(p, comfortScored)) return false;
      return true;
    });
  }

  const alternativePair = alternativeScored
    ? toPlan(
        alternativeScored,
        'alternative',
        'Accessible / Alternative Core',
        'Versatile alternative lineup leveraging adaptable core characters and accessible substitutions.',
      )
    : undefined;

  const allPairs: AbyssDualTeamPlan[] = [primaryPair];
  if (comfortPair) allPairs.push(comfortPair);
  if (alternativePair) allPairs.push(alternativePair);

  primaryPair.allPairs = allPairs;
  primaryPair.primaryPair = primaryPair;
  primaryPair.comfortPair = comfortPair;
  primaryPair.alternativePair = alternativePair;

  return primaryPair;
}
