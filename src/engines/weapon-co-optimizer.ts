import type {
  ArtifactSlot,
  CoreWeaponData,
  EquippedWeapon,
  RecommendationReliability,
  WeaponType,
} from '../types/genshin';
import type {
  CombatScenarioConfig,
  EffectConfidence,
  IndexedArtifactInventory,
  IndexedArtifactPiece,
  OptimizationConfig,
  TeamOptimizationRequest,
} from '../types/team-optimizer';
import {
  DEFAULT_COMBAT_SCENARIO,
  DEFAULT_OPTIMIZATION_CONFIG,
} from '../types/team-optimizer';
import { WEAPONS_CORE, getWeaponCoreByKey } from '../data/weapons-core';
import { getEffectsBySource } from '../data/mechanical-effects';
import { evaluateEngineBoundaryReliability } from '../services/engine-reliability';
import { generateTeamCandidatePools } from './artifact-candidate-generator';
import { indexArtifactInventory, normalizeCharacterLocation } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { scoreTeamEvaluation } from './optimization-objectives';
import { compileTeamCombatModel } from './team-combat-evaluator';
import { computeTeamStatTargets } from './team-stat-targets';

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

export type WeaponOwnershipStatus =
  | 'equipped'
  | 'owned_free'
  | 'owned_equipped_by_other'
  | 'what_if';

export interface TeammateErReliefEntry {
  characterId: string;
  name: string;
  requiredErBeforePct: number;
  requiredErAfterPct: number;
  deltaPct: number;
  burstUptimeBefore: number;
  burstUptimeAfter: number;
  burstUptimeDelta: number;
}

export interface WeaponCoOptimizationCandidate {
  id: string;
  weaponKey: string;
  weaponName: string;
  rarity: number;
  level: number;
  refinement: number;
  subStatType: string | null;
  subStatValue: string | null;
  ownershipStatus: WeaponOwnershipStatus;
  borrowedFrom: string | null;
  passiveModeled: boolean;
  isFavonius: boolean;
  practicalDps: number;
  theoreticalDps: number;
  practicalDpsDelta: number;
  practicalDpsDeltaPct: number;
  theoreticalDpsDelta: number;
  targetRequiredErPct: number;
  targetEquippedErPct: number;
  teamErDeficitCount: number;
  teamErDeficitDelta: number;
  teamTotalErShortfallPct: number;
  teammateErReliefSummary: TeammateErReliefEntry[];
  repairedArtifacts: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>;
  active2pcSets: string[];
  active4pcSets: string[];
  swapCount: number;
  borrowedArtifactCount: number;
  confidence: EffectConfidence;
  unsupportedNotes: string[];
}

export interface WeaponCoOptimizationRequest extends TeamOptimizationRequest {
  targetCharacterId: string;
  includeWhatIfWeapons?: boolean;
  whatIfRefinement?: number;
  maxCandidates?: number;
  includeTeammateErRelief?: boolean;
}

export interface WeaponCoOptimizationProgress {
  completedWeapons: number;
  totalWeapons: number;
  currentWeaponName: string;
}

export interface WeaponCoOptimizationResponse {
  targetCharacterId: string;
  targetCharacterName: string;
  weaponType: WeaponType;
  baselineWeapon: EquippedWeapon | null;
  baselinePracticalDps: number;
  baselineTheoreticalDps: number;
  baselineErDeficitCount: number;
  baselineTotalErShortfallPct: number;
  candidates: WeaponCoOptimizationCandidate[];
  readOnlyDisclaimer: string;
  elapsedMs: number;
  reliability: RecommendationReliability;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('Weapon co-optimization cancelled.');
    err.name = 'AbortError';
    throw err;
  }
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function isFavoniusWeapon(weaponKey: string): boolean {
  return weaponKey.toLowerCase().includes('favonius');
}

function totalErShortfall(byChar: Record<string, { requiredErPct: number; equippedErPct: number }>): number {
  let sum = 0;
  for (const ev of Object.values(byChar)) {
    sum += Math.max(0, ev.requiredErPct - ev.equippedErPct);
  }
  return Math.round(sum * 10) / 10;
}

interface CandidateWeaponSpec {
  weapon: EquippedWeapon;
  dbWeapon: CoreWeaponData;
  ownershipStatus: WeaponOwnershipStatus;
  borrowedFrom: string | null;
}

/**
 * Evaluates owned and optional hypothetical ("What-If") weapons for a single
 * party member WITH full 4-character ER recomputation and bounded artifact
 * re-pairing — strictly read-only (never mutates saved inventory).
 */
