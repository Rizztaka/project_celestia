import type { ArtifactSlot, Element, StatKey } from '../types/genshin';
import type {
  CharacterStatTargetReport,
  IndexedArtifactInventory,
  IndexedArtifactPiece,
  OptimizationConfig,
  ResolvedCharacterBuild,
  TeamBuildSnapshot,
} from '../types/team-optimizer';
import { getCharacterCoreById } from '../data/characters-core';
import { getArtifactMainStatValue } from '../data/artifact-main-stats';
import { getCharacterStatWeights } from '../data/artifact-weights';
import { computeStaticStatsFromPieces } from './character-build-resolver';

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

const ELEMENT_DMG_KEY: Record<Element, StatKey> = {
  Pyro: 'pyro_dmg_',
  Hydro: 'hydro_dmg_',
  Anemo: 'anemo_dmg_',
  Electro: 'electro_dmg_',
  Dendro: 'dendro_dmg_',
  Cryo: 'cryo_dmg_',
  Geo: 'geo_dmg_',
};

export interface CandidateBuildOption {
  label: string;
  slots: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>;
  active2pcSets: string[];
  active4pcSets: string[];
  erSumPct: number;
  scoreHint: number;
}

export interface CharacterCandidatePool {
  characterId: string;
  builds: CandidateBuildOption[];
  prunedCount: number;
}

export function getPieceSubValue(piece: IndexedArtifactPiece, key: StatKey): number {
  let sum = 0;
  for (const s of piece.substats) {
    if (s.key === key) sum += s.value;
  }
  if (piece.mainStatKey === key) {
    sum += getArtifactMainStatValue(piece.mainStatKey, piece.rarity, piece.level);
  }
  return sum;
}

export function scorePieceForMember(
  piece: IndexedArtifactPiece,
  member: ResolvedCharacterBuild,
  statTargets?: CharacterStatTargetReport,
): { balanced: number; crit: number; er: number; em: number } {
  const weights = getCharacterStatWeights(member.characterId);
  const w = weights.statWeights;
  const erTarget = statTargets?.targets.find((t) => t.stat === 'enerRech_')?.minimumRequirement ?? weights.erRequirement ?? 120;
  const erNeedBias = Math.max(0.6, Math.min(2.2, erTarget / 120));

  const mainBonus = (() => {
    if (piece.slotKey === 'flower' || piece.slotKey === 'plume') return 15;
    if (piece.slotKey === 'sands' && weights.preferredMainStats.sands.includes(piece.mainStatKey)) return 35;
    if (
      piece.slotKey === 'goblet' &&
      (weights.preferredMainStats.goblet.includes(piece.mainStatKey) ||
        piece.mainStatKey === ELEMENT_DMG_KEY[member.element])
    ) {
      return 38;
    }
    if (piece.slotKey === 'circlet' && weights.preferredMainStats.circlet.includes(piece.mainStatKey)) return 38;
    return 5;
  })();

  let subScore = 0;
  let crit = 0;
  const er = getPieceSubValue(piece, 'enerRech_');
  const em = getPieceSubValue(piece, 'eleMas');
  const hasCritRelevance = (w.critRate_ ?? 0) > 0 || (w.critDMG_ ?? 0) > 0;

  for (const s of piece.substats) {
    const wt = w[s.key] ?? 0;
    const normRoll =
      s.key === 'critRate_'
        ? s.value / 3.3
        : s.key === 'critDMG_'
          ? s.value / 6.6
          : s.key === 'enerRech_'
            ? (s.value / 5.5) * erNeedBias
            : s.key === 'eleMas'
              ? s.value / 20
              : s.key === 'hp_' || s.key === 'atk_'
                ? s.value / 5
                : s.key === 'def_'
                  ? s.value / 6.2
                  : s.value / 400;
    subScore += normRoll * wt * 10;
    if (hasCritRelevance && (s.key === 'critRate_' || s.key === 'critDMG_')) {
      crit += s.key === 'critRate_' ? s.value * 2 : s.value;
    }
  }
  if (hasCritRelevance && (piece.mainStatKey === 'critRate_' || piece.mainStatKey === 'critDMG_')) {
    const msVal = getArtifactMainStatValue(piece.mainStatKey, piece.rarity, piece.level);
    crit += piece.mainStatKey === 'critRate_' ? msVal * 2 : msVal;
  }

  return {
    balanced: mainBonus + subScore + piece.level * 0.4,
    crit: hasCritRelevance ? crit : 0,
    er,
    em,
  };
}

