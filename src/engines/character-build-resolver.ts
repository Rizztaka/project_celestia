import type {
  ArtifactSlot,
  CoreCharacter,
  Element,
  EquippedWeapon,
  OwnedCharacterProfile,
  OwnedWeapon,
  StatKey,
} from '../types/genshin';
import type {
  CharacterBuildInput,
  CharacterStatBreakdown,
  DataCompletenessReport,
  EffectConfidence,
  HardConstraintViolation,
  IndexedArtifactInventory,
  IndexedArtifactPiece,
  ResolvedCharacterBuild,
  TeamBuildSnapshot,
} from '../types/team-optimizer';
import { getCharacterCoreById } from '../data/characters-core';
import { getWeaponCoreByKey } from '../data/weapons-core';
import { ARTIFACT_SET_EFFECTS, parseActiveSetBonuses } from '../data/artifact-set-effects';
import { getArtifactMainStatValue } from '../data/artifact-main-stats';
import { resolveCharacterStatsAtLevel, resolveWeaponStatsAtLevel } from '../data/stat-curves';
import { normalizeCharacterLocation } from './artifact-inventory';

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

/**
 * Characters whose Elemental Bursts consume special resources instead of Elemental Energy
 * (Fighting Spirit / Serpent's Subtlety). Prevents `?? 60` fallback from injecting bogus ER needs.
 */
export const ZERO_ENERGY_SPECIAL_BURST_IDS: ReadonlySet<string> = new Set([
  'Mavuika',
  'Skirk',
]);

const ELEMENT_DMG_KEY_BY_ELEMENT: Record<Element, StatKey> = {
  Pyro: 'pyro_dmg_',
  Hydro: 'hydro_dmg_',
  Anemo: 'anemo_dmg_',
  Electro: 'electro_dmg_',
  Dendro: 'dendro_dmg_',
  Cryo: 'cryo_dmg_',
  Geo: 'geo_dmg_',
};

function getScaledMainStatValue(piece: IndexedArtifactPiece): number {
  return getArtifactMainStatValue(piece.mainStatKey, piece.rarity, piece.level);
}

