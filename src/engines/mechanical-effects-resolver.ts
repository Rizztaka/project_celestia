import type { Element } from '../types/genshin';
import type {
  CombatScenarioConfig,
  EffectConfidence,
  MechanicalEffect,
  ResolvedCharacterBuild,
  TeamBuildSnapshot,
} from '../types/team-optimizer';
import { getEffectsBySource } from '../data/mechanical-effects';
import { isNightsoulCharacter } from './combat-mechanics';
import {
  CHARACTER_SYNERGY_TRAITS,
  isHealerCharacter,
  isShielderCharacter,
} from './team-rules';

export interface ResolvedMechanicalEffect {
  effect: MechanicalEffect;
  sourceCharacterId: string;
  targetCharacterIds: string[];
  resolvedValue: number;
  isConditional: boolean;
  conditionMet: boolean;
  uptimeRatio: number;
  reason?: string;
}

export interface SuppressedMechanicalEffect {
  effect: MechanicalEffect;
  sourceCharacterId: string;
  reason: string;
}

export interface TeamMechanicalFlags {
  elementCounts: Partial<Record<Element, number>>;
  hasHealer: boolean;
  hasShielder: boolean;
  hasNightsoul: boolean;
  moonsignLevel: number;
  hasAnemo: boolean;
  hasPyro: boolean;
  hasHydro: boolean;
  hasCryo: boolean;
  hasElectro: boolean;
  hasDendro: boolean;
  hasGeo: boolean;
  rotationDurationSeconds: number;
}