export async function coOptimizeWeaponsForMember(
  request: WeaponCoOptimizationRequest,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: WeaponCoOptimizationProgress) => void;
  },
): Promise<WeaponCoOptimizationResponse> {
  const startMs = Date.now();
  throwIfAborted(options?.signal);

  const inventory: IndexedArtifactInventory = indexArtifactInventory(request.rawArtifacts);
  const baseSnapshot = resolveTeamBuilds(request.team, {
    profiles: request.profiles,
    ownedWeapons: request.ownedWeapons,
    inventory,
  });

  const targetMember =
    baseSnapshot.members.find((m) => m.characterId === request.targetCharacterId) ??
    baseSnapshot.members[0];
  if (!targetMember) {
    throw new Error(`Target character "${request.targetCharacterId}" not found in team.`);
  }

  const scenario: CombatScenarioConfig = {
    ...DEFAULT_COMBAT_SCENARIO,
    ...request.scenario,
    baseResistances: {
      ...DEFAULT_COMBAT_SCENARIO.baseResistances,
      ...request.scenario?.baseResistances,
    },
    reactionAssumptions: {
      ...DEFAULT_COMBAT_SCENARIO.reactionAssumptions,
      ...request.scenario?.reactionAssumptions,
    },
  };

  const config: OptimizationConfig = {
    ...DEFAULT_OPTIMIZATION_CONFIG,
    ...request.config,
  };

  const reliability = evaluateEngineBoundaryReliability({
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
      { name: 'Phase 4A Weapon Co-Optimizer', sourceFile: 'src/engines/weapon-co-optimizer.ts' },
    ],
    executionContext: request.executionContext,
  });

  if (baseSnapshot.hasBlockingErrors) {
    return {
      targetCharacterId: targetMember.characterId,
      targetCharacterName: targetMember.name,
      weaponType: targetMember.weaponType,
      baselineWeapon: targetMember.weapon,
      baselinePracticalDps: 0,
      baselineTheoreticalDps: 0,
      baselineErDeficitCount: targetMember.violations.length,
      baselineTotalErShortfallPct: 0,
      candidates: [],
      readOnlyDisclaimer: 'Blocked until team validation errors are resolved.',
      elapsedMs: Date.now() - startMs,
      reliability,
    };
  }

  const baseCompiled = await compileTeamCombatModel(baseSnapshot, scenario, {
    erSafetyMarginPct: config.erSafetyMarginPct,
  });
  throwIfAborted(options?.signal);
  const baselineEval = baseCompiled.evaluate(undefined, config.erSafetyMarginPct);
  const baselineShortfall = totalErShortfall(baselineEval.energy.byCharacter);
  const baselineDeficitCount = baselineEval.energy.deficitCharacterIds.length;

  // Assemble candidate weapons (baseline -> owned free/borrowed -> optional What-If)
  const maxCandidates = Math.max(2, Math.min(20, request.maxCandidates ?? 12));
  const includeWhatIf = request.includeWhatIfWeapons !== false;
  const whatIfRefinement = Math.max(1, Math.min(5, Math.floor(request.whatIfRefinement ?? 1)));
  const includeTeammateRelief = request.includeTeammateErRelief !== false;

  const specs: CandidateWeaponSpec[] = [];
  const seenKeyRef = new Set<string>();
  const addSpec = (spec: CandidateWeaponSpec) => {
    const sig = `${spec.weapon.key}::R${spec.weapon.refinement}::L${spec.weapon.level}::${spec.ownershipStatus === 'equipped' ? 'eq' : spec.borrowedFrom ?? 'free'}`;
    if (seenKeyRef.has(sig)) return;
    seenKeyRef.add(sig);
    specs.push(spec);
  };

  // 1. Equipped baseline weapon
  if (targetMember.weapon) {
    const dbBase =
      getWeaponCoreByKey(targetMember.weapon.key) ||
      getWeaponCoreByKey(targetMember.weapon.name);
    if (dbBase) {
      addSpec({
        weapon: { ...targetMember.weapon },
        dbWeapon: dbBase,
        ownershipStatus: 'equipped',
        borrowedFrom: null,
      });
    }
  }

  // 2. Compatible owned weapons (dedup identical key+refinement keeping highest level)
  const compatibleOwned = (request.ownedWeapons ?? [])
    .map((ow) => {
      const db = getWeaponCoreByKey(ow.key) || getWeaponCoreByKey(ow.name);
      return db && db.weaponType === targetMember.weaponType ? { ow, db } : null;
    })
    .filter((x): x is { ow: NonNullable<typeof request.ownedWeapons>[number]; db: CoreWeaponData } => x !== null)
    .sort((a, b) => {
      const aNormLoc = normalizeCharacterLocation(a.ow.location);
      const bNormLoc = normalizeCharacterLocation(b.ow.location);
      const aFree = !aNormLoc ? 1 : 0;
      const bFree = !bNormLoc ? 1 : 0;
      if (aFree !== bFree) return bFree - aFree;
      if ((b.ow.level ?? 90) !== (a.ow.level ?? 90)) return (b.ow.level ?? 90) - (a.ow.level ?? 90);
      return b.db.rarity - a.db.rarity;
    });

  const bestOwnedSig = new Set<string>();
  for (const { ow, db } of compatibleOwned) {
    if (specs.length >= maxCandidates) break;
    const normLoc = normalizeCharacterLocation(ow.location);
    if (
      normLoc === targetMember.characterId &&
      targetMember.weapon &&
      ow.key === targetMember.weapon.key &&
      ow.refinement === targetMember.weapon.refinement
    ) {
      continue; // Already included as baseline
    }
    const dedupKey = `${db.key}::R${ow.refinement}`;
    if (bestOwnedSig.has(dedupKey)) continue;
    bestOwnedSig.add(dedupKey);

    addSpec({
      weapon: {
        key: db.key,
        name: db.name,
        level: ow.level ?? 90,
        refinement: ow.refinement ?? 1,
        rarity: db.rarity,
        ascension: ow.ascension,
      },
      dbWeapon: db,
      ownershipStatus: normLoc && normLoc !== targetMember.characterId ? 'owned_equipped_by_other' : 'owned_free',
      borrowedFrom: normLoc && normLoc !== targetMember.characterId ? normLoc : null,
    });
  }

  // 3. Optional What-If (unowned) modeled signatures + Favonius option of same weapon class
  if (includeWhatIf && specs.length < maxCandidates) {
    const ownedKeys = new Set(specs.map((s) => s.weapon.key));
    const classWeapons = WEAPONS_CORE.filter(
      (w) => w.weaponType === targetMember.weaponType && w.isCombatWeapon && !ownedKeys.has(w.key),
    );
    const rankedWhatIf = [...classWeapons].sort((a, b) => {
      const aModeled = getEffectsBySource('weapon', a.key).length > 0 || isFavoniusWeapon(a.key) ? 1 : 0;
      const bModeled = getEffectsBySource('weapon', b.key).length > 0 || isFavoniusWeapon(b.key) ? 1 : 0;
      if (aModeled !== bModeled) return bModeled - aModeled;
      const aFav = isFavoniusWeapon(a.key) ? 1 : 0;
      const bFav = isFavoniusWeapon(b.key) ? 1 : 0;
      if (aFav !== bFav) return bFav - aFav;
      if (b.rarity !== a.rarity) return b.rarity - a.rarity;
      return b.baseAtk - a.baseAtk;
    });

    for (const w of rankedWhatIf) {
      if (specs.length >= maxCandidates) break;
      addSpec({
        weapon: {
          key: w.key,
          name: w.name,
          level: 90,
          refinement: whatIfRefinement,
          rarity: w.rarity,
        },
        dbWeapon: w,
        ownershipStatus: 'what_if',
        borrowedFrom: null,
      });
    }
  }

  const otherTeammateIds = baseSnapshot.members
    .map((m) => m.characterId)
    .filter((id) => id !== targetMember.characterId);

  const candidates: WeaponCoOptimizationCandidate[] = [];

  for (let i = 0; i < specs.length; i++) {
    throwIfAborted(options?.signal);
    const spec = specs[i];
    options?.onProgress?.({
      completedWeapons: i,
      totalWeapons: specs.length,
      currentWeaponName: spec.weapon.name,
    });

    const teamInputs = request.team.map((entry) =>
      entry.characterId === targetMember.characterId
        ? { ...entry, weaponOverride: spec.weapon }
        : entry,
    );

    const candSnapshot = resolveTeamBuilds(teamInputs, {
      profiles: request.profiles,
      ownedWeapons: request.ownedWeapons,
      inventory,
    });
    const compiled = await compileTeamCombatModel(candSnapshot, scenario, {
      erSafetyMarginPct: config.erSafetyMarginPct,
    });
    const rawEval = compiled.evaluate(undefined, config.erSafetyMarginPct);
    const candTargets = await computeTeamStatTargets(candSnapshot, scenario, compiled, rawEval);

    // Bounded artifact re-pairing for target member only (other teammates locked so zero silent steals)
    const repairConfig: OptimizationConfig = {
      ...config,
      lockEquippedCharacters: Array.from(new Set([...config.lockEquippedCharacters, ...otherTeammateIds])),
    };
    const pools = generateTeamCandidatePools(candSnapshot, inventory, candTargets, repairConfig);
    const targetBuilds = pools[targetMember.characterId]?.builds ?? [];

    let bestEval = rawEval;
    let bestSlots: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>> = targetMember.artifacts;
    let bestActive2pc = candSnapshot.members.find((m) => m.characterId === targetMember.characterId)?.active2pcSets ?? [];
    let bestActive4pc = candSnapshot.members.find((m) => m.characterId === targetMember.characterId)?.active4pcSets ?? [];
    let bestScore = -Infinity;

    for (const build of targetBuilds) {
      const ev = compiled.evaluate({ [targetMember.characterId]: build.slots }, config.erSafetyMarginPct);
      const allocs = Object.fromEntries(
        candSnapshot.members.map((m) => {
          const isTarget = m.characterId === targetMember.characterId;
          const slots = isTarget ? build.slots : m.artifacts;
          let swapCount = 0;
          const borrowed: Array<{ slotKey: ArtifactSlot; instanceId: string; previousOwner: string }> = [];
          if (isTarget) {
            for (const sl of ALL_SLOTS) {
              const nextP = slots[sl] ?? null;
              const prevP = targetMember.artifacts[sl] ?? null;
              if ((nextP?.instanceId ?? null) !== (prevP?.instanceId ?? null)) {
                swapCount++;
                if (nextP?.normalizedLocation && nextP.normalizedLocation !== targetMember.characterId) {
                  borrowed.push({
                    slotKey: sl,
                    instanceId: nextP.instanceId,
                    previousOwner: nextP.normalizedLocation,
                  });
                }
              }
            }
          }
          return [
            m.characterId,
            {
              characterId: m.characterId,
              characterName: m.name,
              slots,
              active2pcSets: isTarget ? build.active2pcSets : m.active2pcSets,
              active4pcSets: isTarget ? build.active4pcSets : m.active4pcSets,
              swapCountFromCurrent: swapCount,
              borrowedFromTeammates: borrowed,
            },
          ];
        }),
      );
      const score = scoreTeamEvaluation({
        objective: config.objective,
        evaluation: ev,
        baselineEvaluation: baselineEval,
        allocations: allocs,
        team: candSnapshot,
      }).totalScore;

      if (score > bestScore) {
        bestScore = score;
        bestEval = ev;
        bestSlots = build.slots;
        bestActive2pc = build.active2pcSets;
        bestActive4pc = build.active4pcSets;
      }
    }

    let swapCount = 0;
    let borrowedArtifactCount = 0;
    for (const sl of ALL_SLOTS) {
      const nextP = bestSlots[sl] ?? null;
      const prevP = targetMember.artifacts[sl] ?? null;
      if ((nextP?.instanceId ?? null) !== (prevP?.instanceId ?? null)) {
        swapCount++;
        if (nextP?.normalizedLocation && nextP.normalizedLocation !== targetMember.characterId) {
          borrowedArtifactCount++;
        }
      }
    }

    const fav = isFavoniusWeapon(spec.weapon.key);
    const hasPassiveEffect = getEffectsBySource('weapon', spec.weapon.key).length > 0;
    const passiveModeled = hasPassiveEffect || fav;
    const unsupportedNotes: string[] = [];
    if (!passiveModeled) {
      unsupportedNotes.push(
        `Passive for "${spec.weapon.name}" is not modeled in structured registry — evaluated on Base ATK & substat only.`,
      );
    }
    if (spec.ownershipStatus === 'owned_equipped_by_other' && spec.borrowedFrom) {
      unsupportedNotes.push(
        `Owned copy is currently equipped on ${spec.borrowedFrom} (comparison is read-only).`,
      );
    }
    if (spec.ownershipStatus === 'what_if') {
      unsupportedNotes.push(`What-If (Not Owned) simulation at Lv.90 R${spec.weapon.refinement}.`);
    }

    const teammateErReliefSummary: TeammateErReliefEntry[] = includeTeammateRelief
      ? baseSnapshot.members
          .filter((m) => m.characterId !== targetMember.characterId)
          .map((m) => {
            const before = baselineEval.energy.byCharacter[m.characterId];
            const after = bestEval.energy.byCharacter[m.characterId];
            const reqBefore = before?.requiredErPct ?? 100;
            const reqAfter = after?.requiredErPct ?? 100;
            const upBefore = before?.burstUptimeFactor ?? 1;
            const upAfter = after?.burstUptimeFactor ?? 1;
            return {
              characterId: m.characterId,
              name: m.name,
              requiredErBeforePct: Math.round(reqBefore * 10) / 10,
              requiredErAfterPct: Math.round(reqAfter * 10) / 10,
              deltaPct: Math.round((reqAfter - reqBefore) * 10) / 10,
              burstUptimeBefore: Math.round(upBefore * 1000) / 1000,
              burstUptimeAfter: Math.round(upAfter * 1000) / 1000,
              burstUptimeDelta: Math.round((upAfter - upBefore) * 1000) / 1000,
            };
          })
      : [];

    const candShortfall = totalErShortfall(bestEval.energy.byCharacter);
    const candDeficitCount = bestEval.energy.deficitCharacterIds.length;
    const pracDelta = bestEval.practicalDps - baselineEval.practicalDps;
    const pracDeltaPct =
      baselineEval.practicalDps > 0
        ? Math.round((pracDelta / baselineEval.practicalDps) * 1000) / 10
        : 0;
    const targetErEv = bestEval.energy.byCharacter[targetMember.characterId];

    candidates.push({
      id: `${spec.weapon.key}_r${spec.weapon.refinement}_l${spec.weapon.level}_${spec.ownershipStatus}`,
      weaponKey: spec.weapon.key,
      weaponName: spec.weapon.name,
      rarity: spec.dbWeapon.rarity,
      level: spec.weapon.level ?? 90,
      refinement: spec.weapon.refinement ?? 1,
      subStatType: spec.dbWeapon.subStatType ?? null,
      subStatValue: spec.dbWeapon.subStatValue ?? null,
      ownershipStatus: spec.ownershipStatus,
      borrowedFrom: spec.borrowedFrom,
      passiveModeled,
      isFavonius: fav,
      practicalDps: bestEval.practicalDps,
      theoreticalDps: bestEval.theoreticalDps,
      practicalDpsDelta: Math.round(pracDelta),
      practicalDpsDeltaPct: pracDeltaPct,
      theoreticalDpsDelta: Math.round(bestEval.theoreticalDps - baselineEval.theoreticalDps),
      targetRequiredErPct: Math.round((targetErEv?.requiredErPct ?? 100) * 10) / 10,
      targetEquippedErPct: Math.round((targetErEv?.equippedErPct ?? 100) * 10) / 10,
      teamErDeficitCount: candDeficitCount,
      teamErDeficitDelta: candDeficitCount - baselineDeficitCount,
      teamTotalErShortfallPct: candShortfall,
      teammateErReliefSummary,
      repairedArtifacts: bestSlots,
      active2pcSets: bestActive2pc,
      active4pcSets: bestActive4pc,
      swapCount,
      borrowedArtifactCount,
      confidence: passiveModeled ? bestEval.confidence : 'approximation',
      unsupportedNotes,
    });

    if (i % 3 === 2) {
      await yieldToEventLoop();
    }
  }

  candidates.sort((a, b) => {
    if (b.practicalDpsDelta !== a.practicalDpsDelta) {
      return b.practicalDpsDelta - a.practicalDpsDelta;
    }
    if (a.teamErDeficitDelta !== b.teamErDeficitDelta) {
      return a.teamErDeficitDelta - b.teamErDeficitDelta;
    }
    return a.weaponName.localeCompare(b.weaponName);
  });

  options?.onProgress?.({
    completedWeapons: specs.length,
    totalWeapons: specs.length,
    currentWeaponName: 'Complete',
  });

  return {
    targetCharacterId: targetMember.characterId,
    targetCharacterName: targetMember.name,
    weaponType: targetMember.weaponType,
    baselineWeapon: targetMember.weapon,
    baselinePracticalDps: baselineEval.practicalDps,
    baselineTheoreticalDps: baselineEval.theoreticalDps,
    baselineErDeficitCount: baselineDeficitCount,
    baselineTotalErShortfallPct: baselineShortfall,
    candidates,
    readOnlyDisclaimer:
      'Read-only co-optimization simulation: weapon swaps and repaired artifact previews never modify saved inventory until you explicitly confirm Apply.',
    elapsedMs: Date.now() - startMs,
    reliability,
  };
}
