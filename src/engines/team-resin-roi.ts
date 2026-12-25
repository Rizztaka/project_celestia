import type { ArtifactPiece, ArtifactSlot, CharacterStatWeightConfig } from '../types/genshin';
import type {
  CharacterArtifactAllocation,
  CharacterResinRoi,
  CharacterStatTargetReport,
  SharedDomainSynergy,
  TeamBuildSnapshot,
  TeamCombatEvaluation,
  TeamResinRoiReport,
} from '../types/team-optimizer';
import {
  DOMAIN_PAIRS_REGISTRY,
  getCharacterStatWeights,
  STRONGBOX_SETS_SET,
} from '../data/artifact-weights';
import { calculateSlotUpgradeProbability } from './artifact-probability';
import { normalizeArtifactSetKey } from './artifact-inventory';

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

const STOP_FARMING_ROI_THRESHOLD_PCT_PER_1K_RESIN = 0.85;
const STOP_FARMING_MEDIAN_RUNS_THRESHOLD = 160;

/**
 * Formats expected Resin farming days cleanly without redundant ranges (`"1 day"`, `"2 days"`, `"2–5 days"`).
 */
export function formatResinDaysRange(lowDays: number, highDays: number): string {
  const safeLow = Math.max(1, Math.round(lowDays));
  const safeHigh = Math.max(safeLow, Math.round(highDays));
  if (safeLow === safeHigh) {
    return `${safeLow} ${safeLow === 1 ? 'day' : 'days'}`;
  }
  return `${safeLow}–${safeHigh} days`;
}

/**
 * Computes data-driven marginal utility leverage for a party member from the
 * actual active buffs & enemy debuffs they supply to teammates in `evaluation.buffUptimes`,
 * eliminating hardcoded character allowlists.
 */
export function computeSupportUtilityLeveragePct(
  charId: string,
  team: TeamBuildSnapshot,
  evaluation: TeamCombatEvaluation,
): number {
  const ownSharePct = evaluation.byCharacter[charId]?.damageSharePct ?? 25;
  const teammateIds = team.members.map((m) => m.characterId).filter((id) => id !== charId);

  let contributedLeverage = 0;
  for (const buff of evaluation.buffUptimes) {
    if (buff.sourceCharacterId !== charId) continue;

    const isEnemyDebuff =
      buff.effectType === 'resShred_' ||
      buff.effectType === 'defReduction_';
    const affectedIds = isEnemyDebuff
      ? teammateIds
      : buff.recipients.filter((id) => id !== charId);
    if (affectedIds.length === 0) continue;

    const affectedSharePct = affectedIds.reduce(
      (sum, id) => sum + (evaluation.byCharacter[id]?.damageSharePct ?? 0),
      0,
    );
    if (affectedSharePct <= 0) continue;

    const mag = Math.max(0, buff.magnitude);
    let potencyPerRecipient = 0;
    switch (buff.effectType) {
      case 'resShred_':
      case 'defReduction_':
        potencyPerRecipient = Math.min(0.45, mag * 0.0055);
        break;
      case 'dmgBonus_':
      case 'normal_dmg_':
      case 'charged_dmg_':
      case 'plunge_dmg_':
      case 'skill_dmg_':
      case 'burst_dmg_':
      case 'reaction_dmg_':
        potencyPerRecipient = Math.min(0.35, mag * 0.004);
        break;
      case 'atk_':
      case 'hp_':
      case 'def_':
      case 'critDMG_':
        potencyPerRecipient = Math.min(0.28, mag * 0.003);
        break;
      case 'critRate_':
        potencyPerRecipient = Math.min(0.32, mag * 0.005);
        break;
      case 'atk':
        potencyPerRecipient = Math.min(0.32, mag * 0.00018);
        break;
      case 'eleMas':
        potencyPerRecipient = Math.min(0.25, mag * 0.0006);
        break;
      case 'flatDamageAdd':
        potencyPerRecipient = Math.min(0.2, mag * 0.0001);
        break;
      default:
        break;
    }

    contributedLeverage += potencyPerRecipient * buff.uptimeRatio * affectedSharePct;
  }

  return Math.round(Math.max(ownSharePct, Math.min(40, contributedLeverage)) * 10) / 10;
}

/**
 * Evaluates expected team-level DPS gain per 1,000 Resin across all 4 party members,
 * surfaces shared-domain multi-character farming synergies, Strongbox / Elixir / Dust
 * recommendations, and objective stopping criteria.
 */
