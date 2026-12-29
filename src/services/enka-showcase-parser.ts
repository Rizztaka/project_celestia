import type {
  ArtifactPiece,
  ArtifactSlot,
  CoreWeaponData,
  EquippedWeapon,
  OwnedCharacterProfile,
  OwnedWeapon,
  StatKey,
} from '../types/genshin';
import { WEAPONS_CORE } from '../data/weapons-core';
import { ARTIFACTS_MASTER } from '../data/artifacts-master';
import { MAX_ARTIFACT_LEVEL_BY_RARITY } from '../data/artifact-main-stats';
import { CANONICAL_CHARACTER_IDS } from '../data/character-ids';
import { validateGoodArtifact } from '../engines/artifact-validator';
import {
  assignDeterministicArtifactId,
  normalizeArtifactSetKey,
  normalizeCharacterLocation,
} from '../engines/artifact-inventory';
import { ENKA_ID_MAP } from './enka';
import { calculateDefaultAscension, type GOODMapResult } from './good-parser';
import {
  applyGOODImportTransaction,
  type GOODImportTransactionResult,
} from './good-import-commit';
import { FORBIDDEN_RECORD_KEYS } from './storage-schemas';

export const PRE_ENKA_ENRICH_SNAPSHOT_KEY = 'celestia_backup_pre_enka_enrich';

/**
 * Verified Enka Traveler `skillDepotId` -> canonical Celestia character ID mapping
 * (sourced from EnkaNetwork/API-docs `store/gi/avatars.json`; note legacy `store/characters.json`
 * omits v7.x additions including `505/705`, `10000147`, and `10000149`).
 *   10000005 (Aether): 502=Pyro, 503=Hydro, 504=Anemo, 505=Cryo, 506=Geo, 507=Electro, 508=Dendro
 *   10000007 (Lumine): 702=Pyro, 703=Hydro, 704=Anemo, 705=Cryo, 706=Geo, 707=Electro, 708=Dendro
 */
export const TRAVELER_SKILL_DEPOT_MAP: Record<number, string> = {
  502: 'TravelerPyro',
  702: 'TravelerPyro',
  503: 'TravelerHydro',
  703: 'TravelerHydro',
  504: 'TravelerAnemo',
  704: 'TravelerAnemo',
  505: 'TravelerCryo',
  705: 'TravelerCryo',
  506: 'TravelerGeo',
  706: 'TravelerGeo',
  507: 'TravelerElectro',
  707: 'TravelerElectro',
  508: 'TravelerDendro',
  708: 'TravelerDendro',
};

/**
 * Verified Enka `(avatarId, skillDepotId)` `SkillOrder` (`[NA, Skill, Burst]`) tuples for
 * dual-avatarId Traveler forms (sourced from `EnkaNetwork/API-docs` `store/gi/avatars.json`
 * and cross-checked against `gi.yatta.moe` talent IDs because Cryo/Dendro `Skill_E_` / `Skill_S_`
 * icon suffixes are inverted relative to standard character icon naming).
 */
const KNOWN_SKILL_ORDER_BY_AVATAR_DEPOT: Record<string, readonly [number, number, number]> = {
  // Aether (10000005)
  '10000005:502': [100541, 10097, 10098], // Pyro
  '10000005:503': [100542, 10087, 10088], // Hydro
  '10000005:504': [100543, 10067, 10068], // Anemo
  '10000005:505': [100544, 10127, 10128], // Cryo
  '10000005:506': [100545, 10077, 10078], // Geo
  '10000005:507': [100546, 10602, 10605], // Electro
  '10000005:508': [100547, 10117, 10118], // Dendro
  // Lumine (10000007)
  '10000007:702': [100551, 10097, 10098], // Pyro
  '10000007:703': [100552, 10087, 10088], // Hydro
  '10000007:704': [100553, 10067, 10068], // Anemo
  '10000007:705': [100554, 10127, 10128], // Cryo
  '10000007:706': [100555, 10077, 10078], // Geo
  '10000007:707': [100556, 10602, 10605], // Electro
  '10000007:708': [100557, 10117, 10118], // Dendro
};

/**
 * Verified single-avatarId exceptions where Enka `SkillOrder` (`[NA, Skill, Burst]`) does not
 * match ascending numeric `skillLevelMap` key order (from `EnkaNetwork/API-docs` `store/gi/avatars.json`).
 */
