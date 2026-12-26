import type { ArtifactSlot } from '../types/genshin';
import type {
  CandidateSolutionSummary,
  CharacterArtifactAllocation,
  CombatScenarioConfig,
  IndexedArtifactInventory,
  IndexedArtifactPiece,
  OptimizationConfig,
  ResolvedCharacterBuild,
  TeamBuildEvaluationResponse,
  TeamBuildSnapshot,
  TeamCombatEvaluation,
  TeamOptimizationRequest,
  TeamOptimizationResponse,
} from '../types/team-optimizer';
import {
  DEFAULT_COMBAT_SCENARIO,
  DEFAULT_OPTIMIZATION_CONFIG,
} from '../types/team-optimizer';
import { evaluateEngineBoundaryReliability } from '../services/engine-reliability';
import {
  assembleSlotCombo,
  generateTeamCandidatePools,
  scorePieceForMember,
  type CandidateBuildOption,
} from './artifact-candidate-generator';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { scoreTeamEvaluation } from './optimization-objectives';
import { compileTeamCombatModel } from './team-combat-evaluator';
import { evaluateTeamResinRoi } from './team-resin-roi';
import { computeTeamStatTargets } from './team-stat-targets';

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

export interface JointOptimizationProgress {
  phase: 'preparing' | 'searching' | 'finalizing';
  completedEvaluations: number;
  estimatedTotal: number;
  bestPracticalDps: number;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('Team optimization aborted by caller.');
    err.name = 'AbortError';
    throw err;
  }
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function buildAllocationsFromSelection(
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

function selectionHasDuplicateInstances(
  members: ResolvedCharacterBuild[],
  selection: Record<string, CandidateBuildOption>,
): boolean {
  const seen = new Set<string>();
  for (const m of members) {
    const slots = selection[m.characterId]?.slots ?? m.artifacts;
    for (const slot of ALL_SLOTS) {
      const piece = slots[slot];
      if (!piece) continue;
      if (seen.has(piece.instanceId)) return true;
      seen.add(piece.instanceId);
    }
  }
  return false;
}

function selectionToOverrides(
  selection: Record<string, CandidateBuildOption>,
): Partial<Record<string, Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>>> {
  const out: Partial<Record<string, Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>>> = {};
  for (const [charId, opt] of Object.entries(selection)) {
    out[charId] = opt.slots;
  }
  return out;
}

function selectionSignature(
  members: ResolvedCharacterBuild[],
  selection: Record<string, CandidateBuildOption>,
): string {
  return members
    .map((m) =>
      ALL_SLOTS.map((s) => selection[m.characterId]?.slots[s]?.instanceId ?? '_').join('.'),
    )
    .join('|');
}

function buildDisjointFallbackOption(
  member: ResolvedCharacterBuild,
  inventory: IndexedArtifactInventory,
  claimedIds: Set<string>,
  config: OptimizationConfig,
  lockedIds: Set<string>,
  statTargets?: TeamOptimizationResponse['statTargets'][string],
): CandidateBuildOption {
  const slots: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>> = {};
  for (const slot of ALL_SLOTS) {
    const eligible = inventory.bySlot[slot].filter((piece) => {
      if (!piece.isValid || claimedIds.has(piece.instanceId)) return false;
      const owner = piece.normalizedLocation;
      if (config.includeInventoryOnly && owner && owner !== member.characterId) {
        return false;
      }
      if (!config.allowStealingEquipped && owner && owner !== member.characterId) {
        return false;
      }
      if (owner && owner !== member.characterId && lockedIds.has(owner)) {
        return false;
      }
      return true;
    });
    if (eligible.length > 0) {
      const sorted = [...eligible].sort((a, b) => {
        const sA = scorePieceForMember(a, member, statTargets).balanced;
        const sB = scorePieceForMember(b, member, statTargets).balanced;
        if (sB !== sA) return sB - sA;
        if (b.rarity !== a.rarity) return b.rarity - a.rarity;
        if (b.level !== a.level) return b.level - a.level;
        return a.instanceId.localeCompare(b.instanceId);
      });
      slots[slot] = sorted[0];
    } else {
      slots[slot] = null;
    }
  }
  return assembleSlotCombo(member, slots, 'Conflict-Free Fallback');
}

function optionUsesClaimed(opt: CandidateBuildOption, claimedIds: Set<string>): boolean {
  for (const slot of ALL_SLOTS) {
    const piece = opt.slots[slot];
    if (piece && claimedIds.has(piece.instanceId)) return true;
  }
  return false;
}

/**
 * Deterministic carry-first allocation seed: reserves locked members first, then
 * iterates remaining members by descending baseline damage share so supports cannot
 * starve the primary carry of contested ER/Emblem/Crit pieces during beam search.
 */
function buildCarryFirstSeedSelection(params: {
  snapshot: TeamBuildSnapshot;
  pools: Record<string, { builds: CandidateBuildOption[] }>;
  inventory: IndexedArtifactInventory;
  statTargets: TeamOptimizationResponse['statTargets'];
  compiled: Awaited<ReturnType<typeof compileTeamCombatModel>>;
  baselineEval: TeamCombatEvaluation;
  config: OptimizationConfig;
  signal?: AbortSignal;
}): Record<string, CandidateBuildOption> | null {
  const { snapshot, pools, inventory, statTargets, compiled, baselineEval, config, signal } = params;
  const members = snapshot.members;
  const lockedIds = new Set(config.lockEquippedCharacters ?? []);

  const ordered = [...members].sort((a, b) => {
    const aLocked = lockedIds.has(a.characterId) ? 1 : 0;
    const bLocked = lockedIds.has(b.characterId) ? 1 : 0;
    if (aLocked !== bLocked) return bLocked - aLocked;
    const shareA = baselineEval.byCharacter[a.characterId]?.damageSharePct ?? 0;
    const shareB = baselineEval.byCharacter[b.characterId]?.damageSharePct ?? 0;
    if (shareB !== shareA) return shareB - shareA;
    const dpsA = baselineEval.byCharacter[a.characterId]?.dps ?? 0;
    const dpsB = baselineEval.byCharacter[b.characterId]?.dps ?? 0;
    if (dpsB !== dpsA) return dpsB - dpsA;
    return a.characterId.localeCompare(b.characterId);
  });

  const claimedIds = new Set<string>();
  const carryFirstSel: Record<string, CandidateBuildOption> = {};

  for (const member of ordered) {
    throwIfAborted(signal);
    const poolBuilds = pools[member.characterId]?.builds ?? [];
    const disjointBuilds = poolBuilds.filter((opt) => !optionUsesClaimed(opt, claimedIds));
    const hasFullDisjointBuild = disjointBuilds.some(
      (opt) => ALL_SLOTS.filter((slot) => Boolean(opt.slots[slot])).length === ALL_SLOTS.length,
    );
    const candidates = [...disjointBuilds];
    if (!lockedIds.has(member.characterId) && (!hasFullDisjointBuild || candidates.length === 0)) {
      candidates.push(
        buildDisjointFallbackOption(
          member,
          inventory,
          claimedIds,
          config,
          lockedIds,
          statTargets[member.characterId],
        ),
      );
    }

    let bestOpt = candidates[0];
    if (candidates.length > 1) {
      let bestScore = -Infinity;
      for (const opt of candidates) {
        const trialSel = { ...carryFirstSel, [member.characterId]: opt };
        const ev = compiled.evaluate(selectionToOverrides(trialSel), config.erSafetyMarginPct);
        const allocs = buildAllocationsFromSelection(snapshot, trialSel);
        const score = scoreTeamEvaluation({
          objective: config.objective,
          evaluation: ev,
          baselineEvaluation: baselineEval,
          allocations: allocs,
          team: snapshot,
        }).totalScore;
        if (score > bestScore) {
          bestScore = score;
          bestOpt = opt;
        }
      }
    }

    carryFirstSel[member.characterId] = bestOpt;
    for (const slot of ALL_SLOTS) {
      const piece = bestOpt.slots[slot];
      if (piece) claimedIds.add(piece.instanceId);
    }
  }

  return selectionHasDuplicateInstances(members, carryFirstSel) ? null : carryFirstSel;
}

function summarizeCandidate(
  id: string,
  label: string,
  objective: OptimizationConfig['objective'],
  team: TeamBuildSnapshot,
  selection: Record<string, CandidateBuildOption>,
  evaluation: TeamCombatEvaluation,
  baselineEval: TeamCombatEvaluation,
): CandidateSolutionSummary {
  const allocations = buildAllocationsFromSelection(team, selection);
  const objectiveScore = scoreTeamEvaluation({
    objective,
    evaluation,
    baselineEvaluation: baselineEval,
    allocations,
    team,
  });
  const totalSwaps = Object.values(allocations).reduce((s, a) => s + a.swapCountFromCurrent, 0);
  const baseTheo = Math.max(1, baselineEval.theoreticalDps);
  const basePrac = Math.max(1, baselineEval.practicalDps);

  const reasons: string[] = [objectiveScore.tradeOffSummary];
  if (evaluation.energy.allSufficient) {
    reasons.push('All 4 teammates meet rotation ER requirements safely.');
  } else {
    reasons.push(`Warning: ER shortfall on ${evaluation.energy.deficitCharacterIds.join(', ')}.`);
  }

  return {
    id,
    label,
    objective,
    allocations,
    evaluation,
    objectiveScore,
    dpsGainPct: Math.round(((evaluation.theoreticalDps - baseTheo) / baseTheo) * 1000) / 10,
    practicalDpsGainPct: Math.round(((evaluation.practicalDps - basePrac) / basePrac) * 1000) / 10,
    totalSwaps,
    reasons,
  };
}

function buildBlockedEvaluationContext(
  snapshot: TeamBuildSnapshot,
  scenario: CombatScenarioConfig,
  objective: OptimizationConfig['objective'],
  executionContext?: TeamOptimizationRequest['executionContext'],
) {
  const durationSec = scenario.rotationDurationOverrideSec ?? 20;
  const messages = snapshot.violations.map((v) => v.message);
  const evaluation: TeamCombatEvaluation = {
    totalRotationDamage: 0,
    theoreticalDps: 0,
    practicalDps: 0,
    effectiveRotationDurationSec: durationSec,
    rotationSummary: 'Blocked due to invalid team composition.',
    synthesizedRotation: {
      steps: [],
      totalCycleTime: durationSec,
      summaryString: 'Blocked due to invalid team composition.',
      warnings: messages,
    },
    byCharacter: {},
    reactionTotals: { Vaporize: 0, Melt: 0, Quicken: 0, Hyperbloom: 0, Swirl: 0 },
    buffUptimes: [],
    energy: {
      byCharacter: {},
      allSufficient: false,
      deficitCharacterIds: snapshot.members.map((m) => m.characterId),
      totalFavoniusProcsPerRotation: 0,
      confidence: 'approximation',
    },
    rotationReliabilityScore: 0,
    comfortScore: 0,
    confidence: 'approximation',
    unsupportedMechanics: messages,
  };
  const emptySelection = Object.fromEntries(
    snapshot.members.map((m) => [
      m.characterId,
      {
        label: 'Blocked Team Configuration',
        slots: m.artifacts,
        active2pcSets: m.active2pcSets,
        active4pcSets: m.active4pcSets,
        erSumPct: 100,
        scoreHint: 0,
      },
    ]),
  );
  const recommended = summarizeCandidate(
    'blocked',
    'Invalid Team Configuration',
    objective,
    snapshot,
    emptySelection,
    evaluation,
    evaluation,
  );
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
    ],
    executionContext,
  });
  return { evaluation, recommended, reliability };
}

