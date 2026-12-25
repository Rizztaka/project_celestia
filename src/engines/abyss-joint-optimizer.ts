import type {
  ArtifactPiece,
  ArtifactSlot,
  EquippedWeapon,
  OwnedCharacterProfile,
  OwnedWeapon,
  RecommendationExecutionContext,
  RecommendationReliability,
  WeaponType,
} from '../types/genshin';
import type {
  CandidateSolutionSummary,
  CharacterArtifactAllocation,
  CombatScenarioConfig,
  IndexedArtifactInventory,
  IndexedArtifactPiece,
  OptimizationConfig,
  ResolvedCharacterBuild,
  TeamBuildSnapshot,
  TeamCombatEvaluation,
  TeamOptimizationResponse,
} from '../types/team-optimizer';
import {
  DEFAULT_COMBAT_SCENARIO,
  DEFAULT_OPTIMIZATION_CONFIG,
} from '../types/team-optimizer';
import { getEffectsBySource } from '../data/mechanical-effects';
import { getWeaponCoreByKey } from '../data/weapons-core';
import { evaluateEngineBoundaryReliability } from '../services/engine-reliability';
import {
  generateTeamCandidatePools,
  type CandidateBuildOption,
} from './artifact-candidate-generator';
import {
  findDuplicateAllocationInstanceIds,
  indexArtifactInventory,
  normalizeCharacterLocation,
} from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { optimizeTeamArtifacts } from './joint-artifact-optimizer';
import { scoreTeamEvaluation } from './optimization-objectives';
import { compileTeamCombatModel } from './team-combat-evaluator';
import { evaluateTeamResinRoi } from './team-resin-roi';
import { validateAbyssDualRoster } from './abyss-dual-validation';
export { validateAbyssDualRoster };

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

export type AbyssDualPriority =
  | 'balanced'
  | 'half1_first'
  | 'half2_first'
  | 'max_combined_dps';

export interface AbyssDualOptimizerRequest {
  half1Ids: [string, string, string, string];
  half2Ids: [string, string, string, string];
  rawArtifacts: readonly unknown[];
  profiles?: Record<string, OwnedCharacterProfile>;
  ownedWeapons?: OwnedWeapon[];
  half1Scenario?: Partial<CombatScenarioConfig>;
  half2Scenario?: Partial<CombatScenarioConfig>;
  config?: Partial<OptimizationConfig>;
  priority?: AbyssDualPriority;
  lockTeammates?: boolean;
  allowStealFromNonAbyss?: boolean;
  executionContext?: RecommendationExecutionContext;
}

export interface ContestedPieceReport {
  instanceId: string;
  setKey: string;
  slotKey: ArtifactSlot;
  mainStatKey: string;
  half1ClaimantId: string;
  half1ClaimantName: string;
  half2ClaimantId: string;
  half2ClaimantName: string;
  assignedToHalf: 'half1' | 'half2' | 'neither';
  assignedToCharacterId: string | null;
  assignedToCharacterName: string | null;
}

export interface CrossHalfWeaponConflict {
  weaponId: string;
  weaponKey: string;
  weaponName: string;
  weaponType: WeaponType;
  level: number;
  refinement: number;
  half1CharacterId: string;
  half1CharacterName: string;
  half2CharacterId: string;
  half2CharacterName: string;
  isUnequippedConflict: boolean;
  suggestedAlternative: {
    weaponId: string;
    weaponKey: string;
    weaponName: string;
    rarity: number;
    level: number;
    refinement: number;
    subStatType: string | null;
    passiveModeled: boolean;
    passiveStatusLabel: 'Modeled' | 'Base Stats Only';
    recommendForHalf: 'half1' | 'half2';
    recommendForCharacterId: string;
    recommendForCharacterName: string;
    advisoryNote: string;
  } | null;
}

export interface AbyssJointCandidatePlan {
  id: 'order_a_h1_first' | 'order_b_h2_first' | 'order_c_carry_first';
  label: string;
  half1Response: TeamOptimizationResponse;
  half2Response: TeamOptimizationResponse;
  half1PracticalDps: number;
  half2PracticalDps: number;
  combinedPracticalDps: number;
  combinedTheoreticalDps: number;
  half1ErSufficient: boolean;
  half2ErSufficient: boolean;
  bothHalvesErSufficient: boolean;
  jointScore: number;
  feasible: boolean;
  totalSwaps: number;
  half1DeltaVsIdealDps: number;
  half1DeltaVsIdealPct: number;
  half2DeltaVsIdealDps: number;
  half2DeltaVsIdealPct: number;
  combinedContestedCostDps: number;
  combinedContestedCostPct: number;
  contestedPieces: ContestedPieceReport[];
}

export interface AbyssJointOptimizationProgress {
  phase:
    | 'validating'
    | 'baselines'
    | 'order_a_h1_first'
    | 'order_b_h2_first'
    | 'order_c_carry_first'
    | 'finalizing';
  step: number;
  totalSteps: number;
  message: string;
}

export interface AbyssJointOptimizationResponse {
  hasBlockingErrors: boolean;
  blockingErrors: string[];
  priority: AbyssDualPriority;
  half1Ids: string[];
  half2Ids: string[];
  independentIdeal: {
    half1PracticalDps: number;
    half2PracticalDps: number;
    combinedPracticalDps: number;
    half1TheoreticalDps: number;
    half2TheoreticalDps: number;
    combinedTheoreticalDps: number;
    half1ErSufficient: boolean;
    half2ErSufficient: boolean;
  };
  recommended: AbyssJointCandidatePlan | null;
  allPlans: AbyssJointCandidatePlan[];
  combinedAllocations: Record<string, CharacterArtifactAllocation>;
  duplicateInstanceIds: string[];
  weaponConflicts: CrossHalfWeaponConflict[];
  proposalStatus: 'simulated_proposal';
  proposalNotice: string;
  elapsedMs: number;
  reliability: RecommendationReliability;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('Abyss dual-team optimization aborted by caller.');
    err.name = 'AbortError';
    throw err;
  }
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function mergeScenario(override?: Partial<CombatScenarioConfig>): CombatScenarioConfig {
  return {
    ...DEFAULT_COMBAT_SCENARIO,
    enemyLevel: override?.enemyLevel ?? 100,
    enemyCount: override?.enemyCount ?? DEFAULT_COMBAT_SCENARIO.enemyCount,
    rotationDurationOverrideSec: override?.rotationDurationOverrideSec,
    enemyParticlesPerSec:
      override?.enemyParticlesPerSec ?? DEFAULT_COMBAT_SCENARIO.enemyParticlesPerSec,
    baseResistances: {
      ...DEFAULT_COMBAT_SCENARIO.baseResistances,
      ...override?.baseResistances,
    },
    reactionAssumptions: {
      ...DEFAULT_COMBAT_SCENARIO.reactionAssumptions,
      ...override?.reactionAssumptions,
    },
  };
}