export function evaluateTeamResinRoi(params: {
  team: TeamBuildSnapshot;
  evaluation: TeamCombatEvaluation;
  statTargets: Record<string, CharacterStatTargetReport>;
  allocations?: Record<string, CharacterArtifactAllocation>;
  options?: {
    dailyResin?: number;
    includeStrongboxRecycling?: boolean;
    stygianOutbreakActive?: boolean;
  };
}): TeamResinRoiReport {
  const { team, evaluation, statTargets, allocations, options } = params;
  const dailyResin = Math.max(20, options?.dailyResin ?? 180);
  const perCharacterRaw: CharacterResinRoi[] = [];
  const rankedUpgrades: TeamResinRoiReport['rankedUpgrades'] = [];
  const primarySetByChar = new Map<string, string>();
  const charRoiById = new Map<string, CharacterResinRoi>();

  for (const member of team.members) {
    const charId = member.characterId;
    const combat = evaluation.byCharacter[charId];
    const energy = evaluation.energy.byCharacter[charId];
    const targets = statTargets[charId];
    const baseWeights = getCharacterStatWeights(charId);

    const effectiveSlots = allocations?.[charId]?.slots ?? member.artifacts;
    const active4pc = allocations?.[charId]?.active4pcSets ?? member.active4pcSets;
    const targetSetList = baseWeights.targetSets ?? [];
    const targetSet = active4pc[0] ?? targetSetList[0] ?? "Gladiator's Finale";
    primarySetByChar.set(charId, targetSet);

    // Adjust weights dynamically for team ER / buffer context
    const adjustedWeights: CharacterStatWeightConfig = {
      ...baseWeights,
      statWeights: { ...baseWeights.statWeights },
      erRequirement: energy?.requiredErPct ?? baseWeights.erRequirement,
      targetSets: [targetSet, ...targetSetList.filter((s) => s !== targetSet)],
    };
    if (energy && !energy.isSufficient) {
      adjustedWeights.statWeights.enerRech_ = Math.max(
        1.0,
        (adjustedWeights.statWeights.enerRech_ ?? 0.6) + 0.35,
      );
    }

    // Marginal team impact weight: DPS share OR data-driven support/buffer utility leverage
    const sharePct = combat?.damageSharePct ?? 25;
    const utilityLeverage = computeSupportUtilityLeveragePct(charId, team, evaluation);

    let bestSlot: ArtifactSlot | null = null;
    let bestSlotGainScore = -1;
    let bestUpgradeProb = 0;
    let bestMedianRuns: number | null = null;
    let bestMeanRuns: number | null = null;
    let bestStatus: 'High ROI' | 'Diminishing Returns' | 'Near Ceiling' = 'Near Ceiling';
    let bestRecText = '';
    let incompleteSlots = 0;

    for (const slot of ALL_SLOTS) {
      const piece = (effectiveSlots[slot] ?? null) as ArtifactPiece | null;
      if (!piece || piece.rarity < 5 || piece.level < 16) {
        incompleteSlots++;
      }
      const isOffPiece = piece ? normalizeArtifactSetKey(piece.setKey) !== targetSet : false;
      const prob = calculateSlotUpgradeProbability(slot, piece, adjustedWeights, isOffPiece, {
        dailyResin,
        includeStrongboxRecycling: options?.includeStrongboxRecycling ?? true,
        stygianOutbreakActive: options?.stygianOutbreakActive ?? false,
      });

      const slotTeamGainScore =
        prob.upgradeProbabilityPerRun * (prob.status === 'High ROI' ? 1.35 : 0.75) *
        (slot === 'sands' || slot === 'goblet' || slot === 'circlet' ? 1.2 : 0.85);

      if (bestSlot === null || slotTeamGainScore > bestSlotGainScore) {
        bestSlot = slot;
        bestSlotGainScore = slotTeamGainScore;
        bestUpgradeProb = prob.upgradeProbabilityPerRun;
        bestMedianRuns = prob.medianRunsForUpgrade ?? null;
        bestMeanRuns = prob.meanExpectedRuns ?? null;
        bestStatus = prob.status;
        bestRecText = prob.recommendation;
      }
    }

    // Expected team DPS% gain per 1,000 Resin (50 runs)
    const maxMarginalRollPct = Math.max(
      0.5,
      ...(targets?.targets ?? []).map((t) => Math.max(0, t.marginalTeamDpsPerRollPct)),
    );
    const runsPer1k = 50;
    const pUpgradeWithin1k = 1 - Math.pow(1 - Math.max(0.0001, bestUpgradeProb), runsPer1k);
    const expectedGainPer1k =
      Math.round(
        pUpgradeWithin1k *
          maxMarginalRollPct *
          (utilityLeverage / 22) *
          (incompleteSlots > 0 ? 2.4 : 1.0) *
          100,
      ) / 100;

    // Guaranteed / low-RNG progression checks (Character/Weapon/Talent gaps before artifact RNG)
    if (member.level < 80 || member.talents.burst < 8) {
      rankedUpgrades.push({
        rank: 0,
        characterId: charId,
        category: 'guaranteed',
        title: `Ascend/Level ${member.name} & Key Talents (${member.talents.skill}/${member.talents.burst})`,
        expectedTeamDpsGainPct: 4.5,
        expectedResinCost: 480,
        isGuaranteed: true,
        rationale: 'Guaranteed character/weapon/talent progression delivers higher ROI than artifact domain RNG.',
      });
    }

    if (energy && !energy.isSufficient) {
      rankedUpgrades.push({
        rank: 0,
        characterId: charId,
        category: 'er_threshold',
        title: `Meet ${member.name} ER Threshold (${energy.requiredErPct.toFixed(0)}%)`,
        expectedTeamDpsGainPct: Math.round((1 - energy.burstUptimeFactor) * utilityLeverage * 10) / 10,
        expectedResinCost: (bestMedianRuns ?? 12) * 20,
        isGuaranteed: false,
        rationale: `${member.name} currently misses Burst consistency (${energy.equippedErPct.toFixed(0)}% vs ${energy.requiredErPct.toFixed(0)}%).`,
      });
    }

    let recommendedAction: CharacterResinRoi['recommendedAction'];
    const reasons: string[] = [];

    if (member.level < 80 || !member.weapon || (member.weapon.level ?? 90) < 80) {
      recommendedAction = 'GUARANTEED_UPGRADE';
      reasons.push('Complete guaranteed level/weapon/talent upgrades before spending Resin on artifact RNG.');
    } else if (
      bestStatus === 'Near Ceiling' ||
      (expectedGainPer1k < STOP_FARMING_ROI_THRESHOLD_PCT_PER_1K_RESIN &&
        (bestMedianRuns ?? 999) >= STOP_FARMING_MEDIAN_RUNS_THRESHOLD &&
        (energy?.isSufficient ?? true))
    ) {
      recommendedAction = 'STOP';
      reasons.push(
        `Weakest slot (${bestSlot}) needs ~${bestMedianRuns ?? 180} median runs (<${STOP_FARMING_ROI_THRESHOLD_PCT_PER_1K_RESIN}% team DPS per 1,000 Resin). Stop farming here.`,
      );
    } else if (bestSlot === 'goblet' && (bestMedianRuns ?? 0) > 120) {
      recommendedAction = 'USE_ELIXIR';
      reasons.push(`On-set ${bestSlot} with target main stat has steep RNG (~${bestMedianRuns} runs); prioritize Sanctifying Elixir.`);
    } else if (incompleteSlots === 0 && bestStatus === 'Diminishing Returns' && (bestMedianRuns ?? 0) > 70) {
      recommendedAction = STRONGBOX_SETS_SET.has(targetSet) ? 'STRONGBOX_ONLY' : 'USE_DUST';
      reasons.push(
        STRONGBOX_SETS_SET.has(targetSet)
          ? `Dump trash 5★ fodder into ${targetSet} Strongbox while spending daily Resin elsewhere.`
          : `Use Dust of Enlightenment to reroll promising 4-liner pieces on ${bestSlot}.`,
      );
    } else {
      recommendedAction = 'FARM_DOMAIN';
      reasons.push(bestRecText || `Weakest slot (${bestSlot}) still offers practical team DPS upgrades.`);
    }

    const runsPerDay = dailyResin / 20;
    const lowDays = bestMedianRuns ? Math.max(1, Math.round(bestMedianRuns / runsPerDay)) : 1;
    const highDays = bestMeanRuns ? Math.max(lowDays, Math.round(bestMeanRuns / runsPerDay)) : lowDays + 7;

    const roiEntry: CharacterResinRoi = {
      characterId: charId,
      characterName: member.name,
      currentTeamDpsContributionPct: Math.round(sharePct * 10) / 10,
      expectedTeamDpsGainPer1kResinPct: expectedGainPer1k,
      priorityRank: 0,
      primaryTargetSet: targetSet,
      recommendedAction,
      weakestSlot: bestSlot,
      expectedMedianRuns: bestMedianRuns,
      expectedMeanRuns: bestMeanRuns,
      expectedResinDaysRange:
        recommendedAction === 'STOP' ? 'Done (Stop Farming)' : formatResinDaysRange(lowDays, highDays),
      reasons,
    };

    perCharacterRaw.push(roiEntry);
    charRoiById.set(charId, roiEntry);

    if (recommendedAction !== 'STOP') {
      rankedUpgrades.push({
        rank: 0,
        characterId: charId,
        category: incompleteSlots > 0 ? 'main_stat' : active4pc.length === 0 ? 'set_bonus' : 'substat',
        title: `Upgrade ${member.name} ${bestSlot ?? 'artifact'} (${targetSet})`,
        expectedTeamDpsGainPct: expectedGainPer1k,
        expectedResinCost: (bestMedianRuns ?? 20) * 20,
        isGuaranteed: false,
        rationale: reasons[0] ?? 'Incremental artifact upgrade.',
      });
    }
  }

  // Sort characters by priority ROI descending
  perCharacterRaw.sort(
    (a, b) => b.expectedTeamDpsGainPer1kResinPct - a.expectedTeamDpsGainPer1kResinPct,
  );
  perCharacterRaw.forEach((c, idx) => {
    c.priorityRank = idx + 1;
  });

  // Sort & rank upgrades
  rankedUpgrades.sort((a, b) => {
    if (a.isGuaranteed !== b.isGuaranteed) return a.isGuaranteed ? -1 : 1;
    return b.expectedTeamDpsGainPct - a.expectedTeamDpsGainPct;
  });
  rankedUpgrades.forEach((u, idx) => {
    u.rank = idx + 1;
  });

  // Evaluate Shared Domain Synergy across 2+ party members
  const sharedDomains: SharedDomainSynergy[] = [];
  for (const domain of DOMAIN_PAIRS_REGISTRY) {
    const matchingChars = team.members.filter((m) => {
      const target = primarySetByChar.get(m.characterId);
      const weights = getCharacterStatWeights(m.characterId);
      return (
        (target && domain.sets.includes(target)) ||
        (weights.targetSets ?? []).some((s) => domain.sets.includes(s))
      );
    });
    if (matchingChars.length >= 2) {
      const combinedGain = matchingChars.reduce(
        (acc, m) => acc + (charRoiById.get(m.characterId)?.expectedTeamDpsGainPer1kResinPct ?? 0),
        0,
      );
      const matchingSets = Array.from(
        new Set(matchingChars.map((m) => primarySetByChar.get(m.characterId)!).filter(Boolean)),
      );
      sharedDomains.push({
        domainName: domain.domainName,
        benefitingCharacters: matchingChars.map((m) => m.characterId),
        targetSets: matchingSets,
        combinedTeamDpsGainPer1kResinPct: Math.round(combinedGain * 100) / 100,
        guidance: `High multi-character efficiency: both ${matchingChars.map((m) => m.name).join(' and ')} upgrade inside ${domain.domainName} (${domain.sets.join(' / ')}).`,
      });
    }
  }
  sharedDomains.sort((a, b) => b.combinedTeamDpsGainPer1kResinPct - a.combinedTeamDpsGainPer1kResinPct);

  const shouldStopFarmingTeam =
    evaluation.energy.allSufficient &&
    perCharacterRaw.every(
      (c) =>
        c.recommendedAction === 'STOP' ||
        c.expectedTeamDpsGainPer1kResinPct < STOP_FARMING_ROI_THRESHOLD_PCT_PER_1K_RESIN,
    );

  const stopFarmingSummary = shouldStopFarmingTeam
    ? 'Stop Domain Farming: Energy requirements are met and every party member has reached severe diminishing returns (<0.85% team DPS per 1,000 Resin).'
    : `Focus Resin on ${perCharacterRaw[0]?.characterName ?? 'primary carry'} (${perCharacterRaw[0]?.recommendedAction.replace(/_/g, ' ')}) — expected +${perCharacterRaw[0]?.expectedTeamDpsGainPer1kResinPct.toFixed(2)}% team DPS per 1,000 Resin.`;

  return {
    perCharacter: perCharacterRaw,
    rankedUpgrades: rankedUpgrades.slice(0, 8),
    sharedDomains,
    shouldStopFarmingTeam,
    stopFarmingSummary,
    costAssumptionsDisclaimer: `Assumes ${dailyResin} Resin/day (${(dailyResin / 20).toFixed(0)} runs/day @ 20 Resin/run, 1.065 5★ drops/run at AR45+${options?.includeStrongboxRecycling !== false ? ' + 3:1 Strongbox recycling' : ''}). RNG ranges report 50% median vs expected mean runs.`,
  };
}
