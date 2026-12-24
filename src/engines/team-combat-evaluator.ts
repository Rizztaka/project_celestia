import type {
  ArtifactSlot,
  Character,
  CoreCharacter,
  Element,
  SynthesizedTeamRotation,
} from '../types/genshin';
import type {
  BuffUptimeEntry,
  CharacterCombatBreakdown,
  CharacterStatBreakdown,
  CombatScenarioConfig,
  EffectConfidence,
  IndexedArtifactPiece,
  MechanicalEffect,
  ResolvedCharacterBuild,
  TeamBuildSnapshot,
  TeamCombatEvaluation,
} from '../types/team-optimizer';
import { getCharacterCoreById } from '../data/characters-core';
import {
  calculateAmplifyingReactionMultiplier,
  calculateCritMultiplier,
  calculateDefMultiplier,
  calculateEffectiveResMultiplier,
  calculateQuickenFlatBonus,
  calculateTransformativeReactionDamage,
} from '../data/combat-formulas';
import { resolveCharacterActionScalings, type ActionHitSpec } from '../data/talent-action-map';
import {
  extractMemberStaticBaseContext,
  recomputeMemberWithArtifacts,
} from './character-build-resolver';
import { resolveTeamMechanicalEffects, type ResolvedMechanicalEffect } from './mechanical-effects-resolver';
import { synthesizeTeamRotation } from './rotation-synthesizer';
import { evaluateTeamEnergy } from './team-energy-evaluator';
import { calculateComfortScore } from './team-rules';

export interface CompiledTeamCombatModel {
  baseSnapshot: TeamBuildSnapshot;
  scenario: CombatScenarioConfig;
  actionHitsByChar: Record<string, ActionHitSpec[]>;
  synthesizedRotation: SynthesizedTeamRotation;
  evaluate: (
    artifactOverrides?: Partial<
      Record<string, Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>>
    >,
    erSafetyMarginPct?: number,
  ) => TeamCombatEvaluation;
}

const CONFIDENCE_RANK: Record<EffectConfidence, number> = {
  verified_data: 5,
  verified_formula: 4,
  simulation_backed: 3,
  derived: 3,
  community_reference: 2,
  approximation: 1,
  unsupported: 0,
};

function worseConfidence(a: EffectConfidence, b: EffectConfidence): EffectConfidence {
  return CONFIDENCE_RANK[a] <= CONFIDENCE_RANK[b] ? a : b;
}

function toCharacterShim(core: CoreCharacter | undefined, fallback: ResolvedCharacterBuild): Character {
  return {
    id: fallback.characterId,
    name: core?.name ?? fallback.name,
    element: core?.element ?? fallback.element,
    weapon: core?.weapon ?? fallback.weaponType,
    rarity: core?.rarity ?? fallback.rarity,
    roles: core?.roles ?? [],
    tags: core?.tags ?? [],
    icon: core?.icon ?? '',
    stats: core?.stats ?? {
      hp: fallback.baseStats.hp,
      attack: fallback.baseStats.charAtk,
      defense: fallback.baseStats.def,
      specializedStat: fallback.baseStats.specializedStat,
      specializedValue: String(fallback.baseStats.specializedValue),
    },
    talents: [],
    constellations: [],
    build: {
      weapons: [],
      artifacts: [],
      mainStats: { sands: [], goblet: [], circlet: [] },
      subStats: [],
    },
    burstEnergyCost: fallback.burstEnergyCost,
  } as unknown as Character;
}

function cloneStats(s: CharacterStatBreakdown): CharacterStatBreakdown {
  return {
    ...s,
    elementalDmgPct: { ...s.elementalDmgPct },
  };
}

function recalculateTotals(s: CharacterStatBreakdown): CharacterStatBreakdown {
  s.totalHp = Math.round((s.baseHp * (1 + s.hpPct / 100) + s.flatHp) * 10) / 10;
  s.totalAtk = Math.round((s.baseAtk * (1 + s.atkPct / 100) + s.flatAtk) * 10) / 10;
  s.totalDef = Math.round((s.baseDef * (1 + s.defPct / 100) + s.flatDef) * 10) / 10;
  return s;
}