function toStableRawArtifacts(pieces: readonly IndexedArtifactPiece[]): ArtifactPiece[] {
  return pieces.map((p) => ({
    id: p.instanceId,
    slotKey: p.slotKey,
    setKey: p.setKey,
    rarity: p.rarity,
    level: p.level,
    mainStatKey: p.mainStatKey,
    substats: p.substats,
    location: p.location,
  }));
}

function collectUsedInstanceIds(
  allocations: Record<string, CharacterArtifactAllocation>,
): Set<string> {
  const used = new Set<string>();
  for (const alloc of Object.values(allocations)) {
    for (const slot of ALL_SLOTS) {
      const piece = alloc.slots[slot];
      if (piece) used.add(piece.instanceId);
    }
  }
  return used;
}

function mapInstanceOwners(
  allocations: Record<string, CharacterArtifactAllocation>,
): Map<string, { charId: string; charName: string; piece: IndexedArtifactPiece }> {
  const map = new Map<string, { charId: string; charName: string; piece: IndexedArtifactPiece }>();
  for (const alloc of Object.values(allocations)) {
    for (const slot of ALL_SLOTS) {
      const piece = alloc.slots[slot];
      if (piece) {
        map.set(piece.instanceId, {
          charId: alloc.characterId,
          charName: alloc.characterName,
          piece,
        });
      }
    }
  }
  return map;
}

function evaluateAbyssReliability(
  executionContext?: RecommendationExecutionContext,
): RecommendationReliability {
  return evaluateEngineBoundaryReliability({
    mode: 'current',
    requiredDatasetIds: [
      'characters_v7_2_batch7',
      'weapons_v7_2_signatures',
      'artifact_weights_v7_2',
      'talent_scaling_v7_2_curves',
    ],
    unattestedLocalDependencies: [
      { name: 'M13 Mechanical Effects Registry', sourceFile: 'src/data/mechanical-effects.ts' },
      { name: 'M13 Team Combat Evaluator', sourceFile: 'src/engines/team-combat-evaluator.ts' },
      { name: 'Phase 4B Abyss Dual Joint Optimizer', sourceFile: 'src/engines/abyss-joint-optimizer.ts' },
    ],
    executionContext,
  });
}

function buildContestedReport(
  h1IdealOwners: Map<string, { charId: string; charName: string; piece: IndexedArtifactPiece }>,
  h2IdealOwners: Map<string, { charId: string; charName: string; piece: IndexedArtifactPiece }>,
  h1ActualAlloc: Record<string, CharacterArtifactAllocation>,
  h2ActualAlloc: Record<string, CharacterArtifactAllocation>,
): ContestedPieceReport[] {
  const h1Actual = mapInstanceOwners(h1ActualAlloc);
  const h2Actual = mapInstanceOwners(h2ActualAlloc);
  const reports: ContestedPieceReport[] = [];

  for (const [instanceId, c1] of h1IdealOwners.entries()) {
    const c2 = h2IdealOwners.get(instanceId);
    if (!c2) continue;

    const won1 = h1Actual.get(instanceId);
    const won2 = h2Actual.get(instanceId);
    reports.push({
      instanceId,
      setKey: c1.piece.normalizedSetKey || c1.piece.setKey || 'Unknown',
      slotKey: c1.piece.slotKey,
      mainStatKey: c1.piece.mainStatKey,
      half1ClaimantId: c1.charId,
      half1ClaimantName: c1.charName,
      half2ClaimantId: c2.charId,
      half2ClaimantName: c2.charName,
      assignedToHalf: won1 ? 'half1' : won2 ? 'half2' : 'neither',
      assignedToCharacterId: won1?.charId ?? won2?.charId ?? null,
      assignedToCharacterName: won1?.charName ?? won2?.charName ?? null,
    });
  }

  return reports.sort((a, b) => a.instanceId.localeCompare(b.instanceId));
}

function scoreJointPlan(
  priority: AbyssDualPriority,
  half1Dps: number,
  half2Dps: number,
  ideal1: number,
  ideal2: number,
): number {
  const safeI1 = Math.max(1, ideal1);
  const safeI2 = Math.max(1, ideal2);
  const r1 = half1Dps / safeI1;
  const r2 = half2Dps / safeI2;
  const combinedRatio = (half1Dps + half2Dps) / (safeI1 + safeI2);
  const minRatio = Math.min(r1, r2);

  let raw: number;
  switch (priority) {
    case 'half1_first':
      raw = 0.78 * r1 + 0.14 * r2 + 0.08 * (half1Dps / (safeI1 + safeI2));
      break;
    case 'half2_first':
      raw = 0.78 * r2 + 0.14 * r1 + 0.08 * (half2Dps / (safeI1 + safeI2));
      break;
    case 'max_combined_dps':
      raw = combinedRatio;
      break;
    case 'balanced':
    default:
      raw = 0.45 * ((r1 + r2) / 2) + 0.35 * minRatio + 0.2 * combinedRatio;
      break;
  }

  // Keep human-readable retention score; ER feasibility is enforced strictly as the primary sort tier
  return Math.round(raw * 10000) / 100;
}

function isWeaponPassiveModeled(weaponKey: string): boolean {
  return (
    getEffectsBySource('weapon', weaponKey).length > 0 ||
    weaponKey.toLowerCase().includes('favonius')
  );
}

