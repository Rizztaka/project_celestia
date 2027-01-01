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

type ReactionBonusScope =
  | 'vaporize'
  | 'melt'
  | 'aggravate'
  | 'spread'
  | 'overload'
  | 'electrocharged'
  | 'superconduct'
  | 'swirl'
  | 'bloom'
  | 'hyperbloom'
  | 'burgeon'
  | 'burning';

/**
 * Maps reaction-bonus effects to the exact reactions they modify in Genshin Impact.
 * Effects omitted from this map apply universally to all reaction bonus buckets.
 */
const REACTION_BONUS_SCOPES: Record<string, readonly ReactionBonusScope[]> = {
  set_vv_4pc_swirl: ['swirl'],
  set_crimson_4pc_rxn: ['vaporize', 'melt'],
  set_crimson_4pc_transformative: ['overload', 'burgeon', 'burning'],
  set_fopl_4pc_base: ['bloom', 'hyperbloom', 'burgeon'],
  set_fopl_4pc_stacks: ['bloom', 'hyperbloom', 'burgeon'],
  set_thundering_fury_4pc_rxn: ['overload', 'electrocharged', 'superconduct', 'hyperbloom'],
  set_thundering_fury_4pc_aggravate: ['aggravate'],
  char_nilou_a4_bountiful: ['bloom'],
  set_disenchantment_4pc_sc: ['superconduct'],
};

/**
 * Restricts certain flat additive damage buffs to the exact talent types they affect.
 */
const FLAT_DMG_ATTACK_TYPE_SCOPES: Record<string, readonly ActionHitSpec['attackType'][]> = {
  char_arlecchino_masque_avg: ['normal'],
  char_clorinde_a1_flat: ['normal', 'burst'],
  char_traveler_cryo_a1_flat: ['normal', 'charged', 'plunge'],
  char_aino_a4_burst: ['burst'],
  char_cyno_a4_na: ['normal'],
  char_xianyun_a4_plunge: ['plunge'],
  char_zhongli_a4_burst: ['burst'],
  set_echoes_4pc_na: ['normal'],
  wep_light_foliar_flat: ['normal', 'skill'],
};

/**
 * Restricts certain DEF ignore effects to the exact talent types they affect
 * (e.g., Raiden C2 Steelbreaker applies only to Burst hits, never Skill hits).
 */
const DEF_IGNORE_ATTACK_TYPE_SCOPES: Record<string, readonly ActionHitSpec['attackType'][]> = {
  char_raiden_c2_def_ignore: ['burst'],
};

interface CharacterCombatModifiers {
  buffedStats: CharacterStatBreakdown;
  normalDmgPct: number;
  chargedDmgPct: number;
  plungeDmgPct: number;
  skillDmgPct: number;
  burstDmgPct: number;
  /** Generic unscoped reaction DMG bonus applying to all reactions. */
  reactionBonusPct: number;
  /** Reaction-specific bonuses keyed by exact reaction tag (prevents cross-leakage like VV into Vape). */
  scopedReactionBonusPct: Partial<Record<ReactionBonusScope, number>>;
  defIgnorePct: number;
  /** Attack-type-scoped DEF ignore percentages (e.g., Raiden C2 Steelbreaker on Burst hits only). */
  scopedDefIgnorePct: Partial<Record<ActionHitSpec['attackType'], number>>;
  /** Universal flat DMG added before DMG%/CRIT/DEF/RES. */
  flatDamageAdd: number;
  /** Attack-type-scoped flat DMG additions (e.g. Echoes NA, Arlecchino Masque NA, Foliar Incision NA/E). */
  scopedFlatDamageAdd: Partial<Record<ActionHitSpec['attackType'], number>>;
  activeBuffIds: string[];
}