const KNOWN_SKILL_ORDER: Record<string, readonly [number, number, number]> = {
  Amber: [10041, 10032, 10017], // 10041=NA, 10032=Skill, 10017=Burst
  KamisatoAyaka: [10024, 10018, 10019],
};

export const EQUIP_TYPE_TO_SLOT: Record<string, ArtifactSlot> = {
  EQUIP_BRACER: 'flower',
  EQUIP_NECKLACE: 'plume',
  EQUIP_SHOES: 'sands',
  EQUIP_RING: 'goblet',
  EQUIP_DRESS: 'circlet',
};

export const FIGHT_PROP_TO_STAT_KEY: Record<string, StatKey> = {
  FIGHT_PROP_HP: 'hp',
  FIGHT_PROP_HP_PERCENT: 'hp_',
  FIGHT_PROP_ATTACK: 'atk',
  FIGHT_PROP_ATTACK_PERCENT: 'atk_',
  FIGHT_PROP_DEFENSE: 'def',
  FIGHT_PROP_DEFENSE_PERCENT: 'def_',
  FIGHT_PROP_ELEMENT_MASTERY: 'eleMas',
  FIGHT_PROP_CHARGE_EFFICIENCY: 'enerRech_',
  FIGHT_PROP_CRITICAL: 'critRate_',
  FIGHT_PROP_CRITICAL_HURT: 'critDMG_',
  FIGHT_PROP_HEAL_ADD: 'heal_',
  FIGHT_PROP_FIRE_ADD_HURT: 'pyro_dmg_',
  FIGHT_PROP_WATER_ADD_HURT: 'hydro_dmg_',
  FIGHT_PROP_GRASS_ADD_HURT: 'dendro_dmg_',
  FIGHT_PROP_ELEC_ADD_HURT: 'electro_dmg_',
  FIGHT_PROP_WIND_ADD_HURT: 'anemo_dmg_',
  FIGHT_PROP_ICE_ADD_HURT: 'cryo_dmg_',
  FIGHT_PROP_ROCK_ADD_HURT: 'geo_dmg_',
  FIGHT_PROP_PHYSICAL_ADD_HURT: 'physical_dmg_',
};

const WEAPON_ICON_STEM_RE = /(UI_EquipIcon_[A-Za-z0-9_]+)/;
const RELIC_ICON_SET_ID_RE = /UI_RelicIcon_(\d+)_\d+/;

let cachedWeaponByIconStem: Map<string, CoreWeaponData> | null = null;
let cachedArtifactSetNameById: Map<string, string> | null = null;

function getWeaponByIconStemMap(): Map<string, CoreWeaponData> {
  if (cachedWeaponByIconStem) return cachedWeaponByIconStem;
  const map = new Map<string, CoreWeaponData>();
  for (const w of WEAPONS_CORE) {
    if (typeof w.icon !== 'string') continue;
    const match = w.icon.match(WEAPON_ICON_STEM_RE);
    if (!match) continue;
    // First canonical match wins (handles single quest-sword variant stem duplicate deterministically)
    if (!map.has(match[1])) {
      map.set(match[1], w);
    }
  }
  cachedWeaponByIconStem = map;
  return map;
}

function getArtifactSetNameByIdMap(): Map<string, string> {
  if (cachedArtifactSetNameById) return cachedArtifactSetNameById;
  const map = new Map<string, string>();
  for (const set of ARTIFACTS_MASTER) {
    if (typeof set.id === 'string' && set.id.trim()) {
      map.set(set.id.trim(), set.name);
    }
  }
  cachedArtifactSetNameById = map;
  return map;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOwnSafe(obj: Record<string, unknown>, key: string): boolean {
  return !FORBIDDEN_RECORD_KEYS.has(key) && Object.prototype.hasOwnProperty.call(obj, key);
}

function parseFiniteInt(raw: unknown, min: number, max: number): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num)) return undefined;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function parseFiniteNumber(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  return Number.isFinite(num) ? num : undefined;
}