/**
 * Detects cross-half weapon conflicts (`OwnedWeapon.id` reuse or insufficient owned
 * copies of a weapon key across the 8 Abyss slots, including unequipped bag conflicts)
 * and suggests the top free same-type weapon from inventory (strictly read-only).
 */
export function detectCrossHalfWeaponConflicts(params: {
  half1Members: ResolvedCharacterBuild[];
  half2Members: ResolvedCharacterBuild[];
  half1Eval: TeamCombatEvaluation;
  half2Eval: TeamCombatEvaluation;
  ownedWeapons?: OwnedWeapon[];
  profiles?: Record<string, OwnedCharacterProfile>;
}): CrossHalfWeaponConflict[] {
  const { half1Members, half2Members, half1Eval, half2Eval, ownedWeapons = [], profiles = {} } = params;

  interface BoundSlot {
    half: 'half1' | 'half2';
    member: ResolvedCharacterBuild;
    weapon: EquippedWeapon;
    weaponKey: string;
    weaponType: WeaponType;
    boundOwnedId: string | null;
    isUnequippedConflict: boolean;
    damageSharePct: number;
  }

  const ownedById = new Map(ownedWeapons.map((w) => [w.id, w]));
  const claimedOwnedIds = new Set<string>();
  const boundSlots: BoundSlot[] = [];

  const bindMembers = (
    half: 'half1' | 'half2',
    members: ResolvedCharacterBuild[],
    ev: TeamCombatEvaluation,
  ) => {
    for (const member of members) {
      const explicitBagMatch = ownedWeapons.find(
        (ow) => normalizeCharacterLocation(ow.location) === member.characterId,
      );
      const effectiveWeapon = member.weapon ?? profiles[member.characterId]?.weapon ?? null;
      if (!effectiveWeapon) continue;
      const db = getWeaponCoreByKey(effectiveWeapon.key) || getWeaponCoreByKey(effectiveWeapon.name);
      const canonicalKey = db?.key ?? effectiveWeapon.key;

      let boundOwnedId: string | null = null;
      let isUnequippedConflict = false;

      if (explicitBagMatch) {
        boundOwnedId = explicitBagMatch.id;
        claimedOwnedIds.add(explicitBagMatch.id);
      } else {
        // Match profile-declared weapon against owned copies (first unequipped, then any same-key copy)
        const matchingCopies = ownedWeapons.filter((ow) => {
          const owDb = getWeaponCoreByKey(ow.key) || getWeaponCoreByKey(ow.name);
          return (owDb?.key ?? ow.key) === canonicalKey;
        });
        const freeCopy = matchingCopies.find(
          (ow) => !normalizeCharacterLocation(ow.location) && !claimedOwnedIds.has(ow.id),
        );
        if (freeCopy) {
          boundOwnedId = freeCopy.id;
          claimedOwnedIds.add(freeCopy.id);
          isUnequippedConflict = true;
        } else if (matchingCopies.length > 0) {
          boundOwnedId = matchingCopies[0].id;
          isUnequippedConflict = !normalizeCharacterLocation(matchingCopies[0].location);
        }
      }

      boundSlots.push({
        half,
        member,
        weapon: effectiveWeapon,
        weaponKey: canonicalKey,
        weaponType: member.weaponType,
        boundOwnedId,
        isUnequippedConflict,
        damageSharePct: ev.byCharacter[member.characterId]?.damageSharePct ?? 25,
      });
    }
  };

  bindMembers('half1', half1Members, half1Eval);
  bindMembers('half2', half2Members, half2Eval);

  const conflicts: CrossHalfWeaponConflict[] = [];
  const usedAlternativeIds = new Set<string>();
  const reportedPairs = new Set<string>();

  const pickFreeAlternative = (
    weaponType: WeaponType,
    excludeOwnedIds: Set<string>,
  ): OwnedWeapon | null => {
    const candidates = ownedWeapons.filter((ow) => {
      if (claimedOwnedIds.has(ow.id) || excludeOwnedIds.has(ow.id) || usedAlternativeIds.has(ow.id)) {
        return false;
      }
      if (normalizeCharacterLocation(ow.location)) return false;
      const db = getWeaponCoreByKey(ow.key) || getWeaponCoreByKey(ow.name);
      return db?.weaponType === weaponType;
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const dbA = getWeaponCoreByKey(a.key) || getWeaponCoreByKey(a.name);
      const dbB = getWeaponCoreByKey(b.key) || getWeaponCoreByKey(b.name);
      const modA = isWeaponPassiveModeled(dbA?.key ?? a.key) ? 1 : 0;
      const modB = isWeaponPassiveModeled(dbB?.key ?? b.key) ? 1 : 0;
      if (modA !== modB) return modB - modA;
      const rarA = dbA?.rarity ?? a.rarity ?? 4;
      const rarB = dbB?.rarity ?? b.rarity ?? 4;
      if (rarB !== rarA) return rarB - rarA;
      if ((b.level ?? 1) !== (a.level ?? 1)) return (b.level ?? 1) - (a.level ?? 1);
      if ((b.refinement ?? 1) !== (a.refinement ?? 1)) return (b.refinement ?? 1) - (a.refinement ?? 1);
      return (dbB?.baseAtk ?? 0) - (dbA?.baseAtk ?? 0) || a.id.localeCompare(b.id);
    });
    return candidates[0];
  };

  for (const s1 of boundSlots.filter((s) => s.half === 'half1')) {
    for (const s2 of boundSlots.filter((s) => s.half === 'half2')) {
      const sharedOwnedId = s1.boundOwnedId !== null && s1.boundOwnedId === s2.boundOwnedId;
      const ownedCopiesOfKey = ownedWeapons.filter((ow) => {
        const db = getWeaponCoreByKey(ow.key) || getWeaponCoreByKey(ow.name);
        return (db?.key ?? ow.key) === s1.weaponKey;
      }).length;
      const totalDeployedOfKey = boundSlots.filter((s) => s.weaponKey === s1.weaponKey).length;
      const shortOnCopies =
        s1.weaponKey === s2.weaponKey && ownedCopiesOfKey > 0 && ownedCopiesOfKey < totalDeployedOfKey;

      if (!sharedOwnedId && !shortOnCopies) continue;
      const pairKey = `${s1.member.characterId}::${s2.member.characterId}::${s1.weaponKey}`;
      if (reportedPairs.has(pairKey)) continue;
      reportedPairs.add(pairKey);

      const conflictOwnedId = s1.boundOwnedId ?? s2.boundOwnedId ?? `unowned_${s1.weaponKey}`;
      const conflictOwned = ownedById.get(conflictOwnedId);
      const exclude = new Set<string>([conflictOwnedId]);
      const freeAlt = pickFreeAlternative(s1.weaponType, exclude);

      // Advisory: recommend swapping the lower-damage-share character (ties -> half2)
      const recommendHalf: 'half1' | 'half2' =
        s1.damageSharePct < s2.damageSharePct ? 'half1' : 'half2';
      const recChar = recommendHalf === 'half1' ? s1.member : s2.member;

      let suggestedAlternative: CrossHalfWeaponConflict['suggestedAlternative'] = null;
      if (freeAlt) {
        usedAlternativeIds.add(freeAlt.id);
        const altDb = getWeaponCoreByKey(freeAlt.key) || getWeaponCoreByKey(freeAlt.name);
        const altKey = altDb?.key ?? freeAlt.key;
        const passiveModeled = isWeaponPassiveModeled(altKey);
        suggestedAlternative = {
          weaponId: freeAlt.id,
          weaponKey: altKey,
          weaponName: altDb?.name ?? freeAlt.name,
          rarity: altDb?.rarity ?? freeAlt.rarity ?? 4,
          level: freeAlt.level ?? 90,
          refinement: freeAlt.refinement ?? 1,
          subStatType: altDb?.subStatType ?? null,
          passiveModeled,
          passiveStatusLabel: passiveModeled ? 'Modeled' : 'Base Stats Only',
          recommendForHalf: recommendHalf,
          recommendForCharacterId: recChar.characterId,
          recommendForCharacterName: recChar.name,
          advisoryNote: passiveModeled
            ? `Advisory only (read-only): assign ${altDb?.name ?? freeAlt.name} (Lv.${freeAlt.level ?? 90} R${freeAlt.refinement ?? 1}) to ${recChar.name}.`
            : `Advisory only (read-only): ${altDb?.name ?? freeAlt.name} passive is unmodeled — evaluated on Base Stats Only.`,
        };
      }

      conflicts.push({
        weaponId: conflictOwnedId,
        weaponKey: s1.weaponKey,
        weaponName: conflictOwned?.name ?? s1.weapon.name,
        weaponType: s1.weaponType,
        level: conflictOwned?.level ?? s1.weapon.level ?? 90,
        refinement: conflictOwned?.refinement ?? s1.weapon.refinement ?? 1,
        half1CharacterId: s1.member.characterId,
        half1CharacterName: s1.member.name,
        half2CharacterId: s2.member.characterId,
        half2CharacterName: s2.member.name,
        isUnequippedConflict: Boolean(
          s1.isUnequippedConflict ||
            s2.isUnequippedConflict ||
            (conflictOwned && !normalizeCharacterLocation(conflictOwned.location)),
        ),
        suggestedAlternative,
      });
    }
  }

  return conflicts.sort((a, b) => a.weaponId.localeCompare(b.weaponId));
}