export function computeStaticStatsFromPieces(params: {
  character: CoreCharacter;
  charBase: { hp: number; attack: number; defense: number; specializedStatKey: StatKey | null; specializedValue: number };
  weaponBaseAtk: number;
  weaponSubKey: StatKey | null;
  weaponSubValue: number;
  slots: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>;
}): {
  staticStats: CharacterStatBreakdown;
  active2pcSets: string[];
  active4pcSets: string[];
} {
  const { charBase, weaponBaseAtk, weaponSubKey, weaponSubValue, slots } = params;
  const charBaseAtk = charBase.attack;
  const baseAtk = charBaseAtk + weaponBaseAtk;
  const baseHp = charBase.hp;
  const baseDef = charBase.defense;

  let flatHp = 0;
  let flatAtk = 0;
  let flatDef = 0;
  let hpPct = 0;
  let atkPct = 0;
  let defPct = 0;
  let eleMas = 0;
  let enerRechPct = 100;
  let critRatePct = 5;
  let critDmgPct = 50;
  let healingBonusPct = 0;
  let shieldStrengthPct = 0;
  const elementalDmgPct: Partial<Record<Element | 'Physical', number>> = {};

  const applyStat = (key: StatKey | null | undefined, val: number) => {
    if (!key || !Number.isFinite(val) || val === 0) return;
    switch (key) {
      case 'hp':
        flatHp += val;
        break;
      case 'atk':
        flatAtk += val;
        break;
      case 'def':
        flatDef += val;
        break;
      case 'hp_':
        hpPct += val;
        break;
      case 'atk_':
        atkPct += val;
        break;
      case 'def_':
        defPct += val;
        break;
      case 'eleMas':
        eleMas += val;
        break;
      case 'enerRech_':
        enerRechPct += val;
        break;
      case 'critRate_':
        critRatePct += val;
        break;
      case 'critDMG_':
        critDmgPct += val;
        break;
      case 'heal_':
        healingBonusPct += val;
        break;
      case 'pyro_dmg_':
        elementalDmgPct.Pyro = (elementalDmgPct.Pyro ?? 0) + val;
        break;
      case 'hydro_dmg_':
        elementalDmgPct.Hydro = (elementalDmgPct.Hydro ?? 0) + val;
        break;
      case 'anemo_dmg_':
        elementalDmgPct.Anemo = (elementalDmgPct.Anemo ?? 0) + val;
        break;
      case 'electro_dmg_':
        elementalDmgPct.Electro = (elementalDmgPct.Electro ?? 0) + val;
        break;
      case 'dendro_dmg_':
        elementalDmgPct.Dendro = (elementalDmgPct.Dendro ?? 0) + val;
        break;
      case 'cryo_dmg_':
        elementalDmgPct.Cryo = (elementalDmgPct.Cryo ?? 0) + val;
        break;
      case 'geo_dmg_':
        elementalDmgPct.Geo = (elementalDmgPct.Geo ?? 0) + val;
        break;
      case 'physical_dmg_':
        elementalDmgPct.Physical = (elementalDmgPct.Physical ?? 0) + val;
        break;
    }
  };

  applyStat(charBase.specializedStatKey, charBase.specializedValue);
  applyStat(weaponSubKey, weaponSubValue);

  const setKeys: string[] = [];
  for (const slot of ALL_SLOTS) {
    const piece = slots[slot];
    if (!piece) continue;
    if (piece.normalizedSetKey) {
      setKeys.push(piece.normalizedSetKey);
    }
    applyStat(piece.mainStatKey, getScaledMainStatValue(piece));
    if (Array.isArray(piece.substats)) {
      for (const sub of piece.substats) {
        applyStat(sub.key, sub.value);
      }
    }
  }

  const parsedSets = parseActiveSetBonuses(setKeys);
  for (const setName of parsedSets.active2pc) {
    const def = ARTIFACT_SET_EFFECTS[setName];
    if (def?.piece2?.stats) {
      for (const [k, v] of Object.entries(def.piece2.stats)) {
        if (typeof v === 'number') {
          applyStat(k as StatKey, v);
        }
      }
    }
    if (def?.piece2?.shieldStrength) {
      shieldStrengthPct += def.piece2.shieldStrength;
    }
  }

  const totalHp = baseHp * (1 + hpPct / 100) + flatHp;
  const totalAtk = baseAtk * (1 + atkPct / 100) + flatAtk;
  const totalDef = baseDef * (1 + defPct / 100) + flatDef;

  return {
    staticStats: {
      baseHp: Number(baseHp.toFixed(2)),
      baseAtk: Number(baseAtk.toFixed(2)),
      baseDef: Number(baseDef.toFixed(2)),
      charBaseAtk: Number(charBaseAtk.toFixed(2)),
      weaponBaseAtk: Number(weaponBaseAtk.toFixed(2)),
      flatHp: Number(flatHp.toFixed(2)),
      flatAtk: Number(flatAtk.toFixed(2)),
      flatDef: Number(flatDef.toFixed(2)),
      hpPct: Number(hpPct.toFixed(2)),
      atkPct: Number(atkPct.toFixed(2)),
      defPct: Number(defPct.toFixed(2)),
      eleMas: Number(eleMas.toFixed(1)),
      enerRechPct: Number(enerRechPct.toFixed(1)),
      critRatePct: Number(critRatePct.toFixed(1)),
      critDmgPct: Number(critDmgPct.toFixed(1)),
      healingBonusPct: Number(healingBonusPct.toFixed(1)),
      shieldStrengthPct: Number(shieldStrengthPct.toFixed(1)),
      elementalDmgPct,
      totalHp: Number(totalHp.toFixed(1)),
      totalAtk: Number(totalAtk.toFixed(1)),
      totalDef: Number(totalDef.toFixed(1)),
    },
    active2pcSets: parsedSets.active2pc,
    active4pcSets: parsedSets.active4pc,
  };
}

export interface ResolveCharacterBuildContext {
  profiles?: Record<string, OwnedCharacterProfile>;
  ownedWeapons?: OwnedWeapon[];
  inventory: IndexedArtifactInventory;
}