function parseCharacterTalents(
  charId: string,
  rawSkillLevelMap: unknown,
  warnings: string[],
  avatarId?: number,
  skillDepotId?: number,
): OwnedCharacterProfile['talents'] | undefined {
  if (!isPlainRecord(rawSkillLevelMap)) return undefined;

  const numericEntries: Array<[number, number]> = [];
  for (const key of Object.keys(rawSkillLevelMap)) {
    if (!hasOwnSafe(rawSkillLevelMap, key)) continue;
    if (!/^\d+$/.test(key)) continue;
    const skillId = Number(key);
    const lvl = parseFiniteInt(rawSkillLevelMap[key], 1, 15);
    if (!Number.isFinite(skillId) || lvl === undefined) continue;
    numericEntries.push([skillId, lvl]);
  }

  if (numericEntries.length < 3) {
    return undefined;
  }

  const bySkillId = new Map<number, number>(numericEntries);
  const avatarDepotKey =
    avatarId !== undefined && skillDepotId !== undefined
      ? `${avatarId}:${skillDepotId}`
      : undefined;
  const knownOrder =
    (avatarDepotKey && hasOwnSafe(KNOWN_SKILL_ORDER_BY_AVATAR_DEPOT, avatarDepotKey)
      ? KNOWN_SKILL_ORDER_BY_AVATAR_DEPOT[avatarDepotKey]
      : undefined) ??
    (hasOwnSafe(KNOWN_SKILL_ORDER, charId) ? KNOWN_SKILL_ORDER[charId] : undefined);
  if (knownOrder && knownOrder.every((id) => bySkillId.has(id))) {
    // Strictly use base talent levels from `skillLevelMap`; ignore `proudSkillExtraLevelMap` (C3/C5 bonuses).
    return {
      auto: bySkillId.get(knownOrder[0])!,
      skill: bySkillId.get(knownOrder[1])!,
      burst: bySkillId.get(knownOrder[2])!,
    };
  }

  numericEntries.sort((a, b) => a[0] - b[0]);
  if (numericEntries.length > 3) {
    warnings.push(
      `${charId}: skillLevelMap has ${numericEntries.length} entries; used lowest 3 ascending IDs for base talents (verify manually).`,
    );
  }

  return {
    auto: numericEntries[0][1],
    skill: numericEntries[1][1],
    burst: numericEntries[2][1],
  };
}

export interface EnkaShowcaseParseResult {
  goodResult: GOODMapResult;
  showcaseCharactersCount: number;
  unmappedWeapons: string[];
  unmappedArtifacts: string[];
  unmappedProps: string[];
  rejectedArtifacts: Array<{ charId: string; slotKey: string; reasons: string[] }>;
  warnings: string[];
}

/**
 * Parses raw Enka `avatarInfoList` entries deterministically into a `GOODMapResult`-compatible
 * structure without fragile English name guessing.
 *
 * - Weapons matched strictly by `UI_EquipIcon_*` stem against `WEAPONS_CORE`.
 * - Artifact sets matched strictly by numeric `UI_RelicIcon_<setId>_<n>` ID against `ARTIFACTS_MASTER`.
 * - Artifact levels converted from Enka 1-indexed (`1..21`) to Celestia/GOOD 0-indexed (`0..20`).
 * - Weapon refinement converted from `affixMap` (`0..4`) to (`1..5`).
 * - Base talent levels taken exclusively from `skillLevelMap` (excluding C3/C5 `proudSkillExtraLevelMap`).
 */