function buildAllocationsFromOptions(
  team: TeamBuildSnapshot,
  selection: Record<string, CandidateBuildOption>,
): Record<string, CharacterArtifactAllocation> {
  const allocations: Record<string, CharacterArtifactAllocation> = {};
  for (const m of team.members) {
    const chosen = selection[m.characterId];
    const slots = chosen?.slots ?? m.artifacts;
    let swapCountFromCurrent = 0;
    const borrowedFromTeammates: CharacterArtifactAllocation['borrowedFromTeammates'] = [];

    for (const slot of ALL_SLOTS) {
      const nextPiece = slots[slot] ?? null;
      const curPiece = m.artifacts[slot] ?? null;
      if ((nextPiece?.instanceId ?? null) !== (curPiece?.instanceId ?? null)) {
        swapCountFromCurrent++;
        if (nextPiece?.normalizedLocation && nextPiece.normalizedLocation !== m.characterId) {
          borrowedFromTeammates.push({
            slotKey: slot,
            instanceId: nextPiece.instanceId,
            previousOwner: nextPiece.normalizedLocation,
          });
        }
      }
    }

    allocations[m.characterId] = {
      characterId: m.characterId,
      characterName: m.name,
      slots,
      active2pcSets: chosen?.active2pcSets ?? m.active2pcSets,
      active4pcSets: chosen?.active4pcSets ?? m.active4pcSets,
      swapCountFromCurrent,
      borrowedFromTeammates,
    };
  }
  return allocations;
}

function buildDisjointFallbackOption(
  member: ResolvedCharacterBuild,
  inventory: IndexedArtifactInventory,
  claimedIds: Set<string>,
  halfConfig: OptimizationConfig,
): CandidateBuildOption {
  const slots: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>> = {};
  for (const slot of ALL_SLOTS) {
    const eligible = inventory.bySlot[slot].filter((piece) => {
      if (!piece.isValid || claimedIds.has(piece.instanceId)) return false;
      const owner = piece.normalizedLocation;
      if (!halfConfig.allowStealingEquipped && owner && owner !== member.characterId) {
        return false;
      }
      return true;
    });
    // Prefer currently equipped piece if free, else highest-level matching piece
    const ownCurrent = member.artifacts[slot];
    if (ownCurrent && !claimedIds.has(ownCurrent.instanceId)) {
      slots[slot] = ownCurrent;
    } else if (eligible.length > 0) {
      const sorted = [...eligible].sort((a, b) => {
        if (b.rarity !== a.rarity) return b.rarity - a.rarity;
        if (b.level !== a.level) return b.level - a.level;
        return a.instanceId.localeCompare(b.instanceId);
      });
      slots[slot] = sorted[0];
    } else {
      slots[slot] = null;
    }
  }
  return {
    label: 'Conflict-Free Fallback',
    slots,
    active2pcSets: [],
    active4pcSets: [],
    erSumPct: 100,
    scoreHint: 0,
  };
}