export function resolveCharacterBuild(
  input: CharacterBuildInput,
  ctx: ResolveCharacterBuildContext,
): ResolvedCharacterBuild {
  const char = getCharacterCoreById(input.characterId);
  if (!char) {
    throw new Error(`Unknown character "${input.characterId}" in CharacterBuildResolver.`);
  }

  const profile = ctx.profiles?.[char.id];
  const level = Math.max(1, Math.min(90, Math.floor(input.levelOverride ?? profile?.level ?? 90)));
  const rawAscension = input.ascensionOverride ?? profile?.ascension;
  const constellation = Math.max(
    0,
    Math.min(6, Math.floor(input.constellationOverride ?? profile?.constellation ?? 0)),
  );

  const talentsInferred = !input.talentsOverride && !profile?.talents;
  const talents = input.talentsOverride
    ? { ...input.talentsOverride }
    : profile?.talents
      ? { ...profile.talents }
      : { auto: 8, skill: 8, burst: 8 };

  const base90 = char.stats ?? {
    hp: 10000,
    attack: 220,
    defense: 650,
    specializedStat: 'ATK',
    specializedValue: '24.0%',
  };
  const charStats = resolveCharacterStatsAtLevel({
    rarity: char.rarity,
    level,
    ascension: rawAscension,
    base90,
  });

  // Weapon precedence: requestOverride > OwnedWeapon(location === char.id) > profile.weapon > missing
  let selectedWeapon: EquippedWeapon | null = null;
  let weaponOrigin: DataCompletenessReport['weaponOrigin'] = 'missing';
  if (input.weaponOverride) {
    selectedWeapon = input.weaponOverride;
    weaponOrigin = 'request_override';
  } else {
    const bagMatch = (ctx.ownedWeapons ?? []).find(
      (w) => normalizeCharacterLocation(w.location) === char.id,
    );
    if (bagMatch) {
      selectedWeapon = {
        key: bagMatch.key,
        name: bagMatch.name,
        level: bagMatch.level,
        refinement: bagMatch.refinement,
        rarity: bagMatch.rarity,
        ascension: bagMatch.ascension,
      };
      weaponOrigin = 'owned_bag';
    } else if (profile?.weapon) {
      selectedWeapon = profile.weapon;
      weaponOrigin = 'profile_weapon';
    }
  }

  const violations: HardConstraintViolation[] = [];
  const unresolvedMechanics: string[] = [];
  let weaponBaseAtk = 0;
  let weaponSubKey: StatKey | null = null;
  let weaponSubValue = 0;
  let weaponRarity = selectedWeapon?.rarity ?? 4;
  let weaponAscInferred = false;

  if (!selectedWeapon) {
    violations.push({
      code: 'MISSING_WEAPON',
      severity: 'warning',
      characterId: char.id,
      message: `${char.name} has no weapon equipped; Base ATK uses character base only until a weapon is assigned.`,
    });
  } else {
    const dbWeapon =
      getWeaponCoreByKey(selectedWeapon.key) || getWeaponCoreByKey(selectedWeapon.name);
    if (!dbWeapon) {
      unresolvedMechanics.push(`Unrecognized weapon "${selectedWeapon.name || selectedWeapon.key}"`);
    } else {
      weaponRarity = dbWeapon.rarity;
      if (dbWeapon.weaponType !== char.weapon) {
        violations.push({
          code: 'INCOMPATIBLE_WEAPON_TYPE',
          severity: 'error',
          characterId: char.id,
          message: `${char.name} (${char.weapon}) cannot equip ${dbWeapon.name} (${dbWeapon.weaponType}).`,
        });
      }
      const wStats = resolveWeaponStatsAtLevel({
        rarity: dbWeapon.rarity,
        level: selectedWeapon.level ?? 90,
        ascension: selectedWeapon.ascension,
        baseAtk90: dbWeapon.baseAtk,
        subStatType: dbWeapon.subStatType,
        subStatValue90: dbWeapon.subStatValue,
      });
      weaponBaseAtk = wStats.baseAtk;
      weaponSubKey = wStats.subStatKey;
      weaponSubValue = wStats.subStatValue;
      weaponAscInferred = wStats.ascensionInferred && selectedWeapon.level !== 90;
    }
  }

  const equippedDefaults = ctx.inventory.equippedByCharacter[char.id] ?? {};
  const artifacts: Partial<Record<ArtifactSlot, IndexedArtifactPiece>> = {};
  for (const slot of ALL_SLOTS) {
    const override = input.artifactSlotsOverride?.[slot];
    const piece = override === undefined ? equippedDefaults[slot] : override;
    if (piece) {
      if (piece.slotKey !== slot) {
        violations.push({
          code: 'INVALID_ARTIFACT_SLOT',
          severity: 'error',
          characterId: char.id,
          instanceId: piece.instanceId,
          message: `${char.name} has ${piece.slotKey} artifact assigned to ${slot} slot.`,
        });
      } else {
        artifacts[slot] = piece;
      }
    }
  }

  const { staticStats, active2pcSets, active4pcSets } = computeStaticStatsFromPieces({
    character: char,
    charBase: charStats,
    weaponBaseAtk,
    weaponSubKey,
    weaponSubValue,
    slots: artifacts,
  });

  const equippedSlotsCount = Object.keys(artifacts).length;
  const hasCompleteArtifacts = equippedSlotsCount === 5;
  const ascensionInferred = charStats.ascensionInferred && (level !== 90 || rawAscension === undefined);
  const isEnkaProfileIncomplete =
    talentsInferred || weaponOrigin === 'missing' || !hasCompleteArtifacts;

  const notes: string[] = [];
  if (ascensionInferred && level < 90) {
    notes.push(`Ascension inferred as A${charStats.ascension} for Lv.${level}.`);
  }
  if (weaponAscInferred && selectedWeapon) {
    notes.push(`Weapon ascension inferred for Lv.${selectedWeapon.level} ${selectedWeapon.name}.`);
  }
  if (talentsInferred) {
    notes.push('Talent levels defaulted to 8/8/8 (missing profile talent data).');
  }
  if (!hasCompleteArtifacts) {
    notes.push(`Only ${equippedSlotsCount}/5 artifact slots equipped.`);
  }

  const confidence: EffectConfidence =
    violations.some((v) => v.severity === 'error')
      ? 'unsupported'
      : talentsInferred || (ascensionInferred && level < 90) || weaponOrigin === 'missing'
        ? 'approximation'
        : 'verified_data';

  return {
    characterId: char.id,
    name: char.name,
    element: char.element,
    weaponType: char.weapon,
    rarity: char.rarity,
    level,
    ascension: charStats.ascension,
    constellation,
    talents,
    burstEnergyCost: ZERO_ENERGY_SPECIAL_BURST_IDS.has(char.id) ? 0 : (char.burstEnergyCost ?? 60),
    weapon: selectedWeapon,
    weaponRarity,
    artifacts,
    active2pcSets,
    active4pcSets,
    baseStats: {
      hp: charStats.hp,
      charAtk: charStats.attack,
      weaponAtk: weaponBaseAtk,
      def: charStats.defense,
      specializedStat: base90.specializedStat,
      specializedValue: charStats.specializedValue,
    },
    staticStats,
    dataCompleteness: {
      hasCompleteArtifacts,
      equippedSlotsCount,
      missingWeapon: weaponOrigin === 'missing',
      weaponOrigin,
      ascensionInferred: charStats.ascensionInferred && rawAscension === undefined,
      talentsInferred,
      isEnkaProfileIncomplete,
      notes,
    },
    violations,
    unresolvedMechanics,
    confidence,
  };
}