export function parseEnkaShowcaseGear(rawAvatarInfoList: unknown[]): EnkaShowcaseParseResult {
  const weaponByStem = getWeaponByIconStemMap();
  const artifactSetById = getArtifactSetNameByIdMap();

  const profiles: Record<string, OwnedCharacterProfile> = {};
  const rawWeapons: OwnedWeapon[] = [];
  const rawArtifacts: ArtifactPiece[] = [];
  const rejectedCharacters: string[] = [];
  const unmappedWeapons: string[] = [];
  const unmappedArtifacts: string[] = [];
  const unmappedProps = new Set<string>();
  const rejectedArtifacts: Array<{ charId: string; slotKey: string; reasons: string[] }> = [];
  const warnings: string[] = [];

  if (!Array.isArray(rawAvatarInfoList)) {
    return {
      goodResult: {
        profiles,
        rawWeapons,
        rawArtifacts,
        rejectedCharacters,
        rejectedArtifactsCount: 0,
        summary: { importedCharacters: 0, importedWeapons: 0, importedArtifacts: 0 },
      },
      showcaseCharactersCount: 0,
      unmappedWeapons,
      unmappedArtifacts,
      unmappedProps: [],
      rejectedArtifacts,
      warnings: ['Invalid avatarInfoList payload (expected array).'],
    };
  }

  let showcaseCharactersCount = 0;

  for (let i = 0; i < rawAvatarInfoList.length; i++) {
    const entry = rawAvatarInfoList[i];
    if (!isPlainRecord(entry)) {
      warnings.push(`Skipped malformed avatarInfoList entry at index ${i}.`);
      continue;
    }

    const avatarId = parseFiniteInt(entry.avatarId, 1, 999999999);
    if (avatarId === undefined) {
      warnings.push(`Skipped avatarInfoList entry at index ${i} with missing/invalid avatarId.`);
      continue;
    }

    let charId = ENKA_ID_MAP[avatarId];
    if (!charId) {
      rejectedCharacters.push(String(avatarId));
      continue;
    }

    // Resolve Traveler elemental form strictly via verified `skillDepotId`
    const depotId = parseFiniteInt(entry.skillDepotId, 1, 999999);
    if (charId === 'Traveler') {
      const resolvedTraveler = depotId !== undefined ? TRAVELER_SKILL_DEPOT_MAP[depotId] : undefined;
      if (!resolvedTraveler || !CANONICAL_CHARACTER_IDS.has(resolvedTraveler)) {
        warnings.push(
          `Traveler (avatarId ${avatarId}) has unverified or missing skillDepotId (${String(entry.skillDepotId ?? 'none')}); skipped element-specific gear enrichment.`,
        );
        rejectedCharacters.push(`Traveler(${String(entry.skillDepotId ?? 'unknown')})`);
        continue;
      }
      charId = resolvedTraveler;
    }

    if (FORBIDDEN_RECORD_KEYS.has(charId) || !CANONICAL_CHARACTER_IDS.has(charId)) {
      rejectedCharacters.push(charId);
      continue;
    }

    showcaseCharactersCount++;

    const propMap = isPlainRecord(entry.propMap) ? entry.propMap : undefined;
    const rawLevelObj = propMap && hasOwnSafe(propMap, '4001') && isPlainRecord(propMap['4001']) ? propMap['4001'] : undefined;
    const level =
      parseFiniteInt(rawLevelObj?.val, 1, 90) ??
      parseFiniteInt(rawLevelObj?.ival, 1, 90) ??
      90;
    if (!rawLevelObj) {
      warnings.push(`${charId}: missing propMap["4001"] level; defaulted to 90.`);
    }

    const rawAscObj = propMap && hasOwnSafe(propMap, '1002') && isPlainRecord(propMap['1002']) ? propMap['1002'] : undefined;
    const ascension =
      parseFiniteInt(rawAscObj?.val, 0, 6) ??
      parseFiniteInt(rawAscObj?.ival, 0, 6);

    const constellation = Array.isArray(entry.talentIdList)
      ? Math.max(0, Math.min(6, entry.talentIdList.length))
      : 0;

    // Base talents strictly from `skillLevelMap`; never bake C3/C5 `proudSkillExtraLevelMap` bonuses in.
    const talents = parseCharacterTalents(charId, entry.skillLevelMap, warnings, avatarId, depotId);

    let equippedWeapon: EquippedWeapon | undefined;
    const equipList = Array.isArray(entry.equipList) ? entry.equipList : [];
    const artifactOccurrenceBySig = new Map<string, number>();

    for (const equip of equipList) {
      if (!isPlainRecord(equip)) continue;
      const flat = isPlainRecord(equip.flat) ? equip.flat : undefined;
      const itemIcon = typeof flat?.icon === 'string' ? flat.icon : '';

      // 1. Weapon entry
      if (isPlainRecord(equip.weapon)) {
        const stemMatch = itemIcon.match(WEAPON_ICON_STEM_RE);
        const dbWeapon = stemMatch ? weaponByStem.get(stemMatch[1]) : undefined;
        if (!dbWeapon) {
          unmappedWeapons.push(
            `${charId}: ${stemMatch?.[1] ?? `itemId:${String(equip.itemId ?? 'unknown')}`}`,
          );
          continue;
        }

        const wLevel = parseFiniteInt(equip.weapon.level, 1, 90) ?? 1;
        const wAsc =
          equip.weapon.promoteLevel !== undefined
            ? parseFiniteInt(equip.weapon.promoteLevel, 0, 6) ?? calculateDefaultAscension(wLevel)
            : calculateDefaultAscension(wLevel);

        let affixRank = 0;
        if (isPlainRecord(equip.weapon.affixMap)) {
          for (const k of Object.keys(equip.weapon.affixMap)) {
            if (!hasOwnSafe(equip.weapon.affixMap, k)) continue;
            const parsedRank = parseFiniteInt(equip.weapon.affixMap[k], 0, 4);
            if (parsedRank !== undefined) {
              affixRank = parsedRank;
              break;
            }
          }
        }
        const refinement = Math.max(1, Math.min(5, affixRank + 1));

        equippedWeapon = {
          key: dbWeapon.key,
          name: dbWeapon.name,
          level: wLevel,
          refinement,
          rarity: dbWeapon.rarity,
          ascension: wAsc,
        };

        rawWeapons.push({
          id: `enka_${charId}_${dbWeapon.key}`,
          key: dbWeapon.key,
          name: dbWeapon.name,
          level: wLevel,
          refinement,
          ascension: wAsc,
          rarity: dbWeapon.rarity,
          location: charId,
          lock: true,
        });
        continue;
      }

      // 2. Artifact (reliquary) entry
      if (isPlainRecord(equip.reliquary)) {
        const equipType = typeof flat?.equipType === 'string' ? flat.equipType.trim() : '';
        const slotKey = hasOwnSafe(EQUIP_TYPE_TO_SLOT, equipType)
          ? EQUIP_TYPE_TO_SLOT[equipType]
          : undefined;
        if (!slotKey) {
          unmappedArtifacts.push(`${charId}: unknown equipType "${equipType || 'missing'}"`);
          continue;
        }

        const setMatch = itemIcon.match(RELIC_ICON_SET_ID_RE);
        const setName = setMatch ? artifactSetById.get(setMatch[1]) : undefined;
        if (!setName) {
          unmappedArtifacts.push(
            `${charId} (${slotKey}): unmapped set icon "${itemIcon || `itemId:${String(equip.itemId ?? 'unknown')}`}"`,
          );
          continue;
        }

        const rarity = parseFiniteInt(flat?.rankLevel, 1, 5) ?? 5;
        const maxLvl = MAX_ARTIFACT_LEVEL_BY_RARITY[rarity] ?? 20;
        const enkaLevel = parseFiniteInt(equip.reliquary.level, 1, maxLvl + 1);
        if (enkaLevel === undefined) {
          rejectedArtifacts.push({
            charId,
            slotKey,
            reasons: [`Invalid Enka reliquary level: ${String(equip.reliquary.level)}`],
          });
          continue;
        }
        const level0 = Math.max(0, Math.min(maxLvl, enkaLevel - 1));

        const mainObj = isPlainRecord(flat?.reliquaryMainstat) ? flat.reliquaryMainstat : undefined;
        const mainPropId = typeof mainObj?.mainPropId === 'string' ? mainObj.mainPropId.trim() : '';
        const mainStatKey = hasOwnSafe(FIGHT_PROP_TO_STAT_KEY, mainPropId)
          ? FIGHT_PROP_TO_STAT_KEY[mainPropId]
          : undefined;
        if (!mainStatKey) {
          unmappedProps.add(mainPropId || 'missing_mainPropId');
          unmappedArtifacts.push(
            `${charId} (${slotKey}): unmapped mainPropId "${mainPropId || 'missing'}"`,
          );
          continue;
        }

        const rawSubList = Array.isArray(flat?.reliquarySubstats) ? flat.reliquarySubstats : [];
        const substats: Array<{ key: StatKey; value: number }> = [];
        let hasBadSubstat = false;
        for (const sub of rawSubList) {
          if (!isPlainRecord(sub)) {
            hasBadSubstat = true;
            continue;
          }
          const subPropId = typeof sub.appendPropId === 'string' ? sub.appendPropId.trim() : '';
          const subKey = hasOwnSafe(FIGHT_PROP_TO_STAT_KEY, subPropId)
            ? FIGHT_PROP_TO_STAT_KEY[subPropId]
            : undefined;
          if (!subKey) {
            unmappedProps.add(subPropId || 'missing_appendPropId');
            hasBadSubstat = true;
            continue;
          }
          const statValue = parseFiniteNumber(sub.statValue);
          if (statValue === undefined || statValue <= 0) {
            hasBadSubstat = true;
            continue;
          }
          substats.push({ key: subKey, value: statValue });
        }

        if (hasBadSubstat) {
          rejectedArtifacts.push({
            charId,
            slotKey,
            reasons: ['Artifact contained unmapped or non-finite substat entries.'],
          });
          continue;
        }

        const candidatePiece: ArtifactPiece = {
          slotKey,
          setKey: setName,
          rarity,
          level: level0,
          mainStatKey,
          substats,
          location: charId,
        };

        const validation = validateGoodArtifact(candidatePiece);
        if (!validation.isValid || !validation.sanitizedPiece) {
          rejectedArtifacts.push({
            charId,
            slotKey,
            reasons: validation.errors,
          });
          continue;
        }

        const baseSig = `${normalizeArtifactSetKey(setName)}|${slotKey}|${rarity}|${level0}|${mainStatKey}`;
        const occ = artifactOccurrenceBySig.get(baseSig) ?? 0;
        artifactOccurrenceBySig.set(baseSig, occ + 1);
        const detId = assignDeterministicArtifactId(validation.sanitizedPiece, occ);

        rawArtifacts.push({
          ...validation.sanitizedPiece,
          id: `enka_${detId}`,
        });
      }
    }

    profiles[charId] = {
      id: charId,
      level,
      constellation,
      ...(ascension !== undefined ? { ascension } : {}),
      ...(talents ? { talents } : {}),
      ...(equippedWeapon ? { weapon: equippedWeapon } : {}),
    };
  }

  return {
    goodResult: {
      profiles,
      rawWeapons,
      rawArtifacts,
      rejectedCharacters,
      rejectedArtifactsCount: rejectedArtifacts.length,
      summary: {
        importedCharacters: Object.keys(profiles).length,
        importedWeapons: rawWeapons.length,
        importedArtifacts: rawArtifacts.length,
        rejectedCharacters: rejectedCharacters.length,
        rejectedArtifacts: rejectedArtifacts.length,
      },
    },
    showcaseCharactersCount,
    unmappedWeapons,
    unmappedArtifacts,
    unmappedProps: Array.from(unmappedProps),
    rejectedArtifacts,
    warnings,
  };
}