function optionUsesClaimed(opt: CandidateBuildOption, claimedIds: Set<string>): boolean {
  for (const slot of ALL_SLOTS) {
    const piece = opt.slots[slot];
    if (piece && claimedIds.has(piece.instanceId)) return true;
  }
  return false;
}

function toOverrides(
  selection: Record<string, CandidateBuildOption>,
): Partial<Record<string, Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>>> {
  const out: Partial<Record<string, Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>>> = {};
  for (const [charId, opt] of Object.entries(selection)) {
    out[charId] = opt.slots;
  }
  return out;
}

function countTotalSwaps(allocs: Record<string, CharacterArtifactAllocation>): number {
  return Object.values(allocs).reduce((sum, a) => sum + a.swapCountFromCurrent, 0);
}

function wrapHalfResponseFromSelection(params: {
  snapshot: TeamBuildSnapshot;
  baselineEval: TeamCombatEvaluation;
  statTargets: TeamOptimizationResponse['statTargets'];
  selection: Record<string, CandidateBuildOption>;
  evaluation: TeamCombatEvaluation;
  objective: OptimizationConfig['objective'];
  reliability: RecommendationReliability;
  evaluatedCount: number;
  elapsedMs: number;
}): TeamOptimizationResponse {
  const {
    snapshot,
    baselineEval,
    statTargets,
    selection,
    evaluation,
    objective,
    reliability,
    evaluatedCount,
    elapsedMs,
  } = params;
  const allocations = buildAllocationsFromOptions(snapshot, selection);
  const objectiveScore = scoreTeamEvaluation({
    objective,
    evaluation,
    baselineEvaluation: baselineEval,
    allocations,
    team: snapshot,
  });
  const totalSwaps = countTotalSwaps(allocations);
  const baseTheo = Math.max(1, baselineEval.theoreticalDps);
  const basePrac = Math.max(1, baselineEval.practicalDps);

  const recommended: CandidateSolutionSummary = {
    id: 'carry_first_interleave',
    label: `Carry-First Interleaved (${objective.replace(/_/g, ' ')})`,
    objective,
    allocations,
    evaluation,
    objectiveScore,
    dpsGainPct: Math.round(((evaluation.theoreticalDps - baseTheo) / baseTheo) * 1000) / 10,
    practicalDpsGainPct: Math.round(((evaluation.practicalDps - basePrac) / basePrac) * 1000) / 10,
    totalSwaps,
    reasons: [
      objectiveScore.tradeOffSummary,
      evaluation.energy.allSufficient
        ? 'All 4 teammates meet rotation ER requirements safely.'
        : `Warning: ER shortfall on ${evaluation.energy.deficitCharacterIds.join(', ')}.`,
    ],
  };

  const resinRoi = evaluateTeamResinRoi({
    team: snapshot,
    evaluation,
    statTargets,
    allocations,
  });

  return {
    snapshot,
    baseline: baselineEval,
    statTargets,
    recommended,
    alternatives: [],
    resinRoi,
    searchMetadata: {
      mode: 'beam_coordinate',
      evaluatedCount,
      totalPrunedCandidates: 0,
      truncated: false,
      elapsedMs,
    },
    reliability,
  };
}

function finalizeCandidatePlan(params: {
  id: AbyssJointCandidatePlan['id'];
  label: string;
  half1Response: TeamOptimizationResponse;
  half2Response: TeamOptimizationResponse;
  independentIdeal: AbyssJointOptimizationResponse['independentIdeal'];
  priority: AbyssDualPriority;
  h1IdealOwners: Map<string, { charId: string; charName: string; piece: IndexedArtifactPiece }>;
  h2IdealOwners: Map<string, { charId: string; charName: string; piece: IndexedArtifactPiece }>;
}): AbyssJointCandidatePlan {
  const {
    id,
    label,
    half1Response,
    half2Response,
    independentIdeal,
    priority,
    h1IdealOwners,
    h2IdealOwners,
  } = params;

  const h1Alloc = half1Response.recommended.allocations;
  const h2Alloc = half2Response.recommended.allocations;
  const combined = { ...h1Alloc, ...h2Alloc };
  const dups = findDuplicateAllocationInstanceIds(combined);
  if (dups.length > 0) {
    throw new Error(
      `Invariant violation in ${id}: duplicate artifact instanceIds across 8 Abyss characters: ${dups.join(', ')}`,
    );
  }

  const h1Prac = half1Response.recommended.evaluation.practicalDps;
  const h2Prac = half2Response.recommended.evaluation.practicalDps;
  const h1Theo = half1Response.recommended.evaluation.theoreticalDps;
  const h2Theo = half2Response.recommended.evaluation.theoreticalDps;
  const h1ErOk = half1Response.recommended.evaluation.energy.allSufficient;
  const h2ErOk = half2Response.recommended.evaluation.energy.allSufficient;
  const bothErOk = h1ErOk && h2ErOk;

  const h1Delta = h1Prac - independentIdeal.half1PracticalDps;
  const h2Delta = h2Prac - independentIdeal.half2PracticalDps;
  const ideal1Safe = Math.max(1, independentIdeal.half1PracticalDps);
  const ideal2Safe = Math.max(1, independentIdeal.half2PracticalDps);
  const idealSumSafe = Math.max(1, independentIdeal.combinedPracticalDps);
  const combinedCost = h1Prac + h2Prac - independentIdeal.combinedPracticalDps;

  const contestedPieces = buildContestedReport(h1IdealOwners, h2IdealOwners, h1Alloc, h2Alloc);

  return {
    id,
    label,
    half1Response,
    half2Response,
    half1PracticalDps: h1Prac,
    half2PracticalDps: h2Prac,
    combinedPracticalDps: h1Prac + h2Prac,
    combinedTheoreticalDps: h1Theo + h2Theo,
    half1ErSufficient: h1ErOk,
    half2ErSufficient: h2ErOk,
    bothHalvesErSufficient: bothErOk,
    jointScore: scoreJointPlan(
      priority,
      h1Prac,
      h2Prac,
      independentIdeal.half1PracticalDps,
      independentIdeal.half2PracticalDps,
    ),
    feasible: bothErOk,
    totalSwaps: countTotalSwaps(combined),
    half1DeltaVsIdealDps: Math.round(h1Delta),
    half1DeltaVsIdealPct: Math.round((h1Delta / ideal1Safe) * 1000) / 10,
    half2DeltaVsIdealDps: Math.round(h2Delta),
    half2DeltaVsIdealPct: Math.round((h2Delta / ideal2Safe) * 1000) / 10,
    combinedContestedCostDps: Math.round(combinedCost),
    combinedContestedCostPct: Math.round((combinedCost / idealSumSafe) * 1000) / 10,
    contestedPieces,
  };
}