export function resolveTeamBuilds(
  teamInputs: CharacterBuildInput[],
  ctx: ResolveCharacterBuildContext,
): TeamBuildSnapshot {
  const members: ResolvedCharacterBuild[] = [];
  const violations: HardConstraintViolation[] = [];
  const seenCharIds = new Set<string>();
  const seenBaseNames = new Set<string>();
  const seenArtifactIds = new Map<string, string>();
  const elementCounts = new Map<Element, number>();
  const incompleteCharacterIds: string[] = [];
  const unresolvedMechanics: string[] = [];

  if (teamInputs.length !== 4) {
    violations.push({
      code: 'INVALID_TEAM_SIZE',
      severity: 'error',
      message: `Team must contain exactly 4 characters (received ${teamInputs.length}).`,
    });
  }

  for (const input of teamInputs) {
    const resolved = resolveCharacterBuild(input, ctx);
    members.push(resolved);
    violations.push(...resolved.violations);
    unresolvedMechanics.push(...resolved.unresolvedMechanics);

    if (resolved.dataCompleteness.isEnkaProfileIncomplete) {
      incompleteCharacterIds.push(resolved.characterId);
    }

    const baseIdentity = resolved.characterId.startsWith('Traveler')
      ? 'Traveler'
      : resolved.characterId;
    if (seenCharIds.has(resolved.characterId) || seenBaseNames.has(baseIdentity)) {
      violations.push({
        code: 'DUPLICATE_CHARACTER',
        severity: 'error',
        characterId: resolved.characterId,
        message: `Duplicate character "${resolved.name}" cannot appear twice in the same team.`,
      });
    }
    seenCharIds.add(resolved.characterId);
    seenBaseNames.add(baseIdentity);

    elementCounts.set(resolved.element, (elementCounts.get(resolved.element) ?? 0) + 1);

    for (const piece of Object.values(resolved.artifacts)) {
      if (!piece) continue;
      const existingOwner = seenArtifactIds.get(piece.instanceId);
      if (existingOwner) {
        violations.push({
          code: 'DUPLICATE_ARTIFACT_INSTANCE',
          severity: 'error',
          characterId: resolved.characterId,
          instanceId: piece.instanceId,
          message: `Artifact ${piece.instanceId} (${piece.normalizedSetKey} ${piece.slotKey}) is assigned to both ${existingOwner} and ${resolved.characterId}.`,
        });
      } else {
        seenArtifactIds.set(piece.instanceId, resolved.characterId);
      }
    }
  }

  const activeResonances: Element[] = [];
  for (const [el, count] of elementCounts.entries()) {
    if (count >= 2) {
      activeResonances.push(el);
    }
  }

  const hasBlockingErrors = violations.some((v) => v.severity === 'error');
  const overallConfidence: EffectConfidence = hasBlockingErrors
    ? 'unsupported'
    : members.some((m) => m.confidence === 'approximation')
      ? 'approximation'
      : 'verified_data';

  return {
    members,
    activeResonances,
    violations,
    hasBlockingErrors,
    dataCompletenessSummary: {
      allComplete: incompleteCharacterIds.length === 0,
      incompleteCharacterIds,
    },
    unresolvedMechanics: Array.from(new Set(unresolvedMechanics)),
    overallConfidence,
  };
}