function getScopedReactionBonus(
  mod: CharacterCombatModifiers,
  reaction: ReactionBonusScope,
): number {
  return mod.reactionBonusPct + (mod.scopedReactionBonusPct[reaction] ?? 0);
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
  'char_xiao_a1_dmg',
  'char_lyney_a4_dmg',
  'char_arlecchino_a4_pyro',
  'char_navia_a1_dmg',
  'char_wriothesley_a4_atk',
  'char_varesa_a4_atk',
  'char_skirk_c2_atk',
  'char_shenhe_e_quill',
  'char_emilie_a4_dmg',
  'char_escoffier_c1_cryo_cd',
  'char_xianyun_a4_plunge',
  'set_golden_troupe_4pc_skill',
  'set_blizzard_4pc_cr',
  'set_long_nights_oath_4pc',
  'set_finale_galleries_4pc',
  'set_unfinished_reverie_4pc',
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
  const scopedReactionBonusPct: Partial<Record<ReactionBonusScope, number>> = {};
  let defIgnorePct = 0;
  const scopedDefIgnorePct: Partial<Record<ActionHitSpec['attackType'], number>> = {};
  let flatDamageAdd = 0;
  const scopedFlatDamageAdd: Partial<Record<ActionHitSpec['attackType'], number>> = {};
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
        if (matchesElementFilter(eff, member.element)) {
          stats.atkPct += v;
        }
        break;
      case 'def':
        stats.flatDef += v;
        break;
      case 'def_':
        stats.defPct += v;
        break;
      case 'eleMas':
        if (matchesElementFilter(eff, member.element)) {
          stats.eleMas += v;
        }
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
      case 'reaction_dmg_': {
        const scopes = REACTION_BONUS_SCOPES[eff.id];
        if (scopes && scopes.length > 0) {
          for (const scope of scopes) {
            scopedReactionBonusPct[scope] = (scopedReactionBonusPct[scope] ?? 0) + v;
          }
        } else {
          reactionBonusPct += v;
        }
        break;
      }
      case 'defIgnore_': {
        const types = DEF_IGNORE_ATTACK_TYPE_SCOPES[eff.id];
        if (types && types.length > 0) {
          for (const t of types) {
            scopedDefIgnorePct[t] = (scopedDefIgnorePct[t] ?? 0) + v;
          }
        } else {
          defIgnorePct += v;
        }
        break;
      }
      case 'flatDamageAdd': {
        if (!matchesElementFilter(eff, member.element)) {
          break;
        }
        const types = FLAT_DMG_ATTACK_TYPE_SCOPES[eff.id];
        if (types && types.length > 0) {
          for (const t of types) {
            scopedFlatDamageAdd[t] = (scopedFlatDamageAdd[t] ?? 0) + v;
          }
        } else {
          flatDamageAdd += v;
        }
        break;
      }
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
    scopedReactionBonusPct,
    defIgnorePct,
    scopedDefIgnorePct,
    flatDamageAdd,
    scopedFlatDamageAdd,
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
    const rxnAssump = scenario.reactionAssumptions;
    const reactionModelNotes: string[] = [];
    let defReductionPct = 0;
    const resShredByElement: Partial<Record<Element | 'Physical', number>> = {};

    // Superconduct inherently shreds enemy Physical RES by 40% for 12s when Cryo + Electro react.
    const superconductProcs =
      flags.hasCryo && flags.hasElectro
        ? (rxnAssump.superconductProcsPerRotation ?? 4)
        : 0;
    if (superconductProcs > 0) {
      resShredByElement.Physical = (resShredByElement.Physical ?? 0) + 40;
      reactionModelNotes.push('Superconduct active: -40% enemy Physical RES shred applied.');
    }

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
      Bloom: 0,
      Burgeon: 0,
      Overload: 0,
      ElectroCharged: 0,
      Superconduct: 0,
      Swirl: 0,
    };

    const aoeCountDirect = Math.min(2.5, Math.max(1, 1 + (scenario.enemyCount - 1) * 0.65));
    const aoeCountTransf = Math.min(2, Math.max(1, scenario.enemyCount));
    if (scenario.enemyCount > 1) {
      reactionModelNotes.push(
        `AoE scaling (${scenario.enemyCount} enemies): direct/amp/quicken ×${aoeCountDirect.toFixed(2)} (blend capped at 2.5); AoE transformative ×${aoeCountTransf} (capped at 2); Hyperbloom strictly ×1 (single-target).`,
      );
    }

    let totalTheoreticalDamage = 0;
    let totalPracticalDamage = 0;
    let evalConfidence: EffectConfidence = worseConfidence(resolvedEffects.confidence, energy.confidence);
    const modsByChar: Record<string, { theory: CharacterCombatModifiers; practical: CharacterCombatModifiers }> = {};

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

      modsByChar[m.characterId] = { theory: modTheory, practical: modPractical };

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
          const flatAdd = mod.flatDamageAdd + (mod.scopedFlatDamageAdd[hit.attackType] ?? 0);
          const baseDmg = hit.multiplier * statVal + flatAdd;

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
            mod.defIgnorePct + (mod.scopedDefIgnorePct[hit.attackType] ?? 0),
          );
          const resMult = calculateEffectiveResMultiplier(
            scenario.baseResistances[hit.element] ?? 10,
            resShredByElement[hit.element] ?? 0,
          );

          // Additive reactions (Aggravate / Spread)
          let quickenExtra = 0;
          if (hit.canReact && flags.hasDendro && flags.hasElectro && rxnAssump.quickenUptime > 0) {
            if (hit.element === 'Electro') {
              quickenExtra =
                calculateQuickenFlatBonus(
                  'aggravate',
                  m.level,
                  mod.buffedStats.eleMas,
                  getScopedReactionBonus(mod, 'aggravate'),
                ) *
                hit.reactionShare *
                rxnAssump.quickenUptime;
            } else if (hit.element === 'Dendro') {
              quickenExtra =
                calculateQuickenFlatBonus(
                  'spread',
                  m.level,
                  mod.buffedStats.eleMas,
                  getScopedReactionBonus(mod, 'spread'),
                ) *
                hit.reactionShare *
                rxnAssump.quickenUptime;
            }
          }

          // Amplifying reactions (Vaporize / Melt)
          let ampAvgMult = 1;
          let ampType: 'Vaporize' | 'Melt' | null = null;
          if (hit.canReact) {
            if (hit.element === 'Pyro' && flags.hasHydro && rxnAssump.vaporizeUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'vaporize',
                'Pyro',
                mod.buffedStats.eleMas,
                getScopedReactionBonus(mod, 'vaporize'),
              );
              const share = Math.min(1, hit.reactionShare * rxnAssump.vaporizeUptime);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Vaporize';
            } else if (hit.element === 'Pyro' && flags.hasCryo && !flags.hasHydro && rxnAssump.meltUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'melt',
                'Pyro',
                mod.buffedStats.eleMas,
                getScopedReactionBonus(mod, 'melt'),
              );
              const share = Math.min(1, hit.reactionShare * rxnAssump.meltUptime);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Melt';
            } else if (hit.element === 'Cryo' && flags.hasPyro && rxnAssump.meltUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'melt',
                'Cryo',
                mod.buffedStats.eleMas,
                getScopedReactionBonus(mod, 'melt'),
              );
              const share = Math.min(1, hit.reactionShare * rxnAssump.meltUptime);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Melt';
            } else if (hit.element === 'Hydro' && flags.hasPyro && rxnAssump.vaporizeUptime > 0) {
              const rxnMult = calculateAmplifyingReactionMultiplier(
                'vaporize',
                'Hydro',
                mod.buffedStats.eleMas,
                getScopedReactionBonus(mod, 'vaporize'),
              );
              const share = Math.min(1, hit.reactionShare * rxnAssump.vaporizeUptime * 0.35);
              ampAvgMult = 1 - share + share * rxnMult;
              ampType = 'Vaporize';
            }
          }

          const hitUptimeFactor = hit.attackType === 'burst' ? burstFactor : 1;
          const rawDirect = baseDmg * dmgMult * critMult * defMult * resMult * hit.hitsPerRotation * hitUptimeFactor * aoeCountDirect;
          const quickenAdded = quickenExtra * dmgMult * critMult * defMult * resMult * hit.hitsPerRotation * hitUptimeFactor * aoeCountDirect;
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

    // 5. Team Transformative Reactions (Hyperbloom, Bloom/Bountiful, Burgeon, Overload, EC, Superconduct, Swirl)
    const addTransformativeDamage = (
      ownerId: string,
      bucket: keyof typeof reactionTotals,
      amount: number,
    ) => {
      if (amount <= 0) return;
      reactionTotals[bucket] += amount;
      totalTheoreticalDamage += amount;
      totalPracticalDamage += amount;
      byCharacter[ownerId].reactionDamage += Math.round(amount);
      byCharacter[ownerId].totalDamage += Math.round(amount);
      byCharacter[ownerId].dps = Math.round(byCharacter[ownerId].totalDamage / rotationSec);
    };

    const pickHighestEm = (candidates: ResolvedCharacterBuild[]): ResolvedCharacterBuild | undefined =>
      [...candidates].sort(
        (a, b) =>
          (byCharacter[b.characterId]?.combatBuffedStats.eleMas ?? b.staticStats.eleMas) -
          (byCharacter[a.characterId]?.combatBuffedStats.eleMas ?? a.staticStats.eleMas),
      )[0];

    // 5a. Hyperbloom (strictly single-target homing cores)
    if (flags.hasDendro && flags.hasHydro && flags.hasElectro && rxnAssump.hyperbloomSeedsPerRotation > 0) {
      const primaryTrigger = pickHighestEm(updatedMembers.filter((m) => m.element === 'Electro'));
      if (primaryTrigger) {
        const triggerStats = byCharacter[primaryTrigger.characterId].combatBuffedStats;
        const rxnBonus = getScopedReactionBonus(modsByChar[primaryTrigger.characterId].practical, 'hyperbloom');
        const seedDmg = calculateTransformativeReactionDamage({
          reaction: 'hyperbloom',
          triggerLevel: primaryTrigger.level,
          em: triggerStats.eleMas,
          reactionBonusPct: rxnBonus,
          enemyBaseResPct: scenario.baseResistances.Dendro ?? 10,
          resShredPct: resShredByElement.Dendro ?? 0,
        });
        addTransformativeDamage(
          primaryTrigger.characterId,
          'Hyperbloom',
          seedDmg * rxnAssump.hyperbloomSeedsPerRotation,
        );
      }
    }

    // 5b. Burgeon (AoE Dendro cores triggered by Pyro; default 0 if Hyperbloom already consumes cores)
    const burgeonSeeds =
      flags.hasDendro && flags.hasHydro && flags.hasPyro
        ? (rxnAssump.burgeonSeedsPerRotation ?? (flags.hasElectro ? 0 : 8))
        : 0;
    if (burgeonSeeds > 0) {
      const pyroTrigger = pickHighestEm(updatedMembers.filter((m) => m.element === 'Pyro'));
      if (pyroTrigger) {
        const triggerStats = byCharacter[pyroTrigger.characterId].combatBuffedStats;
        const rxnBonus = getScopedReactionBonus(modsByChar[pyroTrigger.characterId].practical, 'burgeon');
        const seedDmg = calculateTransformativeReactionDamage({
          reaction: 'burgeon',
          triggerLevel: pyroTrigger.level,
          em: triggerStats.eleMas,
          reactionBonusPct: rxnBonus,
          enemyBaseResPct: scenario.baseResistances.Dendro ?? 10,
          resShredPct: resShredByElement.Dendro ?? 0,
        });
        addTransformativeDamage(pyroTrigger.characterId, 'Burgeon', seedDmg * burgeonSeeds * aoeCountTransf);
      }
    }

    // 5c. Bloom / Nilou Bountiful Cores (pure Hydro/Dendro with Nilou grants Golden Chalice A4 bonus)
    const isNilouPureTeam =
      updatedMembers.some((m) => m.characterId === 'Nilou') &&
      updatedMembers.every((m) => m.element === 'Hydro' || m.element === 'Dendro') &&
      flags.hasHydro &&
      flags.hasDendro;
    const bountifulActive =
      isNilouPureTeam && (rxnAssump.bountifulCoreEnabled ?? true);
    const bloomSeeds =
      flags.hasDendro && flags.hasHydro
        ? (rxnAssump.bloomSeedsPerRotation ??
            (bountifulActive ? 12 : flags.hasElectro || flags.hasPyro ? 0 : 6))
        : 0;
    if (bloomSeeds > 0) {
      const bloomTrigger = pickHighestEm(
        updatedMembers.filter((m) => m.element === 'Hydro' || m.element === 'Dendro'),
      );
      if (bloomTrigger) {
        const triggerStats = byCharacter[bloomTrigger.characterId].combatBuffedStats;
        const rxnBonus = getScopedReactionBonus(modsByChar[bloomTrigger.characterId].practical, 'bloom');
        const seedDmg = calculateTransformativeReactionDamage({
          reaction: 'bloom',
          triggerLevel: bloomTrigger.level,
          em: triggerStats.eleMas,
          reactionBonusPct: rxnBonus,
          enemyBaseResPct: scenario.baseResistances.Dendro ?? 10,
          resShredPct: resShredByElement.Dendro ?? 0,
        });
        addTransformativeDamage(bloomTrigger.characterId, 'Bloom', seedDmg * bloomSeeds * aoeCountTransf);
        if (bountifulActive) {
          reactionModelNotes.push(
            `Nilou Bountiful Cores active: ${bloomSeeds} cores × AoE (${aoeCountTransf}) with Golden Chalice A4 bonus (+${Math.round(rxnBonus)}%).`,
          );
        }
      }
    }

    // 5d. Overload (Pyro + Electro; post-5.2 base multiplier 2.75)
    const overloadProcs =
      flags.hasPyro && flags.hasElectro
        ? (rxnAssump.overloadProcsPerRotation ?? 8)
        : 0;
    if (overloadProcs > 0) {
      const overloadTrigger = pickHighestEm(
        updatedMembers.filter((m) => m.element === 'Pyro' || m.element === 'Electro'),
      );
      if (overloadTrigger) {
        const triggerStats = byCharacter[overloadTrigger.characterId].combatBuffedStats;
        const rxnBonus = getScopedReactionBonus(modsByChar[overloadTrigger.characterId].practical, 'overload');
        const overloadPerHit = calculateTransformativeReactionDamage({
          reaction: 'overload',
          triggerLevel: overloadTrigger.level,
          em: triggerStats.eleMas,
          reactionBonusPct: rxnBonus,
          enemyBaseResPct: scenario.baseResistances.Pyro ?? 10,
          resShredPct: resShredByElement.Pyro ?? 0,
        });
        addTransformativeDamage(
          overloadTrigger.characterId,
          'Overload',
          overloadPerHit * overloadProcs * aoeCountTransf,
        );
      }
    }

    // 5e. Electro-Charged (Hydro + Electro; post-5.2 base multiplier 2.0)
    const ecProcs =
      flags.hasHydro && flags.hasElectro
        ? (rxnAssump.electroChargedProcsPerRotation ?? 6)
        : 0;
    if (ecProcs > 0) {
      const ecTrigger = pickHighestEm(
        updatedMembers.filter((m) => m.element === 'Electro' || m.element === 'Hydro'),
      );
      if (ecTrigger) {
        const triggerStats = byCharacter[ecTrigger.characterId].combatBuffedStats;
        const rxnBonus = getScopedReactionBonus(modsByChar[ecTrigger.characterId].practical, 'electrocharged');
        const ecPerTick = calculateTransformativeReactionDamage({
          reaction: 'electrocharged',
          triggerLevel: ecTrigger.level,
          em: triggerStats.eleMas,
          reactionBonusPct: rxnBonus,
          enemyBaseResPct: scenario.baseResistances.Electro ?? 10,
          resShredPct: resShredByElement.Electro ?? 0,
        });
        addTransformativeDamage(ecTrigger.characterId, 'ElectroCharged', ecPerTick * ecProcs * aoeCountTransf);
      }
    }

    // 5f. Superconduct (Cryo + Electro; deals Cryo DMG + applies -40% Physical RES shred above)
    if (superconductProcs > 0) {
      const scTrigger = pickHighestEm(
        updatedMembers.filter((m) => m.element === 'Cryo' || m.element === 'Electro'),
      );
      if (scTrigger) {
        const triggerStats = byCharacter[scTrigger.characterId].combatBuffedStats;
        const rxnBonus = getScopedReactionBonus(modsByChar[scTrigger.characterId].practical, 'superconduct');
        const scPerHit = calculateTransformativeReactionDamage({
          reaction: 'superconduct',
          triggerLevel: scTrigger.level,
          em: triggerStats.eleMas,
          reactionBonusPct: rxnBonus,
          enemyBaseResPct: scenario.baseResistances.Cryo ?? 10,
          resShredPct: resShredByElement.Cryo ?? 0,
        });
        addTransformativeDamage(scTrigger.characterId, 'Superconduct', scPerHit * superconductProcs * aoeCountTransf);
      }
    }

    // 5g. Swirl (multi-PECH / double-swirl attribution instead of hardcoding first PECH member & flat 4 hits)
    const pechPresent = (['Pyro', 'Hydro', 'Electro', 'Cryo'] as Element[]).filter(
      (el) => (flags.elementCounts[el] ?? 0) > 0,
    );
    if (flags.hasAnemo && rxnAssump.swirlEnabled && pechPresent.length > 0) {
      const swirlOwner = pickHighestEm(updatedMembers.filter((m) => m.element === 'Anemo'));
      if (swirlOwner) {
        const triggerStats = byCharacter[swirlOwner.characterId].combatBuffedStats;
        const swirlBonus = getScopedReactionBonus(modsByChar[swirlOwner.characterId].practical, 'swirl');
        const swirledElements = pechPresent.slice(0, 2);
        const procsPerEl = rxnAssump.swirlProcsPerElement ?? (swirledElements.length >= 2 ? 3 : 4);
        let swirlTotal = 0;
        for (const el of swirledElements) {
          const perHit = calculateTransformativeReactionDamage({
            reaction: 'swirl',
            triggerLevel: swirlOwner.level,
            em: triggerStats.eleMas,
            reactionBonusPct: swirlBonus,
            enemyBaseResPct: scenario.baseResistances[el] ?? 10,
            resShredPct: resShredByElement[el] ?? 0,
          });
          swirlTotal += perHit * procsPerEl * aoeCountTransf;
        }
        addTransformativeDamage(swirlOwner.characterId, 'Swirl', swirlTotal);
        reactionModelNotes.push(
          `Swirl model (${swirlOwner.name}): ${swirledElements.join(' + ')} (${procsPerEl} procs/element × ${aoeCountTransf} target(s), +${Math.round(swirlBonus)}% Swirl DMG).`,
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
      sourceCharacterId: r.sourceCharacterId,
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
      reactionModelNotes,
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