export interface EnkaEnrichmentOptions {
  overwriteProfiles: boolean;
  overwriteWeapons: boolean;
  overwriteArtifacts: boolean;
}

export const DEFAULT_ENKA_ENRICHMENT_OPTIONS: EnkaEnrichmentOptions = {
  overwriteProfiles: false,
  overwriteWeapons: false,
  overwriteArtifacts: false,
};

export interface EnkaEnrichmentPreview {
  addedCharacters: number;
  updatedCharacters: number;
  skippedCharacters: number;
  addedWeapons: number;
  updatedWeapons: number;
  skippedWeapons: number;
  addedArtifacts: number;
  updatedArtifacts: number;
  skippedArtifacts: number;
}

export interface EnkaEnrichmentPayload {
  mergedGoodResult: GOODMapResult;
  preview: EnkaEnrichmentPreview;
}

function artifactContentFingerprint(art: Partial<ArtifactPiece>): string {
  const subsSig = Array.isArray(art.substats)
    ? art.substats
        .map((s) => `${s?.key ?? ''}:${Number(s?.value ?? 0).toFixed(2)}`)
        .sort((a, b) => a.localeCompare(b))
        .join(',')
    : '';
  return `${normalizeArtifactSetKey(art.setKey)}|${art.slotKey ?? ''}|${art.rarity ?? 5}|${art.level ?? 20}|${art.mainStatKey ?? ''}|${subsSig}`;
}

