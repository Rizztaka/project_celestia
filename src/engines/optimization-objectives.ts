import type { ArtifactSlot } from '../types/genshin';
import type {
  CharacterArtifactAllocation,
  HardConstraintViolation,
  ObjectiveScoreResult,
  OptimizationObjective,
  TeamBuildSnapshot,
  TeamCombatEvaluation,
} from '../types/team-optimizer';

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

/**
 * Evaluates a candidate 4-character build solution under the requested optimization
 * objective (`balanced` default $S_B = 0.55D + 0.25R + 0.15B + 0.05A$), enforcing
 * hard ER/slot/uniqueness gates.
 */
export function scoreTeamEvaluation(params: {
  objective: OptimizationObjective;
  evaluation: TeamCombatEvaluation;
  baselineEvaluation: TeamCombatEvaluation;
  allocations: Record<string, CharacterArtifactAllocation>;
  team: TeamBuildSnapshot;
}): ObjectiveScoreResult {
  const { objective, evaluation, baselineEvaluation, allocations, team } = params;
  const failedHardGates: HardConstraintViolation[] = [];

  // Hard Gate 1: Unique Artifact Instance Ownership
  const seenInstances = new Map<string, string>();
  for (const [charId, alloc] of Object.entries(allocations)) {
    for (const slot of ALL_SLOTS) {
      const p = alloc.slots[slot];
      if (!p) continue;
      if (p.slotKey !== slot) {
        failedHardGates.push({
          code: 'INVALID_ARTIFACT_SLOT',
          severity: 'error',
          characterId: charId,
          instanceId: p.instanceId,
          message: `Slot mismatch: ${p.slotKey} in ${slot}.`,
        });
      }
      const prevOwner = seenInstances.get(p.instanceId);
      if (prevOwner && prevOwner !== charId) {
        failedHardGates.push({
          code: 'DUPLICATE_ARTIFACT_INSTANCE',
          severity: 'error',
          characterId: charId,
          instanceId: p.instanceId,
          message: `Artifact "${p.instanceId}" doubly assigned to ${prevOwner} and ${charId}.`,
        });
      } else {
        seenInstances.set(p.instanceId, charId);
      }
    }
  }

  // Hard Gate 2: Party ER Sufficiency (strict for Balanced / Comfortable / Resin Efficiency)
  if (!evaluation.energy.allSufficient) {
    for (const deficitId of evaluation.energy.deficitCharacterIds) {
      const e = evaluation.energy.byCharacter[deficitId];
      failedHardGates.push({
        code: 'ER_DEFICIT',
        severity: objective === 'max_damage' ? 'warning' : 'error',
        characterId: deficitId,
        message: e
          ? `${deficitId} has ${e.equippedErPct.toFixed(1)}% ER vs ${e.requiredErPct.toFixed(1)}% required.`
          : `${deficitId} misses party ER requirements.`,
      });
    }
  }

  const feasible = !failedHardGates.some((g) => g.severity === 'error');

  // Normalized component scores in [0, 1] scale
  const basePractical = Math.max(1, baselineEvaluation.practicalDps);
  const relDpsRatio = evaluation.practicalDps / basePractical;
  const rawDamageMetric =
    objective === 'max_damage'
      ? evaluation.theoreticalDps / Math.max(1, baselineEvaluation.theoreticalDps)
      : relDpsRatio;
  const safeRawDamage = Math.max(0, rawDamageMetric);
  const damageD = safeRawDamage / (safeRawDamage + 1);

  const reliabilityR = Math.max(
    0,
    Math.min(1, (evaluation.rotationReliabilityScore * 0.65 + evaluation.comfortScore * 0.35) / 100),
  );

  // Build quality B: CRIT/stat balance + complete 4pc/2pc set utilization
  let setScoreSum = 0;
  let totalSwaps = 0;
  let borrowedCount = 0;
  for (const m of team.members) {
    const alloc = allocations[m.characterId];
    if (alloc) {
      setScoreSum += alloc.active4pcSets.length > 0 ? 1 : alloc.active2pcSets.length >= 2 ? 0.8 : 0.45;
      totalSwaps += alloc.swapCountFromCurrent;
      borrowedCount += alloc.borrowedFromTeammates.length;
    }
  }
  const buildB = Math.max(0, Math.min(1, setScoreSum / Math.max(1, team.members.length)));

  // Account disruption A: 1.0 when keeping equipped items intact, lower when stealing/swapping heavily
  const accountA = Math.max(0, Math.min(1, 1 - totalSwaps * 0.035 - borrowedCount * 0.06));

  let rawScore: number;
  if (objective === 'balanced') {
    rawScore = 0.55 * damageD + 0.25 * reliabilityR + 0.15 * buildB + 0.05 * accountA;
  } else if (objective === 'max_damage') {
    rawScore = 0.85 * damageD + 0.08 * reliabilityR + 0.05 * buildB + 0.02 * accountA;
  } else if (objective === 'comfortable') {
    rawScore = 0.35 * damageD + 0.45 * reliabilityR + 0.1 * buildB + 0.1 * accountA;
  } else {
    // resin_efficiency
    rawScore = 0.42 * damageD + 0.28 * reliabilityR + 0.15 * buildB + 0.15 * accountA;
  }

  if (!feasible && objective !== 'max_damage') {
    rawScore -= 0.45;
  }

  const totalScore = Math.round(rawScore * 1000) / 10;
  const sacrifices: string[] = [];
  if (!evaluation.energy.allSufficient) {
    sacrifices.push(`ER deficit on ${evaluation.energy.deficitCharacterIds.join(', ')}.`);
  }
  if (borrowedCount > 0) {
    sacrifices.push(`Reassigns ${borrowedCount} artifact(s) from other characters.`);
  }

  const dpsDeltaPct = Math.round(((evaluation.practicalDps - baselineEvaluation.practicalDps) / basePractical) * 1000) / 10;
  const tradeOffSummary =
    dpsDeltaPct >= 0
      ? `+${dpsDeltaPct}% practical team DPS with ${totalSwaps} swap(s) (${evaluation.rotationReliabilityScore}/100 ER reliability).`
      : `${dpsDeltaPct}% practical DPS (${totalSwaps} swaps).`;

  return {
    objective,
    totalScore,
    feasible,
    failedHardGates,
    components: {
      damageD: Math.round(damageD * 1000) / 1000,
      reliabilityR: Math.round(reliabilityR * 1000) / 1000,
      buildB: Math.round(buildB * 1000) / 1000,
      accountA: Math.round(accountA * 1000) / 1000,
    },
    tradeOffSummary,
    sacrifices,
  };
}