/**
 * Evaluates a resolved team snapshot once (used for instant baseline display before
 * running full multi-character optimization).
 */
export async function evaluateTeamBuildSnapshot(
  request: TeamOptimizationRequest,
): Promise<TeamBuildEvaluationResponse> {
  const inventory: IndexedArtifactInventory = indexArtifactInventory(request.rawArtifacts);
  const snapshot = resolveTeamBuilds(request.team, {
    profiles: request.profiles,
    ownedWeapons: request.ownedWeapons,
    inventory,
  });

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

  if (snapshot.hasBlockingErrors) {
    const blocked = buildBlockedEvaluationContext(
      snapshot,
      scenario,
      config.objective,
      request.executionContext,
    );
    return {
      snapshot,
      evaluation: blocked.evaluation,
      statTargets: {},
      reliability: blocked.reliability,
    };
  }

  const compiled = await compileTeamCombatModel(snapshot, scenario, {
    erSafetyMarginPct: config.erSafetyMarginPct,
  });
  const evaluation = compiled.evaluate(undefined, config.erSafetyMarginPct);
  const statTargets = await computeTeamStatTargets(snapshot, scenario, compiled, evaluation);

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
    ],
    executionContext: request.executionContext,
  });

  return {
    snapshot,
    evaluation,
    statTargets,
    reliability,
  };
}