/**
 * Computes a GOOD-precedence, duplicate-safe enrichment payload and exact diff preview.
 * By default (`DEFAULT_ENKA_ENRICHMENT_OPTIONS`), existing character levels/constellations/talents,
 * equipped weapons, and equipped artifacts are preserved untouched — only missing slots/fields are filled.
 */
export function buildEnkaEnrichmentPayload(
  existingState: {
    profiles: Record<string, OwnedCharacterProfile>;
    weapons: OwnedWeapon[];
    artifacts: ArtifactPiece[];
  },
  parsed: EnkaShowcaseParseResult,
  options: EnkaEnrichmentOptions = DEFAULT_ENKA_ENRICHMENT_OPTIONS,
): EnkaEnrichmentPayload {
  const mergedProfiles: Record<string, OwnedCharacterProfile> = {};
  for (const [k, v] of Object.entries(existingState.profiles)) {
    if (FORBIDDEN_RECORD_KEYS.has(k)) continue;
    mergedProfiles[k] = { ...v };
  }

  let addedCharacters = 0;
  let updatedCharacters = 0;
  let skippedCharacters = 0;

  for (const [charId, inc] of Object.entries(parsed.goodResult.profiles)) {
    if (FORBIDDEN_RECORD_KEYS.has(charId)) continue;
    const cur = mergedProfiles[charId];
    if (!cur) {
      mergedProfiles[charId] = { ...inc };
      addedCharacters++;
      continue;
    }

    if (options.overwriteProfiles) {
      mergedProfiles[charId] = {
        ...inc,
        weapon: options.overwriteWeapons ? (inc.weapon ?? cur.weapon) : (cur.weapon ?? inc.weapon),
        talents: inc.talents ?? cur.talents,
        ascension: inc.ascension ?? cur.ascension,
      };
      updatedCharacters++;
      continue;
    }

    // Non-destructive fill-missing mode: never overwrite existing richer GOOD data.
    let changed = false;
    const next: OwnedCharacterProfile = { ...cur };
    if (next.ascension === undefined && inc.ascension !== undefined) {
      next.ascension = inc.ascension;
      changed = true;
    }
    if (!next.talents && inc.talents) {
      next.talents = inc.talents;
      changed = true;
    }
    if (!next.weapon && inc.weapon) {
      next.weapon = inc.weapon;
      changed = true;
    }
    if (changed) {
      mergedProfiles[charId] = next;
      updatedCharacters++;
    } else {
      skippedCharacters++;
    }
  }

  // Merge weapons with duplicate protection & zero silent deletion
  const mergedWeapons: OwnedWeapon[] = existingState.weapons.map((w) => ({ ...w }));
  let addedWeapons = 0;
  let updatedWeapons = 0;
  let skippedWeapons = 0;

  for (const incW of parsed.goodResult.rawWeapons) {
    const owner = incW.location ? normalizeCharacterLocation(incW.location) : undefined;
    if (!owner) continue;

    const existingOnOwnerIdx = mergedWeapons.findIndex(
      (w) => normalizeCharacterLocation(w.location) === owner,
    );
    const sameInstanceIdx = mergedWeapons.findIndex((w) => w.id === incW.id);
    const sameSpecOnOwnerIdx = mergedWeapons.findIndex(
      (w) =>
        normalizeCharacterLocation(w.location) === owner &&
        w.key === incW.key &&
        w.level === incW.level &&
        w.refinement === incW.refinement,
    );

    if (sameSpecOnOwnerIdx >= 0) {
      skippedWeapons++;
      continue;
    }

    if (existingOnOwnerIdx >= 0 && !options.overwriteWeapons) {
      skippedWeapons++;
      continue;
    }

    if (options.overwriteWeapons && existingOnOwnerIdx >= 0) {
      // Unassign any previous weapons on owner to bag rather than deleting them
      for (let wi = 0; wi < mergedWeapons.length; wi++) {
        if (wi !== sameInstanceIdx && normalizeCharacterLocation(mergedWeapons[wi].location) === owner) {
          mergedWeapons[wi] = { ...mergedWeapons[wi], location: undefined };
        }
      }
    }

    if (sameInstanceIdx >= 0) {
      mergedWeapons[sameInstanceIdx] = { ...incW, location: owner };
      updatedWeapons++;
    } else {
      mergedWeapons.push({ ...incW, location: owner });
      addedWeapons++;
    }
  }

  // Merge artifacts with fingerprint deduplication & GOOD-precedence protection
  const mergedArtifacts: ArtifactPiece[] = existingState.artifacts.map((a) => ({ ...a }));
  const fingerprintToIdx = new Map<string, number>();
  for (let i = 0; i < mergedArtifacts.length; i++) {
    const fp = artifactContentFingerprint(mergedArtifacts[i]);
    if (!fingerprintToIdx.has(fp)) {
      fingerprintToIdx.set(fp, i);
    }
  }

  let addedArtifacts = 0;
  let updatedArtifacts = 0;
  let skippedArtifacts = 0;

  for (const incA of parsed.goodResult.rawArtifacts as ArtifactPiece[]) {
    const owner = incA.location ? normalizeCharacterLocation(incA.location) : undefined;
    if (!owner) continue;

    const fp = artifactContentFingerprint(incA);
    const matchedIdx = fingerprintToIdx.get(fp);

    // Already present with identical fingerprint on the same character -> strict idempotent skip
    if (
      matchedIdx !== undefined &&
      normalizeCharacterLocation(mergedArtifacts[matchedIdx].location) === owner
    ) {
      skippedArtifacts++;
      continue;
    }

    const equippedSlotIdx = mergedArtifacts.findIndex(
      (a) =>
        normalizeCharacterLocation(a.location) === owner &&
        a.slotKey === incA.slotKey,
    );

    if (equippedSlotIdx >= 0 && !options.overwriteArtifacts) {
      skippedArtifacts++;
      continue;
    }

    if (options.overwriteArtifacts && equippedSlotIdx >= 0) {
      // Move any existing artifacts on (owner, slotKey) to bag rather than deleting them
      for (let ai = 0; ai < mergedArtifacts.length; ai++) {
        if (
          ai !== matchedIdx &&
          normalizeCharacterLocation(mergedArtifacts[ai].location) === owner &&
          mergedArtifacts[ai].slotKey === incA.slotKey
        ) {
          mergedArtifacts[ai] = { ...mergedArtifacts[ai], location: undefined };
        }
      }
    }

    if (matchedIdx !== undefined) {
      if (options.overwriteArtifacts || !mergedArtifacts[matchedIdx].location) {
        mergedArtifacts[matchedIdx] = {
          ...mergedArtifacts[matchedIdx],
          location: owner,
        };
        updatedArtifacts++;
      } else {
        skippedArtifacts++;
      }
      continue;
    }

    fingerprintToIdx.set(fp, mergedArtifacts.length);
    mergedArtifacts.push({ ...incA, location: owner });
    addedArtifacts++;
  }

  return {
    mergedGoodResult: {
      profiles: mergedProfiles,
      rawWeapons: mergedWeapons,
      rawArtifacts: mergedArtifacts,
      rejectedCharacters: parsed.goodResult.rejectedCharacters,
      rejectedArtifactsCount: parsed.goodResult.rejectedArtifactsCount,
      summary: {
        importedCharacters: Object.keys(mergedProfiles).length,
        importedWeapons: mergedWeapons.length,
        importedArtifacts: mergedArtifacts.length,
        rejectedCharacters: parsed.goodResult.rejectedCharacters?.length ?? 0,
        rejectedArtifacts: parsed.goodResult.rejectedArtifactsCount ?? 0,
      },
    },
    preview: {
      addedCharacters,
      updatedCharacters,
      skippedCharacters,
      addedWeapons,
      updatedWeapons,
      skippedWeapons,
      addedArtifacts,
      updatedArtifacts,
      skippedArtifacts,
    },
  };
}

