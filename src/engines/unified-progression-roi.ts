import type { RecommendationReliability } from '../types/genshin';
import type {
  CombatScenarioConfig,
  EffectConfidence,
  IndexedArtifactInventory,
  OptimizationConfig,
  ResolvedCharacterBuild,
  TeamOptimizationRequest,
  TeamResinRoiReport,
} from '../types/team-optimizer';
import {
  DEFAULT_COMBAT_SCENARIO,
  DEFAULT_OPTIMIZATION_CONFIG,
} from '../types/team-optimizer';
import { getEffectsBySource } from '../data/mechanical-effects';
import { getWeaponCoreByKey } from '../data/weapons-core';
import { evaluateEngineBoundaryReliability } from '../services/engine-reliability';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { compileTeamCombatModel } from './team-combat-evaluator';
import { evaluateTeamResinRoi } from './team-resin-roi';
import { computeTeamStatTargets } from './team-stat-targets';

export type ProgressionAxis =
  | 'character_level'
  | 'weapon_level'
  | 'talent_upgrade'
  | 'artifact_farming';

export interface UnifiedProgressionAction {
  id: string;
  rank: number;
  characterId: string;
  characterName: string;
  axis: ProgressionAxis;
  guaranteeType: 'guaranteed' | 'rng';
  label: string;
  plainSummary: string;
  fromState: string;
  toState: string;
  practicalDpsDelta: number;
  practicalDpsDeltaPct: number;
  estimatedResinCost: number;
  teamDpsPctPer1000Resin: number;
  requiresCrown: boolean;
  confidence: EffectConfidence;
  notes: string[];
}

export interface PullWhatIfRecommendation {
  id: string;
  characterId: string;
  characterName: string;
  kind: 'constellation' | 'signature_weapon';
  label: string;
  targetLabel: string;
  practicalDpsDelta: number;
  practicalDpsDeltaPct: number;
  estimatedAveragePulls: number;
  estimatedAveragePrimogems: number;
  confidence: EffectConfidence;
  rationale: string;
}

export interface ExcludedPullWhatIf {
  characterId: string;
  characterName: string;
  kind: 'constellation' | 'signature_weapon';
  label: string;
  reason: string;
}

export interface UnifiedProgressionRoiResponse {
  baselinePracticalDps: number;
  baselineTheoreticalDps: number;
  actions: UnifiedProgressionAction[];
  guaranteedTopPick: UnifiedProgressionAction | null;
  artifactRoiReport: TeamResinRoiReport;
  pullWhatIfs: PullWhatIfRecommendation[];
  excludedPullWhatIfs: ExcludedPullWhatIf[];
  costAssumptionsDisclaimer: string;
  pullCostDisclaimer: string;
  elapsedMs: number;
  reliability: RecommendationReliability;
}

// ── Verified Official Wiki XP/Mora/Drop Resin Baselines (AR55+ WL8) ────────
// Blossom of Revelation: ~122,500 XP / 20 Resin
// Blossom of Wealth:      60,000 Mora / 20 Resin
// Normal World Boss:      ~2.55 drops / 40 Resin
// Talent Book Domain:     ~1.12 Philosophies equiv / 20 Resin
const XP_PER_20_RESIN = 122_500;
const MORA_PER_20_RESIN = 60_000;
const BOSS_DROPS_PER_40_RESIN = 2.55;
const PHIL_BOOKS_PER_20_RESIN = 1.12;