interface CharacterCombatModifiers {
  buffedStats: CharacterStatBreakdown;
  normalDmgPct: number;
  chargedDmgPct: number;
  plungeDmgPct: number;
  skillDmgPct: number;
  burstDmgPct: number;
  reactionBonusPct: number;
  defIgnorePct: number;
  flatDamageAdd: number;
  activeBuffIds: string[];
}

function matchesElementFilter(eff: MechanicalEffect, element: Element): boolean {
  if (eff.targetElementFilters && eff.targetElementFilters.length > 0) {
    return eff.targetElementFilters.includes(element);
  }
  if (eff.targetElementFilter) {
    return eff.targetElementFilter === element;
  }
  return true;
}

/**
 * Effects that in Genshin Impact cannot be snapshotted onto off-field summons/bursts:
 * dynamic DMG% auras/ramps, enemy-aura conditional buffs, active-char-only buffs,
 * and Xiangling's C6 (Pyronado does not snapshot its own +15% Pyro DMG bonus).
 */
const NON_SNAPSHOTTING_EFFECT_IDS = new Set<string>([
  'char_furina_q_fanfare',
  'char_furina_c1_fanfare',
  'char_yelan_a4_dmg',
  'char_mavuika_q_dmg',
  'char_raiden_e_burst_dmg',
  'char_xiangling_c6_pyro',
  'set_golden_troupe_4pc_skill',
  'set_blizzard_4pc_cr',
  'res_cryo_cr',
  'res_dendro_em',
  'res_geo_dmg',
]);

function isNonSnapshottableEffect(eff: MechanicalEffect): boolean {
  return (
    NON_SNAPSHOTTING_EFFECT_IDS.has(eff.id) ||
    eff.effectType === 'defIgnore_' ||
    eff.effectType === 'flatDamageAdd' ||
    eff.effectType === 'resShred_' ||
    eff.effectType === 'defReduction_'
  );
}

function applyEffectsToMember(
  member: ResolvedCharacterBuild,
  effects: ResolvedMechanicalEffect[],
  options: { snapshotOnly?: boolean; burstUptimesBySource?: Record<string, number> },
): CharacterCombatModifiers {
  const stats = cloneStats(member.staticStats);
  let normalDmgPct = 0;
  let chargedDmgPct = 0;
  let plungeDmgPct = 0;
  let skillDmgPct = 0;
  let burstDmgPct = 0;
  let reactionBonusPct = 0;
  let defIgnorePct = 0;
  let flatDamageAdd = 0;
  const activeBuffIds: string[] = [];

  for (const resolved of effects) {
    if (!resolved.targetCharacterIds.includes(member.characterId)) {
      continue;
    }

    const eff = resolved.effect;
    const sourceUptime =
      eff.condition.trigger === 'burst_cast' && options.burstUptimesBySource
        ? (options.burstUptimesBySource[resolved.sourceCharacterId] ?? 1)
        : 1;
    // Snapshotting abilities lock in active cast-time stat-sheet buffs at full magnitude
    // for their entire duration; non-snapshottable/dynamic-only buffs continue to scale by uptime.
    let effectiveUptime = resolved.uptimeRatio;
    if (
      options.snapshotOnly &&
      resolved.uptimeRatio > 0 &&
      eff.snapshotBehavior === 'dynamic' &&
      eff.condition.trigger !== 'always' &&
      !isNonSnapshottableEffect(eff)
    ) {
      effectiveUptime = 1;
    }
    const weight = Math.max(0, Math.min(1, effectiveUptime * sourceUptime));
    const v = resolved.resolvedValue * weight;
    activeBuffIds.push(eff.id);

    switch (eff.effectType) {
      case 'hp':
        stats.flatHp += v;
        break;
      case 'hp_':
        stats.hpPct += v;
        break;
      case 'atk':
        stats.flatAtk += v;
        break;
      case 'atk_':
        stats.atkPct += v;
        break;
      case 'def':
        stats.flatDef += v;
        break;
      case 'def_':
        stats.defPct += v;
        break;
      case 'eleMas':
        stats.eleMas += v;
        break;
      case 'enerRech_':
        stats.enerRechPct += v;
        break;
      case 'critRate_':
        if (matchesElementFilter(eff, member.element)) {
          stats.critRatePct += v;
        }
        break;
      case 'critDMG_':
        if (matchesElementFilter(eff, member.element)) {
          stats.critDmgPct += v;
        }
        break;
      case 'heal_':
        stats.healingBonusPct += v;
        break;
      case 'shieldStrength_':
        stats.shieldStrengthPct += v;
        break;
      case 'dmgBonus_': {
        const targetEl = eff.targetElementFilter ?? member.element;
        if (matchesElementFilter(eff, member.element)) {
          stats.elementalDmgPct[targetEl] = (stats.elementalDmgPct[targetEl] ?? 0) + v;
        }
        break;
      }
      case 'normal_dmg_':
        normalDmgPct += v;
        break;
      case 'charged_dmg_':
        chargedDmgPct += v;
        break;
      case 'plunge_dmg_':
        plungeDmgPct += v;
        break;
      case 'skill_dmg_':
        skillDmgPct += v;
        break;
      case 'burst_dmg_':
        burstDmgPct += v;
        break;
      case 'reaction_dmg_':
        reactionBonusPct += v;
        break;
      case 'defIgnore_':
        defIgnorePct += v;
        break;
      case 'flatDamageAdd':
        flatDamageAdd += v;
        break;
      default:
        break;
    }
  }

  stats.critRatePct = Math.max(0, stats.critRatePct);
  recalculateTotals(stats);
  return {
    buffedStats: stats,
    normalDmgPct,
    chargedDmgPct,
    plungeDmgPct,
    skillDmgPct,
    burstDmgPct,
    reactionBonusPct,
    defIgnorePct,
    flatDamageAdd,
    activeBuffIds,
  };
}

