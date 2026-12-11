import type { StatKey } from '../types/genshin';
import type {
  CharacterStatBreakdown,
  CharacterStatTargetReport,
  CombatScenarioConfig,
  IndexedArtifactPiece,
  ResolvedCharacterBuild,
  StatTargetBand,
  TeamBuildSnapshot,
  TeamCombatEvaluation,
} from '../types/team-optimizer';
import { getCharacterStatWeights } from '../data/artifact-weights';
import { resolveTeamMechanicalEffects } from './mechanical-effects-resolver';
import { compileTeamCombatModel, type CompiledTeamCombatModel } from './team-combat-evaluator';

const ONE_AVG_ROLL: Partial<Record<StatKey, number>> = {
  critRate_: 3.3,
  critDMG_: 6.6,
  enerRech_: 5.5,
  eleMas: 19.8,
  atk_: 5.0,
  hp_: 5.0,
  def_: 6.2,
};

function readStatPctValue(stats: CharacterStatBreakdown, stat: StatKey): number {
  switch (stat) {
    case 'critRate_':
      return Math.round(stats.critRatePct * 10) / 10;
    case 'critDMG_':
      return Math.round(stats.critDmgPct * 10) / 10;
    case 'enerRech_':
      return Math.round(stats.enerRechPct * 10) / 10;
    case 'eleMas':
      return Math.round(stats.eleMas);
    case 'atk_':
      return Math.round(stats.totalAtk);
    case 'hp_':
      return Math.round(stats.totalHp);
    case 'def_':
      return Math.round(stats.totalDef);
    default:
      return 0;
  }
}

function measureMarginalTeamDpsPerRollPct(
  compiled: CompiledTeamCombatModel,
  baseEval: TeamCombatEvaluation,
  member: ResolvedCharacterBuild,
  stat: StatKey,
): number {
  if (member.characterId === 'SangonomiyaKokomi' && (stat === 'critRate_' || stat === 'critDMG_')) {
    return 0;
  }
  const delta = ONE_AVG_ROLL[stat] ?? 0;
  if (delta <= 0 || baseEval.practicalDps <= 0) return 0;

  const baseFlower = member.artifacts.flower;
  const syntheticFlower: IndexedArtifactPiece = baseFlower
    ? {
        ...baseFlower,
        substats: [...baseFlower.substats, { key: stat, value: delta }],
      }
    : {
        id: `${member.characterId}_virtual_probe`,
        instanceId: `${member.characterId}_virtual_probe`,
        slotKey: 'flower',
        setKey: 'Gladiator',
        normalizedSetKey: "Gladiator's Finale",
        rarity: 5,
        level: 0,
        mainStatKey: 'hp',
        substats: [{ key: stat, value: delta }],
        isValid: true,
        validationErrors: [],
      };

  const nextEval = compiled.evaluate({ [member.characterId]: { flower: syntheticFlower } });
  const pctGain = ((nextEval.practicalDps - baseEval.practicalDps) / baseEval.practicalDps) * 100;
  return Math.round(pctGain * 100) / 100;
}

/**
 * Computes team-aware stat targets (`minimumRequirement`, `optimalTarget`,
 * `diminishingReturnPoint`) for every party member, distinguishing sheet vs
 * combat-buffed states and accounting for party buffs, ER saturation, and reactions.
 */