/**
 * Joint 4-character artifact optimizer (`exhaustive` for small spaces, deterministic
 * `beam_coordinate` search for larger accounts) enforcing zero duplicate artifact instances,
 * hard ER gates under Balanced/Comfortable/Resin Efficiency modes, and AbortSignal cancellation.
 */
export async function optimizeTeamArtifacts(
  request: TeamOptimizationRequest,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: JointOptimizationProgress) => void;
  },
): Promise<TeamOptimizationResponse> {
  const startMs = Date.now();
  throwIfAborted(options?.signal);
  options?.onProgress?.({
    phase: 'preparing',
    completedEvaluations: 0,
    estimatedTotal: 1,
    bestPracticalDps: 0,
  });

  const inventory: IndexedArtifactInventory = indexArtifactInventory(request.rawArtifacts);
  const snapshot = resolveTeamBuilds(request.team, {
    profiles: request.profiles,
    ownedWeapons: request.ownedWeapons,
    inventory,
  });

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

  if (snapshot.hasBlockingErrors) {
    const blocked = buildBlockedEvaluationContext(
      snapshot,
      scenario,
      config.objective,
      request.executionContext,
    );
    return {
      snapshot,
      baseline: blocked.evaluation,
      statTargets: {},
      recommended: blocked.recommended,
      alternatives: [],
      resinRoi: {
        perCharacter: [],
        sharedDomains: [],
        rankedUpgrades: [],
        shouldStopFarmingTeam: true,
        stopFarmingSummary: snapshot.violations.map((v) => v.message).join(' '),
        costAssumptionsDisclaimer: 'Blocked until team validation errors are resolved.',
      },
      searchMetadata: {
        mode: 'exhaustive',
        evaluatedCount: 0,
        totalPrunedCandidates: 0,
        truncated: false,
        elapsedMs: Date.now() - startMs,
      },
      reliability: blocked.reliability,
    };
  }

  const compiled = await compileTeamCombatModel(snapshot, scenario, {
    erSafetyMarginPct: config.erSafetyMarginPct,
  });
  throwIfAborted(options?.signal);

  const baselineEval = compiled.evaluate(undefined, config.erSafetyMarginPct);
  const statTargets = await computeTeamStatTargets(snapshot, scenario, compiled, baselineEval);
  throwIfAborted(options?.signal);

  const pools = generateTeamCandidatePools(snapshot, inventory, statTargets, config);
  const totalPrunedCandidates = Object.values(pools).reduce((sum, p) => sum + p.prunedCount, 0);

  const members = snapshot.members;
  const cartesianSize = members.reduce(
    (acc, m) => acc * Math.max(1, pools[m.characterId]?.builds.length ?? 1),
    1,
  );
  const mode: 'exhaustive' | 'beam_coordinate' = cartesianSize <= 256 ? 'exhaustive' : 'beam_coordinate';

  // Build baseline selection (build index 0 = current equipped)
  const baselineSelection: Record<string, CandidateBuildOption> = {};
  for (const m of members) {
    baselineSelection[m.characterId] = pools[m.characterId].builds[0];
  }

  let bestPrimary = summarizeCandidate(
    'baseline',
    'Current Build',
    config.objective,
    snapshot,
    baselineSelection,
    baselineEval,
    baselineEval,
  );
  let bestMaxDamage = summarizeCandidate(
    'max_dmg',
    'Max Theoretical Damage',
    'max_damage',
    snapshot,
    baselineSelection,
    baselineEval,
    baselineEval,
  );
  let bestComfort = summarizeCandidate(
    'comfortable',
    'Maximum Comfort & ER Margin',
    'comfortable',
    snapshot,
    baselineSelection,
    baselineEval,
    baselineEval,
  );

  const baselineSig = selectionSignature(members, baselineSelection);
  const summaryBySig = new Map<string, CandidateSolutionSummary>([[baselineSig, bestPrimary]]);
  let evaluatedCount = 1;
  let truncated = false;

  const evalAndRecord = (
    selection: Record<string, CandidateBuildOption>,
    labelPrefix: string,
  ): CandidateSolutionSummary | null => {
    if (selectionHasDuplicateInstances(members, selection)) return null;
    const sig = selectionSignature(members, selection);
    const existing = summaryBySig.get(sig);
    if (existing) return existing;

    const ev = compiled.evaluate(selectionToOverrides(selection), config.erSafetyMarginPct);
    evaluatedCount++;

    const primaryCand = summarizeCandidate(
      `cand_${evaluatedCount}`,
      labelPrefix,
      config.objective,
      snapshot,
      selection,
      ev,
      baselineEval,
    );
    summaryBySig.set(sig, primaryCand);
    if (primaryCand.objectiveScore.totalScore > bestPrimary.objectiveScore.totalScore) {
      bestPrimary = primaryCand;
    }

    const dmgCand = summarizeCandidate(
      `dmg_${evaluatedCount}`,
      'Max Theoretical DPS Variant',
      'max_damage',
      snapshot,
      selection,
      ev,
      baselineEval,
    );
    if (dmgCand.objectiveScore.totalScore > bestMaxDamage.objectiveScore.totalScore) {
      bestMaxDamage = dmgCand;
    }

    const comfCand = summarizeCandidate(
      `comf_${evaluatedCount}`,
      'High ER & Comfort Variant',
      'comfortable',
      snapshot,
      selection,
      ev,
      baselineEval,
    );
    if (comfCand.objectiveScore.totalScore > bestComfort.objectiveScore.totalScore) {
      bestComfort = comfCand;
    }
    return primaryCand;
  };

  if (mode === 'exhaustive') {
    const lists = members.map((m) => pools[m.characterId].builds);
    const currentSel: Record<string, CandidateBuildOption> = {};
    const enumerate = async (depth: number) => {
      throwIfAborted(options?.signal);
      if (Date.now() - startMs > config.timeBudgetMs) {
        truncated = true;
        return;
      }
      if (depth === members.length) {
        evalAndRecord({ ...currentSel }, `Recommended (${config.objective})`);
        if (evaluatedCount % 25 === 0) {
          options?.onProgress?.({
            phase: 'searching',
            completedEvaluations: evaluatedCount,
            estimatedTotal: cartesianSize,
            bestPracticalDps: bestPrimary.evaluation.practicalDps,
          });
          await yieldToEventLoop();
        }
        return;
      }
      const m = members[depth];
      for (const build of lists[depth]) {
        currentSel[m.characterId] = build;
        await enumerate(depth + 1);
        if (truncated) return;
      }
    };
    await enumerate(0);
  } else {
    // Deterministic Beam + Coordinate Refinement (seeded with baseline + carry-first allocation)
    const beamSelections: Record<string, CandidateBuildOption>[] = [{ ...baselineSelection }];
    const carryFirstSeed = buildCarryFirstSeedSelection({
      snapshot,
      pools,
      inventory,
      statTargets,
      compiled,
      baselineEval,
      config,
      signal: options?.signal,
    });
    if (carryFirstSeed) {
      evalAndRecord(carryFirstSeed, `Recommended (${config.objective})`);
      const carryFirstSig = selectionSignature(members, carryFirstSeed);
      if (carryFirstSig !== baselineSig) {
        beamSelections.push(carryFirstSeed);
      }
    }
    let activeBeam = beamSelections;
    const BEAM_WIDTH = 6;

    for (let pass = 0; pass < 2; pass++) {
      for (const m of members) {
        throwIfAborted(options?.signal);
        if (Date.now() - startMs > config.timeBudgetMs) {
          truncated = true;
          break;
        }
        const candidatesForMember = pools[m.characterId].builds;
        const expandedBySig = new Map<string, { sel: Record<string, CandidateBuildOption>; score: number }>();

        for (const baseSel of activeBeam) {
          for (const opt of candidatesForMember) {
            const nextSel = { ...baseSel, [m.characterId]: opt };
            const cand = evalAndRecord(nextSel, `Recommended (${config.objective})`);
            if (!cand) continue;
            const sig = selectionSignature(members, nextSel);
            if (!expandedBySig.has(sig)) {
              expandedBySig.set(sig, {
                sel: nextSel,
                score: cand.objectiveScore.totalScore,
              });
            }
          }
        }
        const expanded = Array.from(expandedBySig.values()).sort((a, b) => b.score - a.score);
        if (expanded.length > 0) {
          activeBeam = expanded.slice(0, BEAM_WIDTH).map((e) => e.sel);
        }
        options?.onProgress?.({
          phase: 'searching',
          completedEvaluations: evaluatedCount,
          estimatedTotal: Math.max(evaluatedCount, 120),
          bestPracticalDps: bestPrimary.evaluation.practicalDps,
        });
        await yieldToEventLoop();
      }
      if (truncated) break;
    }
  }

  throwIfAborted(options?.signal);
  options?.onProgress?.({
    phase: 'finalizing',
    completedEvaluations: evaluatedCount,
    estimatedTotal: evaluatedCount,
    bestPracticalDps: bestPrimary.evaluation.practicalDps,
  });

  // Collect distinct non-duplicate alternatives (Max Damage, Comfort, Baseline)
  const alternatives: CandidateSolutionSummary[] = [];
  const primarySig = selectionSignature(
    members,
    Object.fromEntries(
      members.map((m) => [
        m.characterId,
        {
          label: 'p',
          slots: bestPrimary.allocations[m.characterId].slots,
          active2pcSets: bestPrimary.allocations[m.characterId].active2pcSets,
          active4pcSets: bestPrimary.allocations[m.characterId].active4pcSets,
          erSumPct: 100,
          scoreHint: 0,
        },
      ]),
    ),
  );
  const altIds = new Set<string>([primarySig]);
  const maybePushAlt = (cand: CandidateSolutionSummary) => {
    const sig = members
      .map((m) => ALL_SLOTS.map((s) => cand.allocations[m.characterId].slots[s]?.instanceId ?? '_').join('.'))
      .join('|');
    if (!altIds.has(sig)) {
      altIds.add(sig);
      alternatives.push(cand);
    }
  };
  maybePushAlt(bestMaxDamage);
  maybePushAlt(bestComfort);

  const resinRoi = evaluateTeamResinRoi({
    team: snapshot,
    evaluation: bestPrimary.evaluation,
    statTargets,
    allocations: bestPrimary.allocations,
  });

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
    ],
    executionContext: request.executionContext,
  });

  return {
    snapshot,
    baseline: baselineEval,
    statTargets,
    recommended: {
      ...bestPrimary,
      label: `Recommended (${config.objective.replace(/_/g, ' ')})`,
    },
    alternatives,
    resinRoi,
    searchMetadata: {
      mode,
      evaluatedCount,
      totalPrunedCandidates,
      truncated,
      elapsedMs: Date.now() - startMs,
    },
    reliability,
  };
}