/** Incremental character leveling XP + Mora cost per milestone segment. */
const CHAR_SEGMENT_RESIN = {
  // Exact wiki EXP + Mora totals converted at AR55+ Ley Line rates (rounded to nearest 10 Resin)
  '1_to_60': Math.round(((2_131_725 / XP_PER_20_RESIN + 426_345 / MORA_PER_20_RESIN) * 20) / 10) * 10,
  '60_to_70': Math.round(((1_195_925 / XP_PER_20_RESIN + 239_185 / MORA_PER_20_RESIN) * 20) / 10) * 10,
  '70_to_80': Math.round(((1_611_875 / XP_PER_20_RESIN + 322_375 / MORA_PER_20_RESIN) * 20) / 10) * 10,
  '80_a5_to_a6': Math.round((((20 / BOSS_DROPS_PER_40_RESIN) * 40) + (120_000 / MORA_PER_20_RESIN) * 20) / 10) * 10,
  '80_to_90': Math.round(((3_423_125 / XP_PER_20_RESIN + 684_625 / MORA_PER_20_RESIN) * 20) / 10) * 10,
  'a4_to_a5': Math.round((((12 / BOSS_DROPS_PER_40_RESIN) * 40) + (100_000 / MORA_PER_20_RESIN) * 20) / 10) * 10,
};

/** Exact wiki talent book (Philosophies-equivalent) + Mora costs per single level step. */
const TALENT_STEP_COST: Record<number, { philEquiv: number; mora: number; crown: boolean }> = {
  2: { philEquiv: 0.33, mora: 12_500, crown: false },
  3: { philEquiv: 0.67, mora: 17_500, crown: false },
  4: { philEquiv: 1.33, mora: 25_000, crown: false },
  5: { philEquiv: 2.0, mora: 30_000, crown: false },
  6: { philEquiv: 3.0, mora: 37_500, crown: false },
  7: { philEquiv: 4.0, mora: 120_000, crown: false },
  8: { philEquiv: 6.0, mora: 260_000, crown: false },
  9: { philEquiv: 12.0, mora: 450_000, crown: false },
  10: { philEquiv: 16.0, mora: 700_000, crown: true },
};

function estimateCharacterLevelResin(
  fromLvl: number,
  fromAsc: number,
  toLvl: number,
  toAsc: number,
): number {
  let resin = 0;
  if (fromLvl < 60 && toLvl >= 60) resin += CHAR_SEGMENT_RESIN['1_to_60'];
  if (fromLvl < 70 && toLvl >= 70) resin += CHAR_SEGMENT_RESIN['60_to_70'];
  if (fromLvl < 80 && toLvl >= 80) resin += CHAR_SEGMENT_RESIN['70_to_80'] + (fromAsc < 5 ? CHAR_SEGMENT_RESIN.a4_to_a5 : 0);
  if (fromAsc < 6 && toAsc >= 6) resin += CHAR_SEGMENT_RESIN['80_a5_to_a6'];
  if (fromLvl < 90 && toLvl >= 90) resin += CHAR_SEGMENT_RESIN['80_to_90'];
  return Math.max(20, resin);
}

function estimateWeaponLevelResin(rarity: number, fromLvl: number, toLvl: number): number {
  const rarityScale = rarity >= 5 ? 1.0 : rarity === 4 ? 0.67 : 0.45;
  let base5StarResin = 0;
  if (fromLvl < 60 && toLvl >= 60) base5StarResin += 90;
  if (fromLvl < 70 && toLvl >= 70) base5StarResin += 110;
  if (fromLvl < 80 && toLvl >= 80) base5StarResin += 160;
  if (fromLvl < 90 && toLvl >= 90) base5StarResin += 260;
  return Math.max(20, Math.round((base5StarResin * rarityScale) / 10) * 10);
}

function estimateTalentUpgradeResin(fromLvl: number, toLvl: number): {
  resin: number;
  requiresCrown: boolean;
} {
  let philSum = 0;
  let moraSum = 0;
  let requiresCrown = false;
  for (let next = fromLvl + 1; next <= toLvl; next++) {
    const step = TALENT_STEP_COST[next];
    if (!step) continue;
    philSum += step.philEquiv;
    moraSum += step.mora;
    if (step.crown) requiresCrown = true;
  }
  const bookResin = (philSum / PHIL_BOOKS_PER_20_RESIN) * 20;
  const moraResin = (moraSum / MORA_PER_20_RESIN) * 20;
  return {
    resin: Math.max(20, Math.round((bookResin + moraResin) / 10) * 10),
    requiresCrown,
  };
}