/**
 * Applies an opt-in Enka showcase gear enrichment transaction atomically,
 * reusing `applyGOODImportTransaction` with dedicated rollback snapshot key `PRE_ENKA_ENRICH_SNAPSHOT_KEY`.
 */
export function applyEnkaEnrichmentTransaction(input: {
  existingProfiles: Record<string, OwnedCharacterProfile>;
  existingWeapons: OwnedWeapon[];
  existingArtifacts: ArtifactPiece[];
  parsed: EnkaShowcaseParseResult;
  options: EnkaEnrichmentOptions;
  nickname?: string;
}): GOODImportTransactionResult & { preview: EnkaEnrichmentPreview } {
  const { mergedGoodResult, preview } = buildEnkaEnrichmentPayload(
    {
      profiles: input.existingProfiles,
      weapons: input.existingWeapons,
      artifacts: input.existingArtifacts,
    },
    input.parsed,
    input.options,
  );

  const txResult = applyGOODImportTransaction({
    existingProfiles: input.existingProfiles,
    existingWeapons: input.existingWeapons,
    parsedResult: mergedGoodResult,
    overwriteAll: true, // Arrays are already non-destructively merged above (zero gear deletion)
    sourceName: `Enka Showcase (${input.nickname ?? 'Traveler'})`,
    snapshotKey: PRE_ENKA_ENRICH_SNAPSHOT_KEY,
  });

  if (!txResult.success) {
    return { ...txResult, preview };
  }

  const summaryParts = [
    `${preview.addedCharacters + preview.updatedCharacters} character(s)`,
    `${preview.addedWeapons + preview.updatedWeapons} weapon(s)`,
    `${preview.addedArtifacts + preview.updatedArtifacts} artifact(s)`,
  ];
  const skippedTotal =
    preview.skippedCharacters + preview.skippedWeapons + preview.skippedArtifacts;

  return {
    ...txResult,
    preview,
    message: `Enriched showcase gear: applied ${summaryParts.join(', ')}${
      skippedTotal > 0 ? ` (${skippedTotal} existing item(s) preserved)` : ''
    }. Undo available.`,
  };
}