/**
 * Conflict-free 8-character Spiral Abyss Floor 12 Joint Artifact & Weapon Optimizer.
 * Reuses `compileTeamCombatModel`, `generateTeamCandidatePools`, `optimizeTeamArtifacts`,
 * and `scoreTeamEvaluation` directly — zero duplicated combat math.
 */
export async function optimizeAbyssDualArtifacts(
  request: AbyssDualOptimizerRequest,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: AbyssJointOptimizationProgress) => void;
  },
): Promise<AbyssJointOptimizationResponse> {
  const startMs = Date.now();
  const priority: AbyssDualPriority = request.priority ?? 'balanced';
  const reliability = evaluateAbyssReliability(request.executionContext);

  throwIfAborted(options?.signal);
  options?.onProgress?.({
    phase: 'validating',
    step: 0,
    totalSteps: 5,
    message: 'Validating 8-character Abyss roster…',
  });

  const blockingErrors = validateAbyssDualRoster(request.half1Ids, request.half2Ids);
  if (blockingErrors.length > 0) {
    return {
      hasBlockingErrors: true,
      blockingErrors,
      priority,
      half1Ids: [...(request.half1Ids ?? [])],
      half2Ids: [...(request.half2Ids ?? [])],
      independentIdeal: {
        half1PracticalDps: 0,
        half2PracticalDps: 0,
        combinedPracticalDps: 0,
        half1TheoreticalDps: 0,
        half2TheoreticalDps: 0,
        combinedTheoreticalDps: 0,
        half1ErSufficient: false,
        half2ErSufficient: false,
      },
      recommended: null,
      allPlans: [],
      combinedAllocations: {},
      duplicateInstanceIds: [],
      weaponConflicts: [],
      proposalStatus: 'simulated_proposal',
      proposalNotice: 'Simulated Proposal — Not Yet Applied (fix validation errors first).',
      elapsedMs: Date.now() - startMs,
      reliability,
    };
  }

  const h1Scenario = mergeScenario(request.half1Scenario);
  const h2Scenario = mergeScenario(request.half2Scenario);
  const allowStealFromNonAbyss = request.allowStealFromNonAbyss !== false;
  const lockTeammates = request.lockTeammates === true;

  const halfConfig: OptimizationConfig = {
    ...DEFAULT_OPTIMIZATION_CONFIG,
    ...request.config,
    allowStealingEquipped: lockTeammates ? false : (request.config?.allowStealingEquipped ?? true),
    timeBudgetMs: Math.min(2000, request.config?.timeBudgetMs ?? 1500),
  };

  const fullInventory = indexArtifactInventory(request.rawArtifacts);
  const abyss8Set = new Set<string>([...request.half1Ids, ...request.half2Ids]);
  const eligiblePieces = allowStealFromNonAbyss
    ? fullInventory.pieces
    : fullInventory.pieces.filter((p) => !p.normalizedLocation || abyss8Set.has(p.normalizedLocation));
  const eligibleRaw = toStableRawArtifacts(eligiblePieces);
  const eligibleInventory = indexArtifactInventory(eligibleRaw);

  const half1TeamInput = request.half1Ids.map((characterId) => ({ characterId }));
  const half2TeamInput = request.half2Ids.map((characterId) => ({ characterId }));

  // 1. Independent Ideal Baselines (solely for Contested Piece Cost reporting & Order A/B first halves)
  options?.onProgress?.({
    phase: 'baselines',
    step: 1,
    totalSteps: 5,
    message: 'Computing independent Half 1 & Half 2 baselines…',
  });

  const half1Ideal = await optimizeTeamArtifacts(
    {
      team: half1TeamInput,
      rawArtifacts: eligibleRaw,
      profiles: request.profiles,
      ownedWeapons: request.ownedWeapons,
      scenario: h1Scenario,
      config: halfConfig,
      executionContext: request.executionContext,
    },
    { signal: options?.signal },
  );
  throwIfAborted(options?.signal);
  await yieldToEventLoop();

  const half2Ideal = await optimizeTeamArtifacts(
    {
      team: half2TeamInput,
      rawArtifacts: eligibleRaw,
      profiles: request.profiles,
      ownedWeapons: request.ownedWeapons,
      scenario: h2Scenario,
      config: halfConfig,
      executionContext: request.executionContext,
    },
    { signal: options?.signal },
  );
  throwIfAborted(options?.signal);

  const independentIdeal: AbyssJointOptimizationResponse['independentIdeal'] = {
    half1PracticalDps: half1Ideal.recommended.evaluation.practicalDps,
    half2PracticalDps: half2Ideal.recommended.evaluation.practicalDps,
    combinedPracticalDps:
      half1Ideal.recommended.evaluation.practicalDps +
      half2Ideal.recommended.evaluation.practicalDps,
    half1TheoreticalDps: half1Ideal.recommended.evaluation.theoreticalDps,
    half2TheoreticalDps: half2Ideal.recommended.evaluation.theoreticalDps,
    combinedTheoreticalDps:
      half1Ideal.recommended.evaluation.theoreticalDps +
      half2Ideal.recommended.evaluation.theoreticalDps,
    half1ErSufficient: half1Ideal.recommended.evaluation.energy.allSufficient,
    half2ErSufficient: half2Ideal.recommended.evaluation.energy.allSufficient,
  };

  const h1IdealOwners = mapInstanceOwners(half1Ideal.recommended.allocations);
  const h2IdealOwners = mapInstanceOwners(half2Ideal.recommended.allocations);

  // 2. Order A: Half 1 First → exclude Half 1 winning instanceIds → Half 2
  options?.onProgress?.({
    phase: 'order_a_h1_first',
    step: 2,
    totalSteps: 5,
    message: 'Order A: Optimizing Half 2 after reserving Half 1 pieces…',
  });
  await yieldToEventLoop();

  const h1UsedIds = collectUsedInstanceIds(half1Ideal.recommended.allocations);
  const rawAfterH1 = toStableRawArtifacts(eligiblePieces.filter((p) => !h1UsedIds.has(p.instanceId)));
  const h2AfterH1 = await optimizeTeamArtifacts(
    {
      team: half2TeamInput,
      rawArtifacts: rawAfterH1,
      profiles: request.profiles,
      ownedWeapons: request.ownedWeapons,
      scenario: h2Scenario,
      config: halfConfig,
      executionContext: request.executionContext,
    },
    { signal: options?.signal },
  );
  throwIfAborted(options?.signal);

  const planA = finalizeCandidatePlan({
    id: 'order_a_h1_first',
    label: 'Order A — Half 1 First',
    half1Response: half1Ideal,
    half2Response: h2AfterH1,
    independentIdeal,
    priority,
    h1IdealOwners,
    h2IdealOwners,
  });

  // 3. Order B: Half 2 First → exclude Half 2 winning instanceIds → Half 1
  options?.onProgress?.({
    phase: 'order_b_h2_first',
    step: 3,
    totalSteps: 5,
    message: 'Order B: Optimizing Half 1 after reserving Half 2 pieces…',
  });
  await yieldToEventLoop();

  const h2UsedIds = collectUsedInstanceIds(half2Ideal.recommended.allocations);
  const rawAfterH2 = toStableRawArtifacts(eligiblePieces.filter((p) => !h2UsedIds.has(p.instanceId)));
  const h1AfterH2 = await optimizeTeamArtifacts(
    {
      team: half1TeamInput,
      rawArtifacts: rawAfterH2,
      profiles: request.profiles,
      ownedWeapons: request.ownedWeapons,
      scenario: h1Scenario,
      config: halfConfig,
      executionContext: request.executionContext,
    },
    { signal: options?.signal },
  );
  throwIfAborted(options?.signal);

  const planB = finalizeCandidatePlan({
    id: 'order_b_h2_first',
    label: 'Order B — Half 2 First',
    half1Response: h1AfterH2,
    half2Response: half2Ideal,
    independentIdeal,
    priority,
    h1IdealOwners,
    h2IdealOwners,
  });

  // 4. Order C: Carry-First / Balanced Interleave (reusing compiled models, candidate pools & objective scorer)
  options?.onProgress?.({
    phase: 'order_c_carry_first',
    step: 4,
    totalSteps: 5,
    message: 'Order C: Carry-First interleaved claiming across both halves…',
  });
  await yieldToEventLoop();

  const orderCStartMs = Date.now();
  const h1Snapshot = resolveTeamBuilds(half1TeamInput, {
    profiles: request.profiles,
    ownedWeapons: request.ownedWeapons,
    inventory: eligibleInventory,
  });
  const h2Snapshot = resolveTeamBuilds(half2TeamInput, {
    profiles: request.profiles,
    ownedWeapons: request.ownedWeapons,
    inventory: eligibleInventory,
  });
  const h1Compiled = await compileTeamCombatModel(h1Snapshot, h1Scenario, {
    erSafetyMarginPct: halfConfig.erSafetyMarginPct,
  });
  const h2Compiled = await compileTeamCombatModel(h2Snapshot, h2Scenario, {
    erSafetyMarginPct: halfConfig.erSafetyMarginPct,
  });
  const h1Pools = generateTeamCandidatePools(h1Snapshot, eligibleInventory, half1Ideal.statTargets, halfConfig);
  const h2Pools = generateTeamCandidatePools(h2Snapshot, eligibleInventory, half2Ideal.statTargets, halfConfig);

  const sortByDamageShare = (
    members: ResolvedCharacterBuild[],
    ev: TeamCombatEvaluation,
  ): ResolvedCharacterBuild[] =>
    [...members].sort((a, b) => {
      const sa = ev.byCharacter[a.characterId]?.damageSharePct ?? 0;
      const sb = ev.byCharacter[b.characterId]?.damageSharePct ?? 0;
      if (sb !== sa) return sb - sa;
      return a.characterId.localeCompare(b.characterId);
    });

  const h1Order = sortByDamageShare(h1Snapshot.members, half1Ideal.recommended.evaluation);
  const h2Order = sortByDamageShare(h2Snapshot.members, half2Ideal.recommended.evaluation);

  const h1CarryDps = half1Ideal.recommended.evaluation.byCharacter[h1Order[0].characterId]?.dps ?? 0;
  const h2CarryDps = half2Ideal.recommended.evaluation.byCharacter[h2Order[0].characterId]?.dps ?? 0;
  const h1Leads =
    priority === 'half1_first'
      ? true
      : priority === 'half2_first'
        ? false
        : h1CarryDps !== h2CarryDps
          ? h1CarryDps > h2CarryDps
          : h1Order[0].characterId.localeCompare(h2Order[0].characterId) <= 0;

  const claimQueue: Array<{ half: 'half1' | 'half2'; member: ResolvedCharacterBuild }> = [];
  for (let i = 0; i < 4; i++) {
    if (h1Leads) {
      claimQueue.push({ half: 'half1', member: h1Order[i] });
      claimQueue.push({ half: 'half2', member: h2Order[i] });
    } else {
      claimQueue.push({ half: 'half2', member: h2Order[i] });
      claimQueue.push({ half: 'half1', member: h1Order[i] });
    }
  }

  const claimedC = new Set<string>();
  const h1SelC: Record<string, CandidateBuildOption> = {};
  const h2SelC: Record<string, CandidateBuildOption> = {};
  let orderCEvals = 0;

  for (const item of claimQueue) {
    throwIfAborted(options?.signal);
    const isH1 = item.half === 'half1';
    const member = item.member;
    const pools = isH1 ? h1Pools : h2Pools;
    const snapshot = isH1 ? h1Snapshot : h2Snapshot;
    const compiled = isH1 ? h1Compiled : h2Compiled;
    const baselineEval = isH1 ? half1Ideal.baseline : half2Ideal.baseline;
    const selMap = isH1 ? h1SelC : h2SelC;

    const disjointPoolBuilds = (pools[member.characterId]?.builds ?? []).filter(
      (b) => !optionUsesClaimed(b, claimedC),
    );
    const fallbackBuild = buildDisjointFallbackOption(member, eligibleInventory, claimedC, halfConfig);
    const candidates = disjointPoolBuilds.length > 0 ? disjointPoolBuilds : [fallbackBuild];

    // Also include ideal winner's build for this character if disjoint
    const idealAllocSlots = (isH1 ? half1Ideal : half2Ideal).recommended.allocations[member.characterId];
    if (idealAllocSlots) {
      const idealBuildOpt: CandidateBuildOption = {
        label: 'Ideal Winner',
        slots: idealAllocSlots.slots,
        active2pcSets: idealAllocSlots.active2pcSets,
        active4pcSets: idealAllocSlots.active4pcSets,
        erSumPct: 100,
        scoreHint: 0,
      };
      if (!optionUsesClaimed(idealBuildOpt, claimedC)) {
        candidates.unshift(idealBuildOpt);
      }
    }

    let bestOpt = candidates[0];
    let bestScore = -Infinity;
    for (const cand of candidates) {
      const trialSel = { ...selMap, [member.characterId]: cand };
      const ev = compiled.evaluate(toOverrides(trialSel), halfConfig.erSafetyMarginPct);
      orderCEvals++;
      const allocs = buildAllocationsFromOptions(snapshot, trialSel);
      const score = scoreTeamEvaluation({
        objective: halfConfig.objective,
        evaluation: ev,
        baselineEvaluation: baselineEval,
        allocations: allocs,
        team: snapshot,
      }).totalScore;
      if (score > bestScore) {
        bestScore = score;
        bestOpt = cand;
      }
    }

    selMap[member.characterId] = bestOpt;
    for (const slot of ALL_SLOTS) {
      const p = bestOpt.slots[slot];
      if (p) claimedC.add(p.instanceId);
    }
  }

  const h1EvalC = h1Compiled.evaluate(toOverrides(h1SelC), halfConfig.erSafetyMarginPct);
  const h2EvalC = h2Compiled.evaluate(toOverrides(h2SelC), halfConfig.erSafetyMarginPct);
  const orderCElapsed = Date.now() - orderCStartMs;

  const h1RespC = wrapHalfResponseFromSelection({
    snapshot: h1Snapshot,
    baselineEval: half1Ideal.baseline,
    statTargets: half1Ideal.statTargets,
    selection: h1SelC,
    evaluation: h1EvalC,
    objective: halfConfig.objective,
    reliability,
    evaluatedCount: orderCEvals,
    elapsedMs: orderCElapsed,
  });
  const h2RespC = wrapHalfResponseFromSelection({
    snapshot: h2Snapshot,
    baselineEval: half2Ideal.baseline,
    statTargets: half2Ideal.statTargets,
    selection: h2SelC,
    evaluation: h2EvalC,
    objective: halfConfig.objective,
    reliability,
    evaluatedCount: orderCEvals,
    elapsedMs: orderCElapsed,
  });

  const planC = finalizeCandidatePlan({
    id: 'order_c_carry_first',
    label: 'Order C — Carry-First Balanced',
    half1Response: h1RespC,
    half2Response: h2RespC,
    independentIdeal,
    priority,
    h1IdealOwners,
    h2IdealOwners,
  });

  // 5. Rank plans deterministically & hard-verify zero duplicate instanceIds across 40 slots
  options?.onProgress?.({
    phase: 'finalizing',
    step: 5,
    totalSteps: 5,
    message: 'Checking weapon conflicts & finalizing joint ranking…',
  });

  const allPlans = [planA, planB, planC].sort((a, b) => {
    if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
    if (b.jointScore !== a.jointScore) return b.jointScore - a.jointScore;
    if (b.combinedPracticalDps !== a.combinedPracticalDps) {
      return b.combinedPracticalDps - a.combinedPracticalDps;
    }
    if (a.totalSwaps !== b.totalSwaps) return a.totalSwaps - b.totalSwaps;
    return a.id.localeCompare(b.id);
  });

  const recommended = allPlans[0];
  const combinedAllocations: Record<string, CharacterArtifactAllocation> = {
    ...recommended.half1Response.recommended.allocations,
    ...recommended.half2Response.recommended.allocations,
  };
  const duplicateInstanceIds = findDuplicateAllocationInstanceIds(combinedAllocations);
  if (duplicateInstanceIds.length > 0) {
    throw new Error(
      `Hard invariant violated: duplicate artifact instanceIds across 8 characters: ${duplicateInstanceIds.join(', ')}`,
    );
  }

  const weaponConflicts = detectCrossHalfWeaponConflicts({
    half1Members: recommended.half1Response.snapshot.members,
    half2Members: recommended.half2Response.snapshot.members,
    half1Eval: recommended.half1Response.recommended.evaluation,
    half2Eval: recommended.half2Response.recommended.evaluation,
    ownedWeapons: request.ownedWeapons,
    profiles: request.profiles,
  });

  return {
    hasBlockingErrors: false,
    blockingErrors: [],
    priority,
    half1Ids: [...request.half1Ids],
    half2Ids: [...request.half2Ids],
    independentIdeal,
    recommended,
    allPlans,
    combinedAllocations,
    duplicateInstanceIds,
    weaponConflicts,
    proposalStatus: 'simulated_proposal',
    proposalNotice:
      'Simulated Proposal — Not Yet Applied. Review the 8-character reassignment diff before updating inventory.',
    elapsedMs: Date.now() - startMs,
    reliability,
  };
}