function buildCharacterLevelTargets(member: ResolvedCharacterBuild): Array<{ level: number; ascension: number; label: string }> {
  const targets: Array<{ level: number; ascension: number; label: string }> = [];
  if (member.level < 80) {
    targets.push({ level: 80, ascension: 5, label: 'Lv.80/A5' });
  }
  if (member.ascension < 6) {
    targets.push({ level: Math.max(80, member.level), ascension: 6, label: 'Lv.80/A6' });
  }
  if (member.level < 90 || member.ascension < 6) {
    targets.push({ level: 90, ascension: 6, label: 'Lv.90/A6' });
  }
  return targets;
}

/**
 * Evaluates counterfactual team DPS deltas across all 4 Resin progression axes
 * (Character Level/Ascension, Weapon Level, Talent Upgrades, and Artifact Farming)
 * plus a strictly segregated Primogems/Wishes What-If section (never mixed into Resin/1k).
 */
export async function evaluateUnifiedProgressionRoi(
  request: TeamOptimizationRequest,
  options?: {
    dailyResin?: number;
    includeStrongboxRecycling?: boolean;
    stygianOutbreakActive?: boolean;
    includePullWhatIfs?: boolean;
  },
): Promise<UnifiedProgressionRoiResponse> {
  const startMs = Date.now();
  const inventory: IndexedArtifactInventory = indexArtifactInventory(request.rawArtifacts);
  const baseSnapshot = resolveTeamBuilds(request.team, {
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
      { name: 'Phase 4A Unified Progression ROI', sourceFile: 'src/engines/unified-progression-roi.ts' },
    ],
    executionContext: request.executionContext,
  });

  const emptyArtifactRoi: TeamResinRoiReport = {
    perCharacter: [],
    rankedUpgrades: [],
    sharedDomains: [],
    shouldStopFarmingTeam: true,
    stopFarmingSummary: 'Blocked until team validation errors are resolved.',
    costAssumptionsDisclaimer: 'Blocked until team validation errors are resolved.',
  };

  if (baseSnapshot.hasBlockingErrors) {
    return {
      baselinePracticalDps: 0,
      baselineTheoreticalDps: 0,
      actions: [],
      guaranteedTopPick: null,
      artifactRoiReport: emptyArtifactRoi,
      pullWhatIfs: [],
      excludedPullWhatIfs: [],
      costAssumptionsDisclaimer: emptyArtifactRoi.costAssumptionsDisclaimer,
      pullCostDisclaimer: 'Pull What-Ifs are blocked until team validation errors are resolved.',
      elapsedMs: Date.now() - startMs,
      reliability,
    };
  }

  const baseCompiled = await compileTeamCombatModel(baseSnapshot, scenario, {
    erSafetyMarginPct: config.erSafetyMarginPct,
  });
  const baseEval = baseCompiled.evaluate(undefined, config.erSafetyMarginPct);
  const baseDps = Math.max(1, baseEval.practicalDps);
  const statTargets = await computeTeamStatTargets(baseSnapshot, scenario, baseCompiled, baseEval);

  const artifactRoiReport = evaluateTeamResinRoi({
    team: baseSnapshot,
    evaluation: baseEval,
    statTargets,
    options: {
      dailyResin: options?.dailyResin,
      includeStrongboxRecycling: options?.includeStrongboxRecycling,
      stygianOutbreakActive: options?.stygianOutbreakActive,
    },
  });

  const actions: UnifiedProgressionAction[] = [];

  const evalOverride = async (
    charId: string,
    patch: Partial<TeamOptimizationRequest['team'][number]>,
  ) => {
    const nextTeam = request.team.map((entry) =>
      entry.characterId === charId ? { ...entry, ...patch } : entry,
    );
    const snap = resolveTeamBuilds(nextTeam, {
      profiles: request.profiles,
      ownedWeapons: request.ownedWeapons,
      inventory,
    });
    const compiled = await compileTeamCombatModel(snap, scenario, {
      erSafetyMarginPct: config.erSafetyMarginPct,
    });
    return {
      snap,
      eval: compiled.evaluate(undefined, config.erSafetyMarginPct),
      hits: compiled.actionHitsByChar[charId] ?? [],
    };
  };

  for (const member of baseSnapshot.members) {
    const cid = member.characterId;

    // 1. Character Level / Ascension milestones
    for (const target of buildCharacterLevelTargets(member)) {
      const res = await evalOverride(cid, {
        levelOverride: target.level,
        ascensionOverride: target.ascension,
      });
      const delta = res.eval.practicalDps - baseEval.practicalDps;
      const deltaPct = Math.round((delta / baseDps) * 1000) / 10;
      const resinCost = estimateCharacterLevelResin(
        member.level,
        member.ascension,
        target.level,
        target.ascension,
      );
      const roiPer1k = Math.round((deltaPct / resinCost) * 1000 * 100) / 100;

      if (deltaPct > 0.05) {
        actions.push({
          id: `char_lvl_${cid}_${target.level}_a${target.ascension}`,
          rank: 0,
          characterId: cid,
          characterName: member.name,
          axis: 'character_level',
          guaranteeType: 'guaranteed',
          label: `Level ${member.name} ${member.level}/A${member.ascension} → ${target.label}`,
          plainSummary: `Level ${member.name} ${member.level} → ${target.level}: +${deltaPct.toFixed(1)}% team DPS (~${resinCost} Resin, guaranteed)`,
          fromState: `Lv.${member.level}/A${member.ascension}`,
          toState: target.label,
          practicalDpsDelta: Math.round(delta),
          practicalDpsDeltaPct: deltaPct,
          estimatedResinCost: resinCost,
          teamDpsPctPer1000Resin: roiPer1k,
          requiresCrown: false,
          confidence: res.eval.confidence,
          notes: [
            target.level === 90
              ? 'Includes base stats + transformative reaction level scaling multiplier jump.'
              : 'Unlocks higher ascension base stats & specialized ascension bonus.',
          ],
        });
      }
    }

    // 2. Equipped Weapon Level -> Lv.90 (or Lv.70 for 1-2★)
    if (member.weapon) {
      const dbW = getWeaponCoreByKey(member.weapon.key) || getWeaponCoreByKey(member.weapon.name);
      const curWLvl = member.weapon.level ?? 90;
      const maxWLvl = (dbW?.rarity ?? member.weaponRarity) <= 2 ? 70 : 90;
      if (curWLvl < maxWLvl) {
        const res = await evalOverride(cid, {
          weaponOverride: {
            ...member.weapon,
            level: maxWLvl,
            ascension: maxWLvl === 90 ? 6 : 4,
          },
        });
        const delta = res.eval.practicalDps - baseEval.practicalDps;
        const deltaPct = Math.round((delta / baseDps) * 1000) / 10;
        const resinCost = estimateWeaponLevelResin(dbW?.rarity ?? member.weaponRarity, curWLvl, maxWLvl);
        const roiPer1k = Math.round((deltaPct / resinCost) * 1000 * 100) / 100;
        if (deltaPct > 0.05) {
          actions.push({
            id: `wep_lvl_${cid}_${maxWLvl}`,
            rank: 0,
            characterId: cid,
            characterName: member.name,
            axis: 'weapon_level',
            guaranteeType: 'guaranteed',
            label: `Level ${member.name}'s ${member.weapon.name} ${curWLvl} → ${maxWLvl}`,
            plainSummary: `Level ${member.weapon.name} (${member.name}) ${curWLvl} → ${maxWLvl}: +${deltaPct.toFixed(1)}% team DPS (~${resinCost} Resin, guaranteed)`,
            fromState: `Lv.${curWLvl}`,
            toState: `Lv.${maxWLvl}`,
            practicalDpsDelta: Math.round(delta),
            practicalDpsDeltaPct: deltaPct,
            estimatedResinCost: resinCost,
            teamDpsPctPer1000Resin: roiPer1k,
            requiresCrown: false,
            confidence: res.eval.confidence,
            notes: ['Resin estimate covers weapon ascension domain & Mora (Enhancement Ores assumed farmable).'],
          });
        }
      }
    }

    // 3. Talent Upgrades (auto, skill, burst -> 9 and 10)
    const talentKeys: Array<{ key: 'auto' | 'skill' | 'burst'; label: string }> = [
      { key: 'auto', label: 'Normal Attack' },
      { key: 'skill', label: 'Elemental Skill' },
      { key: 'burst', label: 'Elemental Burst' },
    ];
    for (const tk of talentKeys) {
      const curLvl = member.talents[tk.key];
      const targets = [9, 10].filter((t) => t > curLvl);
      for (const tLvl of targets) {
        const res = await evalOverride(cid, {
          talentsOverride: { ...member.talents, [tk.key]: tLvl },
        });
        const delta = res.eval.practicalDps - baseEval.practicalDps;
        const deltaPct = Math.round((delta / baseDps) * 1000) / 10;
        const { resin: resinCost, requiresCrown } = estimateTalentUpgradeResin(curLvl, tLvl);
        const roiPer1k = Math.round((deltaPct / resinCost) * 1000 * 100) / 100;
        const isApproxHit = res.hits.some((h) => h.confidence === 'approximation');

        if (deltaPct >= 0.1) {
          actions.push({
            id: `tal_${cid}_${tk.key}_${tLvl}`,
            rank: 0,
            characterId: cid,
            characterName: member.name,
            axis: 'talent_upgrade',
            guaranteeType: 'guaranteed',
            label: `${member.name} ${tk.label} ${curLvl} → ${tLvl}`,
            plainSummary: `${member.name} ${tk.label} ${curLvl} → ${tLvl}: +${deltaPct.toFixed(1)}% team DPS (~${resinCost} Resin, guaranteed${requiresCrown ? ', 1 Crown' : ''})`,
            fromState: `Lv.${curLvl}`,
            toState: `Lv.${tLvl}`,
            practicalDpsDelta: Math.round(delta),
            practicalDpsDeltaPct: deltaPct,
            estimatedResinCost: resinCost,
            teamDpsPctPer1000Resin: roiPer1k,
            requiresCrown,
            confidence: isApproxHit ? 'approximation' : 'verified_data',
            notes: [
              ...(requiresCrown ? ['Requires 1 Crown of Insight (limited event/offering resource).'] : []),
              ...(isApproxHit ? ['Uses fallback talent scaling curve (kit not yet in curated hit map).'] : []),
              'Weekly boss drops assumed accumulated outside direct daily domain Resin.',
            ],
          });
        }
      }
    }
  }

  // 4. Artifact Farming actions (directly delegated from existing evaluateTeamResinRoi!)
  for (const charRoi of artifactRoiReport.perCharacter) {
    if (charRoi.recommendedAction === 'STOP') continue;
    const estResin = (charRoi.expectedMedianRuns ?? 20) * 20;
    actions.push({
      id: `art_farm_${charRoi.characterId}`,
      rank: 0,
      characterId: charRoi.characterId,
      characterName: charRoi.characterName,
      axis: 'artifact_farming',
      guaranteeType: 'rng',
      label: `Farm ${charRoi.primaryTargetSet} for ${charRoi.characterName} (${charRoi.weakestSlot ?? 'Flex'})`,
      plainSummary: `Farm ${charRoi.primaryTargetSet} (${charRoi.characterName}): ~+${charRoi.expectedTeamDpsGainPer1kResinPct.toFixed(2)}% team DPS per 1,000 Resin (RNG, ${charRoi.expectedResinDaysRange})`,
      fromState: charRoi.recommendedAction.replace(/_/g, ' '),
      toState: `${charRoi.weakestSlot ?? 'flex'} upgrade`,
      practicalDpsDelta: Math.round((baseDps * charRoi.expectedTeamDpsGainPer1kResinPct) / 100),
      practicalDpsDeltaPct: charRoi.expectedTeamDpsGainPer1kResinPct,
      estimatedResinCost: estResin,
      teamDpsPctPer1000Resin: charRoi.expectedTeamDpsGainPer1kResinPct,
      requiresCrown: false,
      confidence: 'community_reference',
      notes: charRoi.reasons,
    });
  }

  // Deterministic ranking: teamDpsPctPer1000Resin desc, guaranteed tie-break ahead of RNG
  actions.sort((a, b) => {
    if (b.teamDpsPctPer1000Resin !== a.teamDpsPctPer1000Resin) {
      return b.teamDpsPctPer1000Resin - a.teamDpsPctPer1000Resin;
    }
    if (a.guaranteeType !== b.guaranteeType) {
      return a.guaranteeType === 'guaranteed' ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });
  actions.forEach((a, i) => {
    a.rank = i + 1;
  });

  const guaranteedTopPick = actions.find((a) => a.guaranteeType === 'guaranteed') ?? null;

  // 5. Segregated Primogems / Wishes What-If Section (NEVER mixed into Resin ranking!)
  const pullWhatIfs: PullWhatIfRecommendation[] = [];
  const excludedPullWhatIfs: ExcludedPullWhatIf[] = [];

  if (options?.includePullWhatIfs !== false) {
    for (const member of baseSnapshot.members) {
      const cid = member.characterId;
      if (member.constellation < 6) {
        const nextC = member.constellation + 1;
        const modeledNext = getEffectsBySource('character_constellation', cid).filter(
          (e) => e.constellationRequired === nextC,
        );
        if (modeledNext.length > 0) {
          const res = await evalOverride(cid, { constellationOverride: nextC });
          const delta = res.eval.practicalDps - baseEval.practicalDps;
          const deltaPct = Math.round((delta / baseDps) * 1000) / 10;
          const avgPulls = member.rarity === 5 ? 94 : 35; // M8 Capturing Radiance 55% baseline / 4★ median
          pullWhatIfs.push({
            id: `pull_c_${cid}_${nextC}`,
            characterId: cid,
            characterName: member.name,
            kind: 'constellation',
            label: `${member.name} C${member.constellation} → C${nextC}`,
            targetLabel: `C${nextC} (${modeledNext[0].source.name})`,
            practicalDpsDelta: Math.round(delta),
            practicalDpsDeltaPct: deltaPct,
            estimatedAveragePulls: avgPulls,
            estimatedAveragePrimogems: avgPulls * 160,
            confidence: modeledNext.some((m) => m.confidence === 'approximation')
              ? 'approximation'
              : 'community_reference',
            rationale: modeledNext.map((m) => m.condition.description).join(' · '),
          });
        } else {
          excludedPullWhatIfs.push({
            characterId: cid,
            characterName: member.name,
            kind: 'constellation',
            label: `${member.name} C${nextC}`,
            reason: 'Passive/Constellation Not Modeled — Excluded From Ranking (M9 fail-closed).',
          });
        }
      }
    }
    pullWhatIfs.sort((a, b) => b.practicalDpsDeltaPct - a.practicalDpsDeltaPct);
  }

  return {
    baselinePracticalDps: baseEval.practicalDps,
    baselineTheoreticalDps: baseEval.theoreticalDps,
    actions,
    guaranteedTopPick,
    artifactRoiReport,
    pullWhatIfs,
    excludedPullWhatIfs,
    costAssumptionsDisclaimer:
      'Guaranteed Resin costs use official wiki XP/Mora/book/boss totals at AR55+ WL8 rates (122,500 XP/20R, 60,000 Mora/20R, ~2.55 boss drops/40R, ~1.12 Philosophies equiv/20R). Weapon ores and weekly boss drops are assumed farmable outside daily domain Resin. Artifact farming costs delegate directly to M13.8 (RNG ranges report 50% median runs).',
    pullCostDisclaimer:
      'Primogem / Wish estimates are strictly segregated from Resin/1k rankings (M8 Capturing Radiance avg ~94 pulls per featured 5★, ~35 pulls median per specific 4★). Unmodeled constellations are excluded rather than fabricated.',
    elapsedMs: Date.now() - startMs,
    reliability,
  };
}