export interface ResolvedTeamEffects {
  activeEffects: ResolvedMechanicalEffect[];
  suppressedEffects: SuppressedMechanicalEffect[];
  unsupportedMechanics: string[];
  confidence: EffectConfidence;
  teamFlags: TeamMechanicalFlags;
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

function getDynamicStatValue(member: ResolvedCharacterBuild, stat: NonNullable<MechanicalEffect['dynamicScaling']>['stat']): number {
  switch (stat) {
    case 'baseAtk':
      return member.staticStats.baseAtk;
    case 'hp':
      return member.staticStats.totalHp;
    case 'atk':
      return member.staticStats.totalAtk;
    case 'def':
      return member.staticStats.totalDef;
    case 'eleMas':
      return member.staticStats.eleMas;
    case 'enerRech_':
      return member.staticStats.enerRechPct;
    default:
      return 0;
  }
}

function computeEffectValue(
  effect: MechanicalEffect,
  sourceMember: ResolvedCharacterBuild | null,
  team: TeamBuildSnapshot,
  flags: TeamMechanicalFlags,
): number {
  let baseValue = effect.value;
  if (effect.refinementValues && sourceMember?.weapon) {
    const idx = Math.max(0, Math.min(4, (sourceMember.weapon.refinement || 1) - 1));
    baseValue = effect.refinementValues[idx] ?? effect.value;
  }

  // Moonsign scaling: Nascent Gleam (level 1) grants 50%, Ascendant Gleam (level 2+) grants 100%.
  if (effect.condition.trigger === 'moonsign_level') {
    baseValue = flags.moonsignLevel >= 2 ? baseValue : baseValue * 0.5;
  }

  if (effect.dynamicScaling && sourceMember) {
    let rawStat = getDynamicStatValue(sourceMember, effect.dynamicScaling.stat);
    if (effect.id === 'char_nahida_a1_em') {
      rawStat = Math.max(...team.members.map((m) => m.staticStats.eleMas), rawStat);
    }
    const aboveThreshold = Math.max(0, rawStat - (effect.dynamicScaling.thresholdMin ?? 0));
    let dynamicBonus = aboveThreshold * effect.dynamicScaling.ratio;

    if (effect.id === 'char_hutao_e_atk') {
      dynamicBonus = Math.min(dynamicBonus, sourceMember.staticStats.baseAtk * 4);
    }
    // Refinement-scaled dynamic weapons (avoid hardcoding R1 ratios).
    if (sourceMember.weapon) {
      const rIdx = Math.max(0, Math.min(4, (sourceMember.weapon.refinement || 1) - 1));
      if (effect.id === 'wep_engulfing_atk') {
        const ratios = [0.28, 0.35, 0.42, 0.49, 0.56];
        const caps = [80, 90, 100, 110, 120];
        dynamicBonus = Math.min(aboveThreshold * ratios[rIdx], caps[rIdx]);
        return Math.round((baseValue + dynamicBonus) * 100) / 100;
      }
      if (effect.id === 'wep_light_foliar_flat') {
        const ratios = [1.2, 1.5, 1.8, 2.1, 2.4];
        dynamicBonus = aboveThreshold * ratios[rIdx];
        return Math.round((baseValue + dynamicBonus) * 100) / 100;
      }
      if (effect.id === 'wep_peak_patrol_team_dmg') {
        const ratios = [0.008, 0.01, 0.012, 0.014, 0.016];
        const caps = [25.6, 32, 38.4, 44.8, 51.2];
        dynamicBonus = Math.min(aboveThreshold * ratios[rIdx], caps[rIdx]);
        return Math.round((baseValue + dynamicBonus) * 100) / 100;
      }
    }
    if (effect.dynamicScaling.maxValue !== undefined) {
      dynamicBonus = Math.min(dynamicBonus, effect.dynamicScaling.maxValue);
    }
    return Math.round((baseValue + dynamicBonus) * 100) / 100;
  }

  return Math.round(baseValue * 100) / 100;
}

function evaluateEffectCondition(
  effect: MechanicalEffect,
  sourceMember: ResolvedCharacterBuild | null,
  team: TeamBuildSnapshot,
  flags: TeamMechanicalFlags,
  scenario: CombatScenarioConfig,
): { met: boolean; reason?: string } {
  const { condition } = effect;

  if (effect.constellationRequired !== undefined && sourceMember) {
    if (sourceMember.constellation < effect.constellationRequired) {
      return {
        met: false,
        reason: `Requires ${sourceMember.name} C${effect.constellationRequired} (current C${sourceMember.constellation}).`,
      };
    }
  }

  if (effect.ascensionRequired !== undefined && sourceMember) {
    if (sourceMember.ascension < effect.ascensionRequired) {
      return {
        met: false,
        reason: `Requires ${sourceMember.name} Ascension ${effect.ascensionRequired} (current A${sourceMember.ascension}).`,
      };
    }
  }

  if (condition.requiredElementCount) {
    for (const [el, needed] of Object.entries(condition.requiredElementCount)) {
      const actual = flags.elementCounts[el as Element] ?? 0;
      if (actual < (needed ?? 0)) {
        return { met: false, reason: `Requires ${needed}+ ${el} party members (team has ${actual}).` };
      }
    }
  }

  if (condition.exclusiveElements && condition.exclusiveElements.length > 0) {
    const allowed = new Set<Element>(condition.exclusiveElements);
    const violating = team.members.filter((m) => !allowed.has(m.element));
    if (violating.length > 0) {
      return {
        met: false,
        reason: `Requires strictly ${condition.exclusiveElements.join('/')} team; blocked by ${violating.map((m) => `${m.name} (${m.element})`).join(', ')}.`,
      };
    }
  }

  if (condition.requiresShield && !flags.hasShielder) {
    return { met: false, reason: 'Requires an active shielder on the team.' };
  }

  if (condition.requiresHealer && !flags.hasHealer) {
    return { met: false, reason: 'Requires a healer on the team.' };
  }

  if (condition.requiresNightsoul) {
    const memberHasNightsoul = sourceMember ? isNightsoulCharacter({ id: sourceMember.characterId }) : flags.hasNightsoul;
    if (!memberHasNightsoul) {
      return { met: false, reason: 'Requires holder to trigger Nightsoul Blessing state.' };
    }
  }

  if (condition.minMoonsignLevel !== undefined && flags.moonsignLevel < condition.minMoonsignLevel) {
    return {
      met: false,
      reason: `Requires Moonsign Gleam >= ${condition.minMoonsignLevel} (team has ${flags.moonsignLevel}).`,
    };
  }

  // Reaction/element-specific practical triggers
  if (effect.stacking.stackKey === 'vv_4pc_shred' || effect.stacking.stackKey === 'vv_4pc_swirl') {
    const hasSwirlable = flags.hasPyro || flags.hasHydro || flags.hasElectro || flags.hasCryo;
    if (!sourceMember || sourceMember.element !== 'Anemo' || !hasSwirlable || !scenario.reactionAssumptions.swirlEnabled) {
      return { met: false, reason: 'Viridescent Venerer requires an Anemo holder swirling Pyro/Hydro/Electro/Cryo.' };
    }
  }

  if (effect.id === 'char_nahida_c2_def_shred') {
    if (!flags.hasDendro || !flags.hasElectro || scenario.reactionAssumptions.quickenUptime <= 0) {
      return { met: false, reason: 'Quicken DEF shred requires Dendro + Electro reaction uptime.' };
    }
  }

  if (effect.stacking.stackKey === 'blizzard_4pc_cr' && (!flags.hasCryo || flags.hasPyro)) {
    // Melt teams rarely preserve Cryo aura reliably for full 4pc Blizzard uptime; still allow partial if Cryo+Hydro
    if (!flags.hasCryo) {
      return { met: false, reason: 'Blizzard Strayer 4pc requires Cryo aura on enemy.' };
    }
  }

  if (effect.id === 'set_unfinished_reverie_4pc' && !(flags.hasPyro && flags.hasDendro)) {
    return { met: false, reason: 'Unfinished Reverie 4pc requires Burning aura (Pyro + Dendro).' };
  }

  if (
    effect.id === 'set_fopl_4pc_base' ||
    effect.id === 'set_fopl_4pc_stacks'
  ) {
    if (!(flags.hasDendro && flags.hasHydro)) {
      return { met: false, reason: 'Flower of Paradise Lost 4pc requires Bloom/Hyperbloom/Burgeon (Dendro + Hydro).' };
    }
  }

  if (effect.id === 'set_archaic_petra_4pc' && !flags.hasGeo) {
    return { met: false, reason: 'Archaic Petra 4pc requires Crystallize shard creation (Geo).' };
  }

  return { met: true };
}

function resolveTargetCharacterIds(
  effect: MechanicalEffect,
  sourceMember: ResolvedCharacterBuild | null,
  team: TeamBuildSnapshot,
): string[] {
  if (effect.recipient === 'enemy') {
    return [];
  }

  const allIds = team.members.map((m) => m.characterId);
  if (effect.recipient === 'self') {
    return sourceMember ? [sourceMember.characterId] : [];
  }

  if (effect.recipient === 'other_teammates') {
    return sourceMember ? allIds.filter((id) => id !== sourceMember.characterId) : allIds;
  }

  if (effect.id === 'wep_ttds_atk' && sourceMember) {
    const others = team.members.filter((m) => m.characterId !== sourceMember.characterId);
    const dpsCandidates = others.filter((m) => {
      const tags = CHARACTER_SYNERGY_TRAITS[m.characterId] ?? [];
      return tags.includes('On-Field') || tags.includes('Carry') || tags.includes('ATK-Scaler') || !isHealerCharacter(m.characterId);
    });
    const chosen = dpsCandidates.length > 0 ? dpsCandidates : others;
    // TTDS buffs only a single target on swap; prioritize the first primary non-support teammate.
    return chosen.length > 0 ? [chosen[0].characterId] : [];
  }

  if (effect.targetElementFilter) {
    const filtered = team.members
      .filter((m) => m.element === effect.targetElementFilter || effect.recipient === 'active_character')
      .map((m) => m.characterId);
    return filtered.length > 0 ? filtered : allIds;
  }

  return allIds;
}

function computeUptimeRatio(effect: MechanicalEffect, rotationSec: number): number {
  if (effect.durationSeconds >= 90) {
    return 1;
  }
  // Self-refreshed buffs with no cooldown (e.g. Marechaussee Hunter, Obsidian Codex, Whimsy) maintain near-full uptime during the holder's damage window.
  if (effect.cooldownSeconds <= 0) {
    if (effect.recipient === 'self' || effect.durationSeconds >= 6) {
      return effect.durationSeconds >= 8 ? 0.95 : 0.9;
    }
    return Math.min(1, Math.max(0.65, effect.durationSeconds / Math.max(1, rotationSec * 0.5)));
  }
  const effectiveCycle = Math.max(rotationSec, effect.cooldownSeconds);
  return Math.max(0.2, Math.min(1, effect.durationSeconds / Math.max(1, effectiveCycle)));
}

function computeTeamFlags(team: TeamBuildSnapshot, scenario: CombatScenarioConfig): TeamMechanicalFlags {
  const elementCounts: Partial<Record<Element, number>> = {};
  let hasHealer = false;
  let hasShielder = false;
  let hasNightsoul = false;
  let moonsignLevel = 0;

  for (const m of team.members) {
    elementCounts[m.element] = (elementCounts[m.element] ?? 0) + 1;
    if (isHealerCharacter(m.characterId)) hasHealer = true;
    if (isShielderCharacter(m.characterId)) hasShielder = true;
    if (isNightsoulCharacter({ id: m.characterId })) hasNightsoul = true;
    const tags = CHARACTER_SYNERGY_TRAITS[m.characterId] ?? [];
    if (tags.includes('Moonsign') || tags.includes('Nod-Krai')) {
      moonsignLevel += 1;
    }
  }

  return {
    elementCounts,
    hasHealer,
    hasShielder,
    hasNightsoul,
    moonsignLevel,
    hasAnemo: (elementCounts.Anemo ?? 0) > 0,
    hasPyro: (elementCounts.Pyro ?? 0) > 0,
    hasHydro: (elementCounts.Hydro ?? 0) > 0,
    hasCryo: (elementCounts.Cryo ?? 0) > 0,
    hasElectro: (elementCounts.Electro ?? 0) > 0,
    hasDendro: (elementCounts.Dendro ?? 0) > 0,
    hasGeo: (elementCounts.Geo ?? 0) > 0,
    rotationDurationSeconds: Math.max(12, scenario.rotationDurationOverrideSec ?? 20),
  };
}

/**
 * Resolves all active resonances, 4pc/2pc conditional artifact set effects, weapon
 * passives, character passives, and constellations for a 4-character team, enforcing
 * deduplication (`stackKey`), constellation/ascension gates, element restrictions, and
 * honest reporting of unmapped mechanics.
 */
export function resolveTeamMechanicalEffects(
  team: TeamBuildSnapshot,
  scenario: CombatScenarioConfig,
): ResolvedTeamEffects {
  const flags = computeTeamFlags(team, scenario);
  const rawActive: ResolvedMechanicalEffect[] = [];
  const suppressedEffects: SuppressedMechanicalEffect[] = [];
  const unsupportedSet = new Set<string>(team.unresolvedMechanics);
  let confidence: EffectConfidence = team.overallConfidence;

  const evaluateAndCollect = (
    effects: MechanicalEffect[],
    sourceMember: ResolvedCharacterBuild | null,
    sourceCharacterId: string,
  ) => {
    for (const effect of effects) {
      const check = evaluateEffectCondition(effect, sourceMember, team, flags, scenario);
      if (!check.met) {
        suppressedEffects.push({
          effect,
          sourceCharacterId,
          reason: check.reason ?? 'Condition not satisfied.',
        });
        continue;
      }

      const resolvedValue = computeEffectValue(effect, sourceMember, team, flags);
      const targetCharacterIds = resolveTargetCharacterIds(effect, sourceMember, team);
      const uptimeRatio = computeUptimeRatio(effect, flags.rotationDurationSeconds);
      rawActive.push({
        effect,
        sourceCharacterId,
        targetCharacterIds,
        resolvedValue,
        isConditional: effect.condition.trigger !== 'always',
        conditionMet: true,
        uptimeRatio,
      });
      confidence = worseConfidence(confidence, effect.confidence);
    }
  };

  // 1. Elemental Resonances
  const seenResonance = new Set<Element>();
  for (const el of team.activeResonances) {
    if (seenResonance.has(el)) continue;
    seenResonance.add(el);
    evaluateAndCollect(getEffectsBySource('resonance', el), null, `resonance:${el}`);
  }

  // 2. Per-member passives, constellations, artifact sets, and weapon passives
  for (const member of team.members) {
    const passives = getEffectsBySource('character_passive', member.characterId);
    const constellations = getEffectsBySource('character_constellation', member.characterId);
    if (passives.length === 0 && constellations.length === 0) {
      unsupportedSet.add(
        `${member.name} (${member.characterId}): passive & constellation effects use role/stat approximation (not yet in structured effect registry).`,
      );
      confidence = worseConfidence(confidence, 'approximation');
    } else {
      evaluateAndCollect(passives, member, member.characterId);
      evaluateAndCollect(constellations, member, member.characterId);
    }

    // 4pc Artifact Sets (and special conditional 2pc sets)
    for (const setName of member.active4pcSets) {
      const setEffects = getEffectsBySource('artifact_set', setName).filter((e) => !e.id.includes('_2pc_'));
      if (setEffects.length > 0) {
        evaluateAndCollect(setEffects, member, member.characterId);
      }
    }
    for (const setName of member.active2pcSets) {
      const twoPcEffects = getEffectsBySource('artifact_set', setName).filter((e) => e.id.includes('_2pc_'));
      if (twoPcEffects.length > 0) {
        evaluateAndCollect(twoPcEffects, member, member.characterId);
      }
    }

    // Weapon passives
    if (member.weapon) {
      const wepEffects = getEffectsBySource('weapon', member.weapon.key);
      if (wepEffects.length === 0) {
        unsupportedSet.add(
          `Weapon "${member.weapon.name}" (${member.name}): conditional passive not yet in structured registry (base ATK & substat still exact).`,
        );
        confidence = worseConfidence(confidence, 'approximation');
      } else {
        evaluateAndCollect(wepEffects, member, member.characterId);
      }
    }
  }

  // 3. Enforce stacking deduplication (`stackKey`)
  const dedupedByStackKey = new Map<string, ResolvedMechanicalEffect[]>();
  const activeEffects: ResolvedMechanicalEffect[] = [];

  for (const candidate of rawActive) {
    const { mode, maxStacks, stackKey } = candidate.effect.stacking;
    if (mode === 'additive') {
      activeEffects.push(candidate);
      continue;
    }

    // Group per-self buffs by `${stackKey}:${sourceCharacterId}` if recipient === 'self' so two carries can each proc their own MH/Obsidian/Emblem!
    const scopeKey =
      candidate.effect.recipient === 'self'
        ? `${stackKey}::self::${candidate.sourceCharacterId}`
        : stackKey;

    const existing = dedupedByStackKey.get(scopeKey) ?? [];
    if (existing.length === 0) {
      dedupedByStackKey.set(scopeKey, [candidate]);
    } else if (existing.length < maxStacks) {
      existing.push(candidate);
    } else {
      // Keep the stronger resolved effect when two sources share a non-stackable buff key
      const currentBest = existing[0];
      if (candidate.resolvedValue > currentBest.resolvedValue) {
        suppressedEffects.push({
          effect: currentBest.effect,
          sourceCharacterId: currentBest.sourceCharacterId,
          reason: `Superseded by stronger instance sharing stackKey "${stackKey}".`,
        });
        dedupedByStackKey.set(scopeKey, [candidate]);
      } else {
        suppressedEffects.push({
          effect: candidate.effect,
          sourceCharacterId: candidate.sourceCharacterId,
          reason: `Deduplicated non-stacking effect "${stackKey}" (${mode}).`,
        });
      }
    }
  }

  for (const grouped of dedupedByStackKey.values()) {
    activeEffects.push(...grouped);
  }

  return {
    activeEffects,
    suppressedEffects,
    unsupportedMechanics: Array.from(unsupportedSet),
    confidence,
    teamFlags: flags,
  };
}