function getScalingStatFromBreakdown(
  stats: CharacterStatBreakdown,
  key: ActionHitSpec['scalingStat'],
): number {
  switch (key) {
    case 'atk':
      return stats.totalAtk;
    case 'hp':
      return stats.totalHp;
    case 'def':
      return stats.totalDef;
    case 'eleMas':
      return stats.eleMas;
    default:
      return stats.totalAtk;
  }
}

/**
 * Compiles a 4-character team and scenario once (loading lazy talent curves &
 * synthesized rotation), returning a synchronous `evaluate(...)` function
 * fast enough to run inside joint artifact optimization loops.
 */
export async function compileTeamCombatModel(
  baseSnapshot: TeamBuildSnapshot,
  scenario: CombatScenarioConfig,
  options?: { erSafetyMarginPct?: number },
): Promise<CompiledTeamCombatModel> {
  const actionHitsEntries = await Promise.all(
    baseSnapshot.members.map(async (m) => [
      m.characterId,
      await resolveCharacterActionScalings(m.characterId, m.talents),
    ] as const),
  );
  const actionHitsByChar: Record<string, ActionHitSpec[]> = Object.fromEntries(actionHitsEntries);

  const charShims = baseSnapshot.members.map((m) =>
    toCharacterShim(getCharacterCoreById(m.characterId), m),
  );
  const synthesizedRotation = synthesizeTeamRotation(charShims);
  const comfortScoreBase = calculateComfortScore(charShims);
  const defaultErMargin = options?.erSafetyMarginPct ?? 5;
  const staticBaseContextByChar = Object.fromEntries(
    baseSnapshot.members.map((m) => [m.characterId, extractMemberStaticBaseContext(m)] as const),
  );

  const evaluate: CompiledTeamCombatModel['evaluate'] = (
    artifactOverrides,
    erSafetyMarginPct = defaultErMargin,
  ) => {
    // 1. Rebuild only members with overridden artifact slots
    const updatedMembers: ResolvedCharacterBuild[] = baseSnapshot.members.map((m) => {
      const override = artifactOverrides?.[m.characterId];
      if (!override) return m;

      const nextArtifacts: Partial<Record<ArtifactSlot, IndexedArtifactPiece>> = {};
      for (const slot of ['flower', 'plume', 'sands', 'goblet', 'circlet'] as ArtifactSlot[]) {
        const piece = override[slot] !== undefined ? override[slot] : m.artifacts[slot];
        if (piece) nextArtifacts[slot] = piece;
      }

      return recomputeMemberWithArtifacts(
        m,
        staticBaseContextByChar[m.characterId],
        nextArtifacts,
      );
    });

    const updatedSnapshot: TeamBuildSnapshot = {
      ...baseSnapshot,
      members: updatedMembers,
    };

    // 2. Resolve mechanical buffs & energy
    const resolvedEffects = resolveTeamMechanicalEffects(updatedSnapshot, scenario);
    const energy = evaluateTeamEnergy(updatedSnapshot, scenario, erSafetyMarginPct);

    const burstUptimesBySource: Record<string, number> = {};
    for (const m of updatedMembers) {
      burstUptimesBySource[m.characterId] = energy.byCharacter[m.characterId]?.burstUptimeFactor ?? 1;
    }

    // 3. Global enemy debuffs
    const flags = resolvedEffects.teamFlags;
    let defReductionPct = 0;
    const resShredByElement: Partial<Record<Element | 'Physical', number>> = {};
    for (const eff of resolvedEffects.activeEffects) {
      if (eff.effect.effectType === 'defReduction_') {
        defReductionPct += eff.resolvedValue * eff.uptimeRatio;
      } else if (eff.effect.effectType === 'resShred_') {
        const val = eff.resolvedValue * eff.uptimeRatio;
        if (eff.effect.id === 'set_vv_4pc_shred') {
          const pech = (['Pyro', 'Hydro', 'Electro', 'Cryo'] as Element[]).filter(
            (el) => (flags.elementCounts[el] ?? 0) > 0,
          );
          for (const el of pech) {
            resShredByElement[el] = (resShredByElement[el] ?? 0) + val;
          }
        } else if (eff.effect.id === 'char_xilonen_e_shred') {
          const pech = (['Pyro', 'Hydro', 'Electro', 'Cryo'] as Element[]).filter(
            (el) => (flags.elementCounts[el] ?? 0) > 0,
          );
          for (const el of pech) {
            resShredByElement[el] = (resShredByElement[el] ?? 0) + val;
          }
          if ((flags.elementCounts.Geo ?? 0) >= 2 || pech.length < 2) {
            resShredByElement.Geo = (resShredByElement.Geo ?? 0) + val;
          }
        } else if (eff.effect.targetElementFilters && eff.effect.targetElementFilters.length > 0) {
          for (const el of eff.effect.targetElementFilters) {
            resShredByElement[el] = (resShredByElement[el] ?? 0) + val;
          }
        } else if (eff.effect.targetElementFilter) {
          resShredByElement[eff.effect.targetElementFilter] =
            (resShredByElement[eff.effect.targetElementFilter] ?? 0) + val;
        } else {
          for (const el of ['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'] as Element[]) {
            resShredByElement[el] = (resShredByElement[el] ?? 0) + val;
          }
        }
      }
    }

    const rotationSec = Math.max(
      12,
      scenario.rotationDurationOverrideSec ??
        Math.max(16, Math.min(24, synthesizedRotation.totalCycleTime || 20)),
    );
    const byCharacter: Record<string, CharacterCombatBreakdown> = {};
    const reactionTotals: Record<string, number> = {
      Vaporize: 0,
      Melt: 0,
      Quicken: 0,
      Hyperbloom: 0,
      Swirl: 0,
    };

    let totalTheoreticalDamage = 0;
    let totalPracticalDamage = 0;
    let evalConfidence: EffectConfidence = worseConfidence(resolvedEffects.confidence, energy.confidence);

    // 4. Evaluate direct + amplifying + quicken damage per character
    for (const m of updatedMembers) {
      const hits = actionHitsByChar[m.characterId] ?? [];
      if (hits.some((h) => h.confidence === 'approximation')) {
        evalConfidence = worseConfidence(evalConfidence, 'approximation');
      }

      const hasSnapshottingHits = hits.some((h) => h.snapshots);
      const modTheory = applyEffectsToMember(m, resolvedEffects.activeEffects, {});
      const modTheorySnapshot = hasSnapshottingHits
        ? applyEffectsToMember(m, resolvedEffects.activeEffects, { snapshotOnly: true })
        : modTheory;
      const modPractical = applyEffectsToMember(m, resolvedEffects.activeEffects, {
        burstUptimesBySource,
      });
      const modPracticalSnapshot = hasSnapshottingHits
        ? applyEffectsToMember(m, resolvedEffects.activeEffects, {
            snapshotOnly: true,
            burstUptimesBySource,
          })
        : modPractical;

      const evalHits = (
        dynamicMod: CharacterCombatModifiers,
        snapshotMod: CharacterCombatModifiers,
        isPractical: boolean,
      ) => {
        let dir = 0;
        let rxn = 0;
        const burstFactor = isPractical ? (burstUptimesBySource[m.characterId] ?? 1) : 1;

        for (const hit of hits) {
          const mod = hit.snapshots ? snapshotMod : dynamicMod;
          const statVal = getScalingStatFromBreakdown(mod.buffedStats, hit.scalingStat);
          const baseDmg = hit.multiplier * statVal + mod.flatDamageAdd;

          let typeDmg = 0;
          if (hit.attackType === 'normal') typeDmg = mod.normalDmgPct;
          else if (hit.attackType === 'charged') typeDmg = mod.chargedDmgPct;
          else if (hit.attackType === 'plunge') typeDmg = mod.plungeDmgPct;
          else if (hit.attackType === 'skill') typeDmg = mod.skillDmgPct;
          else if (hit.attackType === 'burst') typeDmg = mod.burstDmgPct;

          const elDmg = mod.buffedStats.elementalDmgPct[hit.element] ?? 0;
          const dmgMult = Math.max(0.1, 1 + (elDmg + typeDmg) / 100);
          const critMult = calculateCritMultiplier(
            mod.buffedStats.critRatePct,
            mod.buffedStats.critDmgPct,
          );
          const defMult = calculateDefMultiplier(
            m.level,
            scenario.enemyLevel,
            defReductionPct,
            mod.defIgnorePct,
          );
          const resMult = calculateEffectiveResMultiplier(
            scenario.baseResistances[hit.element] ?? 10,
            resShredByElement[hit.element] ?? 0,
          );

          // Additive reactions (Aggravate / Spread)
          let quickenExtra = 0;
          if (hit.canReact && flags.hasDendro && flags.hasElectro && scenario.reactionAssumptions.quickenUptime > 0) {
            if (hit.element === 'Electro') {
              quickenExtra =
                calculateQuickenFlatBonus('aggravate', m.level, mod.buffedStats.eleMas, mod.reactionBonusPct) *
                hit.reactionShare *
                scenario.reactionAssumptions.quickenUptime;
            } else if (hit.element === 'Dendro') {
              quickenExtra =
                calculateQuickenFlatBonus('spread', m.level, mod.buffedStats.eleMas, mod.reactionBonusPct) *
                hit.reactionShare *
                scenario.reactionAssumptions.quickenUptime;
            }
          }

          // Amplifying reactions (Vaporize / Melt)
          let ampAvgMult = 1;
          let ampType: 'Vaporize' | 'Melt' | null = null;
          if (hit.canReact) {
            if (hit.element === 'Pyro' && flags.hasHydro && scenario.reactionAssumptions.vaporizeUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'vaporize',
                'Pyro',
                mod.buffedStats.eleMas,
                mod.reactionBonusPct,
              );
              const share = Math.min(1, hit.reactionShare * scenario.reactionAssumptions.vaporizeUptime);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Vaporize';
            } else if (hit.element === 'Pyro' && flags.hasCryo && !flags.hasHydro && scenario.reactionAssumptions.meltUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'melt',
                'Pyro',
                mod.buffedStats.eleMas,
                mod.reactionBonusPct,
              );
              const share = Math.min(1, hit.reactionShare * scenario.reactionAssumptions.meltUptime);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Melt';
            } else if (hit.element === 'Cryo' && flags.hasPyro && scenario.reactionAssumptions.meltUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'melt',
                'Cryo',
                mod.buffedStats.eleMas,
                mod.reactionBonusPct,
              );
              const share = Math.min(1, hit.reactionShare * scenario.reactionAssumptions.meltUptime);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Melt';
            } else if (hit.element === 'Hydro' && flags.hasPyro && scenario.reactionAssumptions.vaporizeUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'vaporize',
                'Hydro',
                mod.buffedStats.eleMas,
                mod.reactionBonusPct,
              );
              const share = Math.min(1, hit.reactionShare * scenario.reactionAssumptions.vaporizeUptime * 0.35);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Vaporize';
            }
          }

          const hitUptimeFactor = hit.attackType === 'burst' ? burstFactor : 1;
          const aoeCount = Math.min(2.5, Math.max(1, 1 + (scenario.enemyCount - 1) * 0.65));
          const rawDirect = baseDmg * dmgMult * critMult * defMult * resMult * hit.hitsPerRotation * hitUptimeFactor * aoeCount;
          const quickenAdded = quickenExtra * dmgMult * critMult * defMult * resMult * hit.hitsPerRotation * hitUptimeFactor * aoeCount;
          const ampDelta = rawDirect * (ampAvgMult - 1);

          dir += rawDirect;
          rxn += quickenAdded + ampDelta;

          if (!isPractical) {
            if (quickenAdded > 0) reactionTotals.Quicken += quickenAdded;
            if (ampDelta > 0 && ampType) reactionTotals[ampType] += ampDelta;
          }
        }

        return { dir, rxn, total: dir + rxn };
      };

      const theory = evalHits(modTheory, modTheorySnapshot, false);
      const practical = evalHits(modPractical, modPracticalSnapshot, true);
      const charDirectTheory = theory.dir;
      const charRxnTheory = theory.rxn;
      const charTheoryTotal = theory.total;
      const charPracticalTotal = practical.total;

      totalTheoreticalDamage += charTheoryTotal;
      totalPracticalDamage += charPracticalTotal;

      byCharacter[m.characterId] = {
        characterId: m.characterId,
        characterName: m.name,
        totalDamage: Math.round(charTheoryTotal),
        dps: Math.round(charTheoryTotal / rotationSec),
        damageSharePct: 0,
        directDamage: Math.round(charDirectTheory),
        reactionDamage: Math.round(charRxnTheory),
        unbuffedStats: m.staticStats,
        combatBuffedStats: modPractical.buffedStats,
        activeBuffIds: modTheory.activeBuffIds,
        confidence:
          hits.every((h) => h.confidence !== 'approximation') ? 'verified_formula' : 'approximation',
      };
    }

    // 5. Team Transformative Reactions (Hyperbloom + Swirl)
    if (flags.hasDendro && flags.hasHydro && flags.hasElectro && scenario.reactionAssumptions.hyperbloomSeedsPerRotation > 0) {
      const electroTriggers = updatedMembers.filter((m) => m.element === 'Electro');
      const primaryTrigger = electroTriggers.sort(
        (a, b) =>
          (byCharacter[b.characterId]?.combatBuffedStats.eleMas ?? b.staticStats.eleMas) -
          (byCharacter[a.characterId]?.combatBuffedStats.eleMas ?? a.staticStats.eleMas),
      )[0];
      if (primaryTrigger) {
        const triggerStats = byCharacter[primaryTrigger.characterId].combatBuffedStats;
        const seedDmg = calculateTransformativeReactionDamage({
          reaction: 'hyperbloom',
          triggerLevel: primaryTrigger.level,
          em: triggerStats.eleMas,
          enemyBaseResPct: scenario.baseResistances.Dendro ?? 10,
          resShredPct: resShredByElement.Dendro ?? 0,
        });
        const hbTotal = seedDmg * scenario.reactionAssumptions.hyperbloomSeedsPerRotation;
        reactionTotals.Hyperbloom += hbTotal;
        totalTheoreticalDamage += hbTotal;
        totalPracticalDamage += hbTotal;
        byCharacter[primaryTrigger.characterId].reactionDamage += Math.round(hbTotal);
        byCharacter[primaryTrigger.characterId].totalDamage += Math.round(hbTotal);
        byCharacter[primaryTrigger.characterId].dps = Math.round(
          byCharacter[primaryTrigger.characterId].totalDamage / rotationSec,
        );
      }
    }

    if (
      flags.hasAnemo &&
      scenario.reactionAssumptions.swirlEnabled &&
      (flags.hasPyro || flags.hasHydro || flags.hasElectro || flags.hasCryo)
    ) {
      const anemoMembers = updatedMembers.filter((m) => m.element === 'Anemo');
      const swirlOwner = anemoMembers[0];
      const swirlTargetEl =
        updatedMembers.find(
          (m) => m.element === 'Pyro' || m.element === 'Hydro' || m.element === 'Electro' || m.element === 'Cryo',
        )?.element ?? 'Pyro';
      if (swirlOwner) {
        const triggerStats = byCharacter[swirlOwner.characterId].combatBuffedStats;
        const vvBonus = swirlOwner.active4pcSets.includes('Viridescent Venerer') ? 60 : 0;
        const swirlPerHit = calculateTransformativeReactionDamage({
          reaction: 'swirl',
          triggerLevel: swirlOwner.level,
          em: triggerStats.eleMas,
          reactionBonusPct: vvBonus,
          enemyBaseResPct: scenario.baseResistances[swirlTargetEl] ?? 10,
          resShredPct: resShredByElement[swirlTargetEl] ?? 0,
        });
        const swirlTotal = swirlPerHit * 4 * Math.min(2, scenario.enemyCount);
        reactionTotals.Swirl += swirlTotal;
        totalTheoreticalDamage += swirlTotal;
        totalPracticalDamage += swirlTotal;
        byCharacter[swirlOwner.characterId].reactionDamage += Math.round(swirlTotal);
        byCharacter[swirlOwner.characterId].totalDamage += Math.round(swirlTotal);
        byCharacter[swirlOwner.characterId].dps = Math.round(
          byCharacter[swirlOwner.characterId].totalDamage / rotationSec,
        );
      }
    }

    // 6. Finalize damage shares & buff uptimes
    for (const c of Object.values(byCharacter)) {
      c.damageSharePct =
        totalTheoreticalDamage > 0
          ? Math.round((c.totalDamage / totalTheoreticalDamage) * 1000) / 10
          : 0;
    }

    const buffUptimes: BuffUptimeEntry[] = resolvedEffects.activeEffects.map((r) => ({
      effectId: r.effect.id,
      sourceName: r.effect.source.name,
      effectType: r.effect.effectType,
      magnitude: r.resolvedValue,
      uptimeRatio: Math.round(r.uptimeRatio * 1000) / 1000,
      recipients: r.targetCharacterIds,
      snapshotMode: r.effect.snapshotBehavior,
    }));

    // 7. Rotation reliability & practical DPS
    let reliabilityScore = 100;
    for (const id of energy.deficitCharacterIds) {
      const ev = energy.byCharacter[id];
      const deficit = Math.max(0, ev.requiredErPct - ev.equippedErPct);
      reliabilityScore -= Math.min(35, Math.round(deficit * 0.55));
    }
    const rotationReliabilityScore = Math.max(10, Math.min(100, reliabilityScore));

    // Apply modest rotation-extension friction on top of Burst uptime scaling when ER deficits exist
    const erPenaltyMult = energy.allSufficient ? 1 : Math.max(0.75, rotationReliabilityScore / 100);
    const practicalRotationDamage = totalPracticalDamage * erPenaltyMult;

    return {
      totalRotationDamage: Math.round(totalTheoreticalDamage),
      theoreticalDps: Math.round(totalTheoreticalDamage / rotationSec),
      practicalDps: Math.round(practicalRotationDamage / rotationSec),
      effectiveRotationDurationSec: rotationSec,
      rotationSummary: synthesizedRotation.summaryString,
      synthesizedRotation,
      byCharacter,
      reactionTotals: Object.fromEntries(
        Object.entries(reactionTotals).map(([k, v]) => [k, Math.round(v)]),
      ),
      buffUptimes,
      energy,
      rotationReliabilityScore,
      comfortScore: comfortScoreBase,
      confidence: evalConfidence,
      unsupportedMechanics: resolvedEffects.unsupportedMechanics,
    };
  };

  return {
    baseSnapshot,
    scenario,
    actionHitsByChar,
    synthesizedRotation,
    evaluate,
  };
}

/**
 * Convenience single-shot team combat evaluator.
 */
export async function evaluateTeamCombat(
  snapshot: TeamBuildSnapshot,
  scenario: CombatScenarioConfig,
  erSafetyMarginPct = 5,
): Promise<TeamCombatEvaluation> {
  const compiled = await compileTeamCombatModel(snapshot, scenario, { erSafetyMarginPct });
  return compiled.evaluate(undefined, erSafetyMarginPct);
}