function paretoPruneSlotPieces(
  candidates: IndexedArtifactPiece[],
  member: ResolvedCharacterBuild,
  maxCount: number,
  statTargets?: CharacterStatTargetReport,
  pinnedPiece?: IndexedArtifactPiece,
  targetSets: readonly string[] = [],
): { kept: IndexedArtifactPiece[]; pruned: number } {
  const scored = candidates.map((piece) => ({
    piece,
    s: scorePieceForMember(piece, member, statTargets),
  }));

  const selected = new Map<string, IndexedArtifactPiece>();
  if (pinnedPiece) {
    selected.set(pinnedPiece.instanceId, pinnedPiece);
  }

  // Reserve diverse Pareto frontier representatives: target 4pc sets, top ER, top CRIT, top EM, top Balanced
  const pickTopBy = (selector: (x: (typeof scored)[number]) => number, count: number) => {
    const sorted = [...scored].sort((a, b) => selector(b) - selector(a));
    for (const item of sorted) {
      if (selected.size >= maxCount) break;
      if (!selected.has(item.piece.instanceId)) {
        selected.set(item.piece.instanceId, item.piece);
        if (--count <= 0) break;
      }
    }
  };

  for (const targetSet of targetSets.slice(0, 2)) {
    const matching = scored.filter((x) => x.piece.normalizedSetKey === targetSet);
    matching.sort((a, b) => b.s.balanced - a.s.balanced);
    let keptForSet = 0;
    for (const item of matching) {
      if (selected.size >= maxCount || keptForSet >= 2) break;
      if (!selected.has(item.piece.instanceId)) {
        selected.set(item.piece.instanceId, item.piece);
        keptForSet++;
      }
    }
  }

  pickTopBy((x) => x.s.er, 1);
  if (scored.some((x) => x.s.crit > 0)) {
    pickTopBy((x) => x.s.crit, 1);
  }
  pickTopBy((x) => x.s.em, 1);
  pickTopBy((x) => x.s.balanced, maxCount);

  const kept = Array.from(selected.values());
  return {
    kept,
    pruned: Math.max(0, candidates.length - kept.length),
  };
}

export function assembleSlotCombo(
  member: ResolvedCharacterBuild,
  slots: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>,
  label: string,
): CandidateBuildOption {
  const char = getCharacterCoreById(member.characterId);
  let active2pcSets: string[] = [];
  let active4pcSets: string[] = [];
  if (char) {
    const computed = computeStaticStatsFromPieces({
      character: char,
      charBase: {
        hp: member.baseStats.hp,
        attack: member.baseStats.charAtk,
        defense: member.baseStats.def,
        specializedStatKey: null,
        specializedValue: member.baseStats.specializedValue,
      },
      weaponBaseAtk: member.baseStats.weaponAtk,
      weaponSubKey: null,
      weaponSubValue: 0,
      slots,
    });
    active2pcSets = computed.active2pcSets;
    active4pcSets = computed.active4pcSets;
  }

  let erSum = 0;
  let scoreHint = active4pcSets.length * 45 + active2pcSets.length * 18;
  for (const sl of ALL_SLOTS) {
    const p = slots[sl];
    if (!p) continue;
    erSum += getPieceSubValue(p, 'enerRech_');
    scoreHint += scorePieceForMember(p, member).balanced;
  }

  return {
    label,
    slots,
    active2pcSets,
    active4pcSets,
    erSumPct: Math.round((100 + erSum) * 10) / 10,
    scoreHint: Math.round(scoreHint * 10) / 10,
  };
}