export interface MemberStaticBaseContext {
  character: CoreCharacter;
  charBase: {
    hp: number;
    attack: number;
    defense: number;
    specializedStatKey: StatKey | null;
    specializedValue: number;
  };
  weaponBaseAtk: number;
  weaponSubKey: StatKey | null;
  weaponSubValue: number;
}

export function extractMemberStaticBaseContext(
  member: ResolvedCharacterBuild,
): MemberStaticBaseContext {
  const char = getCharacterCoreById(member.characterId);
  if (!char) {
    throw new Error(`Unknown character "${member.characterId}" in extractMemberStaticBaseContext.`);
  }
  const base90 = char.stats ?? {
    hp: member.baseStats.hp,
    attack: member.baseStats.charAtk,
    defense: member.baseStats.def,
    specializedStat: member.baseStats.specializedStat,
    specializedValue: String(member.baseStats.specializedValue),
  };
  const charStats = resolveCharacterStatsAtLevel({
    rarity: char.rarity,
    level: member.level,
    ascension: member.ascension,
    base90,
  });

  let weaponBaseAtk = member.baseStats.weaponAtk;
  let weaponSubKey: StatKey | null = null;
  let weaponSubValue = 0;
  if (member.weapon) {
    const dbWeapon =
      getWeaponCoreByKey(member.weapon.key) || getWeaponCoreByKey(member.weapon.name);
    if (dbWeapon) {
      const wStats = resolveWeaponStatsAtLevel({
        rarity: dbWeapon.rarity,
        level: member.weapon.level ?? 90,
        ascension: member.weapon.ascension,
        baseAtk90: dbWeapon.baseAtk,
        subStatType: dbWeapon.subStatType,
        subStatValue90: dbWeapon.subStatValue,
      });
      weaponBaseAtk = wStats.baseAtk;
      weaponSubKey = wStats.subStatKey;
      weaponSubValue = wStats.subStatValue;
    }
  }

  return {
    character: char,
    charBase: charStats,
    weaponBaseAtk,
    weaponSubKey,
    weaponSubValue,
  };
}

export function recomputeMemberWithArtifacts(
  member: ResolvedCharacterBuild,
  ctx: MemberStaticBaseContext,
  nextArtifacts: Partial<Record<ArtifactSlot, IndexedArtifactPiece>>,
): ResolvedCharacterBuild {
  const { staticStats, active2pcSets, active4pcSets } = computeStaticStatsFromPieces({
    character: ctx.character,
    charBase: ctx.charBase,
    weaponBaseAtk: ctx.weaponBaseAtk,
    weaponSubKey: ctx.weaponSubKey,
    weaponSubValue: ctx.weaponSubValue,
    slots: nextArtifacts,
  });
  return {
    ...member,
    artifacts: nextArtifacts,
    active2pcSets,
    active4pcSets,
    staticStats,
  };
}

export { ELEMENT_DMG_KEY_BY_ELEMENT };