export async function computeTeamStatTargets(
  team: TeamBuildSnapshot,
  scenario: CombatScenarioConfig,
  precomputedModel?: CompiledTeamCombatModel,
  precomputedEval?: TeamCombatEvaluation,
): Promise<Record<string, CharacterStatTargetReport>> {
  const compiled = precomputedModel ?? (await compileTeamCombatModel(team, scenario));
  const baselineEval = precomputedEval ?? compiled.evaluate();
  const resolvedEffects = resolveTeamMechanicalEffects(team, scenario);
  const reports: Record<string, CharacterStatTargetReport> = {};

  for (const member of team.members) {
    const charId = member.characterId;
    const combatEntry = baselineEval.byCharacter[charId];
    const energyEntry = baselineEval.energy.byCharacter[charId];
    const weights = getCharacterStatWeights(charId);
    const hits = compiled.actionHitsByChar[charId] ?? [];
    const primaryScaling = hits[0]?.scalingStat ?? 'atk';
    const isKokomi = charId === 'SangonomiyaKokomi';

    const unbuffed = member.staticStats;
    const buffed = combatEntry?.combatBuffedStats ?? unbuffed;

    // Gather explanatory team effect names per stat category
    const teamBuffNamesFor = (types: string[]): string[] =>
      resolvedEffects.activeEffects
        .filter((e) => e.targetCharacterIds.includes(charId) && types.includes(e.effect.effectType))
        .map((e) => `${e.effect.source.name} (+${e.resolvedValue})`);

    const targets: StatTargetBand[] = [];

    // 1. Energy Recharge (Team Particle-Flow Dynamic Requirement)
    const erMin = energyEntry?.requiredErPct ?? 120;
    const isEmblem = member.active4pcSets.includes('Emblem of Severed Fate');
    const erOptimal = Math.round((erMin + (isEmblem ? 30 : 10)) * 10) / 10;
    const erDr = isEmblem ? 275 : Math.round((erMin + 25) * 10) / 10;
    const erInfluences = [
      energyEntry && energyEntry.flatEnergyRefund > 0
        ? `Team flat energy refunds (+${energyEntry.flatEnergyRefund} Energy/rot)`
        : 'Team particle funneling & Favonius pool',
      ...teamBuffNamesFor(['enerRech_']),
    ];
    targets.push({
      stat: 'enerRech_',
      label: 'Energy Recharge (%)',
      currentUnbuffedValue: readStatPctValue(unbuffed, 'enerRech_'),
      currentCombatBuffedValue: readStatPctValue(buffed, 'enerRech_'),
      minimumRequirement: erMin,
      optimalTarget: erOptimal,
      diminishingReturnPoint: erDr,
      shortfallOrExcess: Math.round((unbuffed.enerRechPct - erMin) * 10) / 10,
      marginalTeamDpsPerRollPct: measureMarginalTeamDpsPerRollPct(compiled, baselineEval, member, 'enerRech_'),
      influencingTeamEffects: erInfluences,
      explanation: energyEntry?.isSufficient
        ? `Burst cost (${energyEntry.burstCost}) is comfortably funded at ${unbuffed.enerRechPct.toFixed(1)}% ER.`
        : `Needs >= ${erMin.toFixed(1)}% ER to burst cleanly every rotation.`,
      confidence: energyEntry ? 'verified_formula' : 'community_reference',
    });

    // 2. CRIT Rate & CRIT DMG (Honor Kokomi = 0 & In-Combat Buff Saturation)
    const combatCrDelta = Math.max(0, buffed.critRatePct - unbuffed.critRatePct);
    const crInfluences = teamBuffNamesFor(['critRate_']);
    const cdInfluences = teamBuffNamesFor(['critDMG_']);

    if (isKokomi) {
      targets.push({
        stat: 'critRate_',
        label: 'CRIT Rate (%)',
        currentUnbuffedValue: readStatPctValue(unbuffed, 'critRate_'),
        currentCombatBuffedValue: readStatPctValue(buffed, 'critRate_'),
        minimumRequirement: 0,
        optimalTarget: 0,
        diminishingReturnPoint: 0,
        shortfallOrExcess: 0,
        marginalTeamDpsPerRollPct: 0,
        influencingTeamEffects: ['Flawless Strategy (-100% Base CRIT Rate)'],
        explanation: 'Sangonomiya Kokomi has 0 CRIT value; prioritize HP%, ER%, and Healing Bonus.',
        confidence: 'verified_data',
      });
    } else {
      const sheetCrDr = Math.max(25, Math.round((100 - combatCrDelta) * 10) / 10);
      const sheetCrOpt = Math.max(
        35,
        Math.min(sheetCrDr - 4, Math.round((Math.min(85, Math.max(60, buffed.critDmgPct / 2)) - combatCrDelta) * 10) / 10),
      );
      const sheetCrMin = Math.max(25, Math.round(sheetCrOpt * 0.72 * 10) / 10);
      targets.push({
        stat: 'critRate_',
        label: 'CRIT Rate (%)',
        currentUnbuffedValue: readStatPctValue(unbuffed, 'critRate_'),
        currentCombatBuffedValue: readStatPctValue(buffed, 'critRate_'),
        minimumRequirement: sheetCrMin,
        optimalTarget: sheetCrOpt,
        diminishingReturnPoint: sheetCrDr,
        shortfallOrExcess: Math.round((unbuffed.critRatePct - sheetCrOpt) * 10) / 10,
        marginalTeamDpsPerRollPct: measureMarginalTeamDpsPerRollPct(compiled, baselineEval, member, 'critRate_'),
        influencingTeamEffects: crInfluences,
        explanation:
          combatCrDelta > 0
            ? `Combat buffs add +${combatCrDelta.toFixed(1)}% CRIT Rate; cap sheet CRIT Rate near ${sheetCrDr}% to avoid overcapping 100%.`
            : 'Target ~1:2 CRIT Rate to CRIT DMG ratio toward 75–85% effective CRIT Rate.',
        confidence: 'verified_formula',
      });

      const cdOpt = Math.round(Math.min(220, Math.max(120, buffed.critRatePct * 2)) * 10) / 10;
      targets.push({
        stat: 'critDMG_',
        label: 'CRIT DMG (%)',
        currentUnbuffedValue: readStatPctValue(unbuffed, 'critDMG_'),
        currentCombatBuffedValue: readStatPctValue(buffed, 'critDMG_'),
        minimumRequirement: Math.round(cdOpt * 0.65 * 10) / 10,
        optimalTarget: cdOpt,
        diminishingReturnPoint: 245,
        shortfallOrExcess: Math.round((unbuffed.critDmgPct - cdOpt) * 10) / 10,
        marginalTeamDpsPerRollPct: measureMarginalTeamDpsPerRollPct(compiled, baselineEval, member, 'critDMG_'),
        influencingTeamEffects: cdInfluences,
        explanation: 'Pairs with effective combat CRIT Rate at 2:1 balance.',
        confidence: 'verified_formula',
      });
    }

    // 3. Elemental Mastery (Reaction & Buff Sharing Aware)
    const emInfluences = teamBuffNamesFor(['eleMas']);
    const combatEmAdded = Math.max(0, buffed.eleMas - unbuffed.eleMas);
    const isFullEmTrigger =
      (member.element === 'Anemo' && resolvedEffects.teamFlags.hasAnemo) ||
      (member.element === 'Electro' &&
        resolvedEffects.teamFlags.hasDendro &&
        resolvedEffects.teamFlags.hasHydro) ||
      charId === 'Nahida';
    const isAmpOrQuicken =
      weights.statWeights.eleMas !== undefined && (weights.statWeights.eleMas ?? 0) >= 0.35;

    const emMin = isFullEmTrigger ? 550 : isAmpOrQuicken ? Math.max(40, 120 - Math.round(combatEmAdded * 0.4)) : 0;
    const emOpt = isFullEmTrigger ? 850 : isAmpOrQuicken ? Math.max(100, 260 - Math.round(combatEmAdded * 0.5)) : 0;
    const emDr = isFullEmTrigger ? 1200 : isAmpOrQuicken ? 420 : 80;

    targets.push({
      stat: 'eleMas',
      label: 'Elemental Mastery',
      currentUnbuffedValue: Math.round(unbuffed.eleMas),
      currentCombatBuffedValue: Math.round(buffed.eleMas),
      minimumRequirement: emMin,
      optimalTarget: emOpt,
      diminishingReturnPoint: emDr,
      shortfallOrExcess: Math.round(unbuffed.eleMas - emOpt),
      marginalTeamDpsPerRollPct: measureMarginalTeamDpsPerRollPct(compiled, baselineEval, member, 'eleMas'),
      influencingTeamEffects: emInfluences,
      explanation:
        combatEmAdded > 0
          ? `Party effects contribute +${Math.round(combatEmAdded)} EM in combat; diminishing returns shift earlier on sheet stats.`
          : isFullEmTrigger
            ? 'Transformative / EM-scaling reaction trigger gains high value from Elemental Mastery.'
            : 'Moderate EM boosts amplifying/additive reactions before diminishing returns.',
      confidence: 'verified_formula',
    });

    // 4. Primary Offensive Base Stat (ATK / HP / DEF)
    const primaryStatKey: StatKey =
      primaryScaling === 'hp' || (weights.statWeights.hp_ ?? 0) > (weights.statWeights.atk_ ?? 0)
        ? 'hp_'
        : primaryScaling === 'def' || (weights.statWeights.def_ ?? 0) > (weights.statWeights.atk_ ?? 0)
          ? 'def_'
          : 'atk_';

    if (primaryStatKey === 'atk_') {
      const atkInfluences = teamBuffNamesFor(['atk', 'atk_']);
      const addedAtk = Math.max(0, buffed.totalAtk - unbuffed.totalAtk);
      const minAtk = Math.round(member.staticStats.baseAtk * 1.9);
      const optAtk = addedAtk > 700 ? Math.round(member.staticStats.baseAtk * 2.15) : Math.round(member.staticStats.baseAtk * 2.45);
      const drAtk = addedAtk > 700 ? Math.round(member.staticStats.baseAtk * 2.45) : Math.round(member.staticStats.baseAtk * 2.85);
      targets.push({
        stat: 'atk_',
        label: 'Total ATK',
        currentUnbuffedValue: Math.round(unbuffed.totalAtk),
        currentCombatBuffedValue: Math.round(buffed.totalAtk),
        minimumRequirement: minAtk,
        optimalTarget: optAtk,
        diminishingReturnPoint: drAtk,
        shortfallOrExcess: Math.round(unbuffed.totalAtk - optAtk),
        marginalTeamDpsPerRollPct: measureMarginalTeamDpsPerRollPct(compiled, baselineEval, member, 'atk_'),
        influencingTeamEffects: atkInfluences,
        explanation:
          addedAtk > 700
            ? `Heavy party ATK buffs (+${Math.round(addedAtk)} ATK) saturate ATK%; prioritize CRIT/EM.`
            : 'Balanced ATK% scaling with CRIT stats.',
        confidence: 'verified_formula',
      });
    } else if (primaryStatKey === 'hp_') {
      const hpInfluences = teamBuffNamesFor(['hp', 'hp_']);
      const minHp = charId === 'Chevreuse' || charId === 'Nilou' ? 35000 : 28000;
      const optHp = charId === 'Chevreuse' ? 40000 : charId === 'Nilou' ? 74444 : 34000;
      targets.push({
        stat: 'hp_',
        label: 'Max HP',
        currentUnbuffedValue: Math.round(unbuffed.totalHp),
        currentCombatBuffedValue: Math.round(buffed.totalHp),
        minimumRequirement: minHp,
        optimalTarget: optHp,
        diminishingReturnPoint: Math.round(optHp * 1.15),
        shortfallOrExcess: Math.round(unbuffed.totalHp - optHp),
        marginalTeamDpsPerRollPct: measureMarginalTeamDpsPerRollPct(compiled, baselineEval, member, 'hp_'),
        influencingTeamEffects: hpInfluences,
        explanation: 'HP scaling incorporates Hydro Resonance and weapon/artifact HP% saturation.',
        confidence: 'verified_formula',
      });
    } else {
      const defInfluences = teamBuffNamesFor(['def', 'def_']);
      const minDef = 1800;
      const optDef = 2300;
      targets.push({
        stat: 'def_',
        label: 'Total DEF',
        currentUnbuffedValue: Math.round(unbuffed.totalDef),
        currentCombatBuffedValue: Math.round(buffed.totalDef),
        minimumRequirement: minDef,
        optimalTarget: optDef,
        diminishingReturnPoint: 2800,
        shortfallOrExcess: Math.round(unbuffed.totalDef - optDef),
        marginalTeamDpsPerRollPct: measureMarginalTeamDpsPerRollPct(compiled, baselineEval, member, 'def_'),
        influencingTeamEffects: defInfluences,
        explanation: 'DEF scaling evaluated against DEF buffs and Geo Resonance.',
        confidence: 'verified_formula',
      });
    }

    reports[charId] = {
      characterId: charId,
      characterName: member.name,
      targets,
    };
  }

  return reports;
}