/**
 * Generates multi-objective Pareto-pruned per-character candidate build pools
 * (`current`, `4pc BiS`, `ER-Focused`, `EM/Reaction`, `Rainbow Best`) respecting
 * locked characters and `allowStealingEquipped`.
 */
export function generateTeamCandidatePools(
  team: TeamBuildSnapshot,
  inventory: IndexedArtifactInventory,
  statTargets: Record<string, CharacterStatTargetReport>,
  config: OptimizationConfig,
): Record<string, CharacterCandidatePool> {
  const teamIds = new Set(team.members.map((m) => m.characterId));
  const lockedIds = new Set(config.lockEquippedCharacters ?? []);
  const pools: Record<string, CharacterCandidatePool> = {};

  for (const member of team.members) {
    const currentBuild = assembleSlotCombo(member, member.artifacts, 'Current Equipped');
    if (lockedIds.has(member.characterId)) {
      pools[member.characterId] = {
        characterId: member.characterId,
        builds: [currentBuild],
        prunedCount: 0,
      };
      continue;
    }

    const targets = statTargets[member.characterId];
    const weights = getCharacterStatWeights(member.characterId);
    let prunedCount = 0;
    const slotPools: Record<ArtifactSlot, IndexedArtifactPiece[]> = {
      flower: [],
      plume: [],
      sands: [],
      goblet: [],
      circlet: [],
    };

    for (const slot of ALL_SLOTS) {
      const rawEligible = inventory.bySlot[slot].filter((piece) => {
        if (!piece.isValid) return false;
        const owner = piece.normalizedLocation;
        if (config.includeInventoryOnly && owner && owner !== member.characterId) {
          return false;
        }
        if (!config.allowStealingEquipped && owner && owner !== member.characterId) {
          return false;
        }
        // Locked teammates keep their artifacts untouched
        if (owner && owner !== member.characterId && lockedIds.has(owner)) {
          return false;
        }
        // When allowStealingEquipped is true, allow unequipped + party-owned, or external if not includeInventoryOnly
        if (!owner || owner === member.characterId || teamIds.has(owner) || config.allowStealingEquipped) {
          return true;
        }
        return false;
      });

      const pruned = paretoPruneSlotPieces(
        rawEligible,
        member,
        Math.max(3, config.maxCandidatesPerSlot),
        targets,
        member.artifacts[slot],
        weights.targetSets ?? [],
      );
      slotPools[slot] = pruned.kept;
      prunedCount += pruned.pruned;
    }

    // Build distinct candidate archetypes (always deduping identical slot combinations)
    const buildsMap = new Map<string, CandidateBuildOption>();
    const addBuild = (b: CandidateBuildOption) => {
      const key = ALL_SLOTS.map((s) => b.slots[s]?.instanceId ?? '_').join('|');
      if (!buildsMap.has(key)) {
        buildsMap.set(key, b);
      }
    };

    addBuild(currentBuild);

    const pickSlotSetVariant = (
      label: string,
      preferredSet: string | null,
      scorer: (p: IndexedArtifactPiece) => number,
    ) => {
      const chosen: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>> = {};
      if (!preferredSet) {
        const usedIds = new Set<string>();
        for (const slot of ALL_SLOTS) {
          const list = slotPools[slot];
          if (list.length === 0) {
            chosen[slot] = member.artifacts[slot] ?? null;
            continue;
          }
          const ranked = [...list].sort((a, b) => scorer(b) - scorer(a));
          const best = ranked.find((p) => !usedIds.has(p.instanceId)) ?? ranked[0];
          chosen[slot] = best ?? null;
          if (best) usedIds.add(best.instanceId);
        }
        addBuild(assembleSlotCombo(member, chosen, label));
        return;
      }

      // 4pc + 1 best off-piece construction: evaluate best on-set piece vs best overall per slot
      const onSetBest: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>> = {};
      const overallBest: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>> = {};
      for (const slot of ALL_SLOTS) {
        const list = slotPools[slot];
        const fallback = member.artifacts[slot] ?? null;
        if (list.length === 0) {
          onSetBest[slot] = fallback?.normalizedSetKey === preferredSet ? fallback : null;
          overallBest[slot] = fallback;
          continue;
        }
        const sortedAll = [...list].sort((a, b) => scorer(b) - scorer(a));
        const sortedOnSet = sortedAll.filter((p) => p.normalizedSetKey === preferredSet);
        onSetBest[slot] = sortedOnSet[0] ?? null;
        overallBest[slot] = sortedAll[0] ?? fallback;
      }

      const onSetSlots = ALL_SLOTS.filter((s) => onSetBest[s] !== null);
      if (onSetSlots.length === 5) {
        // Pick the single slot whose best off-set upgrade improves score the most while keeping 4pc
        let bestSwapSlot: ArtifactSlot | null = null;
        let bestSwapGain = 0;
        for (const slot of ALL_SLOTS) {
          const onP = onSetBest[slot]!;
          const offP = overallBest[slot];
          if (!offP || offP.instanceId === onP.instanceId) continue;
          const gain = scorer(offP) - scorer(onP);
          if (gain > bestSwapGain) {
            bestSwapGain = gain;
            bestSwapSlot = slot;
          }
        }
        for (const slot of ALL_SLOTS) {
          chosen[slot] = slot === bestSwapSlot ? overallBest[slot] : onSetBest[slot];
        }
      } else if (onSetSlots.length === 4) {
        for (const slot of ALL_SLOTS) {
          chosen[slot] = onSetBest[slot] ?? overallBest[slot] ?? null;
        }
      } else {
        for (const slot of ALL_SLOTS) {
          const list = slotPools[slot];
          if (list.length === 0) {
            chosen[slot] = member.artifacts[slot] ?? null;
            continue;
          }
          const ranked = [...list].sort((a, b) => {
            const setBonusA = a.normalizedSetKey === preferredSet ? 60 : 0;
            const setBonusB = b.normalizedSetKey === preferredSet ? 60 : 0;
            return scorer(b) + setBonusB - (scorer(a) + setBonusA);
          });
          chosen[slot] = ranked[0] ?? null;
        }
      }
      addBuild(assembleSlotCombo(member, chosen, label));
    };

    // 1. Target 4pc BiS variants from weights.targetSets
    for (const targetSet of (weights.targetSets ?? []).slice(0, 2)) {
      pickSlotSetVariant(`4pc ${targetSet} (Balanced)`, targetSet, (p) => scorePieceForMember(p, member, targets).balanced);
      pickSlotSetVariant(`4pc ${targetSet} (ER-Safe)`, targetSet, (p) => {
        const s = scorePieceForMember(p, member, targets);
        return s.balanced + s.er * 1.8;
      });
    }

    // 2. Rainbow Balanced, ER-Focused, EM-Focused, and (when relevant) Max-CRIT variants
    const hasCritRelevance =
      (weights.statWeights.critRate_ ?? 0) > 0 || (weights.statWeights.critDMG_ ?? 0) > 0;
    pickSlotSetVariant('Rainbow Balanced', null, (p) => scorePieceForMember(p, member, targets).balanced);
    pickSlotSetVariant('ER-Focused Build', null, (p) => {
      const s = scorePieceForMember(p, member, targets);
      return s.balanced + s.er * 2.5;
    });
    if (hasCritRelevance) {
      pickSlotSetVariant('CRIT-Focused Build', null, (p) => {
        const s = scorePieceForMember(p, member, targets);
        return s.crit + s.balanced * 0.4;
      });
    }
    if ((weights.statWeights.eleMas ?? 0) >= 0.3) {
      pickSlotSetVariant('EM/Reaction Build', null, (p) => {
        const s = scorePieceForMember(p, member, targets);
        return s.em * 0.55 + s.balanced;
      });
    }

    // Rank builds by heuristic scoreHint while keeping Current first
    const allBuilds = Array.from(buildsMap.values());
    const [cur, ...rest] = allBuilds;
    rest.sort((a, b) => b.scoreHint - a.scoreHint);

    pools[member.characterId] = {
      characterId: member.characterId,
      builds: cur ? [cur, ...rest.slice(0, 7)] : rest.slice(0, 8),
      prunedCount,
    };
  }

  return pools;
}
