#!/usr/bin/env node

/**
 * Deterministically generates lightweight core projections from canonical SSOT files:
 *   - src/data/characters.ts -> src/data/characters-core.ts
 *   - src/data/weapons.ts    -> src/data/weapons-core.ts
 *
 * Keeps prose descriptions, full talent arrays, full constellation arrays,
 * weapon passive prose, and R1-R5 refinement text out of the initial/solver chunks.
 * 100% field-by-field parity with the SSOT is enforced by scripts/audit-game-data.mjs
 * and src/data/data-integrity.test.ts.
 */

import fs from 'fs';
import path from 'path';

function readNormalized(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
}

function parseCharactersSSOT(charText) {
  const characters = [];
  for (const line of charText.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('{"id":')) {
      characters.push(JSON.parse(trimmed.replace(/,\s*$/, '')));
    }
  }
  return characters;
}

function parseWeaponsSSOT(weaponsText) {
  const startIdx = weaponsText.indexOf('export const WEAPONS_DATA: WeaponData[] = [');
  const endIdx = weaponsText.indexOf('];\n\nexport const WEAPONS_BY_KEY');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('Could not locate WEAPONS_DATA array boundaries in src/data/weapons.ts');
  }
  const arrayJson = weaponsText.slice(startIdx + 'export const WEAPONS_DATA: WeaponData[] = '.length, endIdx + 1);
  return JSON.parse(arrayJson);
}

function projectCoreCharacter(char) {
  const burstTalent = Array.isArray(char.talents)
    ? char.talents.find((t) => t.type === 'burst')
    : undefined;
  const burstEnergyCost =
    burstTalent && typeof burstTalent.energyCost === 'number' ? burstTalent.energyCost : undefined;

  const coreBuild = char.build
    ? {
        ...char.build,
        artifacts: Array.isArray(char.build.artifacts)
          ? char.build.artifacts.map((a) => ({ name: a.name, pieces: a.pieces }))
          : [],
      }
    : undefined;

  const projected = {
    id: char.id,
    name: char.name,
    element: char.element,
    weapon: char.weapon,
    rarity: char.rarity,
    roles: char.roles,
    tags: char.tags,
    ...(char.icon !== undefined ? { icon: char.icon } : {}),
    ...(char.sideIcon !== undefined ? { sideIcon: char.sideIcon } : {}),
    ...(char.stats !== undefined ? { stats: char.stats } : {}),
    ...(burstEnergyCost !== undefined ? { burstEnergyCost } : {}),
    ...(coreBuild !== undefined ? { build: coreBuild } : {}),
  };
  return projected;
}

export function buildConstellationSummariesContent(characters) {
  const mapObj = {};
  for (const char of characters) {
    mapObj[char.id] = Array.isArray(char.constellations)
      ? char.constellations.map((c) => ({
          level: c.level,
          name: c.name,
          summary: c.description.slice(0, 140) + (c.description.length > 140 ? '...' : ''),
        }))
      : [];
  }
  const entries = Object.entries(mapObj)
    .map(([id, list]) => `  ${JSON.stringify(id)}: ${JSON.stringify(list)}`)
    .join(',\n');
  return `// AUTO-GENERATED FROM src/data/characters.ts by scripts/sync-core-datasets.mjs — DO NOT EDIT MANUALLY
export interface ConstellationSummaryEntry {
  level: number;
  name: string;
  summary: string;
}

export const CHARACTER_CONSTELLATION_SUMMARIES: Record<string, ConstellationSummaryEntry[]> = {
${entries}
};
`;
}

function projectCoreWeapon(weapon) {
  return {
    key: weapon.key,
    name: weapon.name,
    weaponType: weapon.weaponType,
    rarity: weapon.rarity,
    isCombatWeapon: weapon.isCombatWeapon,
    baseAtk: weapon.baseAtk,
    ...(weapon.subStatType !== undefined ? { subStatType: weapon.subStatType } : {}),
    ...(weapon.subStatValue !== undefined ? { subStatValue: weapon.subStatValue } : {}),
    ...(weapon.tags !== undefined ? { tags: weapon.tags } : {}),
    ...(weapon.icon !== undefined ? { icon: weapon.icon } : {}),
  };
}

export function buildCharactersCoreContent(characters) {
  const rows = characters.map((c) => `  ${JSON.stringify(projectCoreCharacter(c))}`).join(',\n');
  return `// AUTO-GENERATED FROM src/data/characters.ts by scripts/sync-core-datasets.mjs — DO NOT EDIT MANUALLY
import type { CoreCharacter } from '../types/genshin';

export const CHARACTERS_CORE: CoreCharacter[] = [
${rows}
];

export const CHARACTER_CORE_BY_ID: Map<string, CoreCharacter> = new Map();
export const CHARACTER_CORE_BY_NORM_KEY: Map<string, CoreCharacter> = new Map();

for (const char of CHARACTERS_CORE) {
  CHARACTER_CORE_BY_ID.set(char.id, char);
  const idLower = char.id.toLowerCase();
  const idStrip = char.id.replace(/[\\s\\-_]/g, '').toLowerCase();
  const nameLower = char.name.toLowerCase();
  const nameStrip = char.name.replace(/[\\s\\-_]/g, '').toLowerCase();
  CHARACTER_CORE_BY_NORM_KEY.set(idLower, char);
  CHARACTER_CORE_BY_NORM_KEY.set(idStrip, char);
  CHARACTER_CORE_BY_NORM_KEY.set(nameLower, char);
  CHARACTER_CORE_BY_NORM_KEY.set(nameStrip, char);
}

export function getCharacterCoreById(idOrName: string): CoreCharacter | undefined {
  if (!idOrName || typeof idOrName !== 'string') return undefined;
  return (
    CHARACTER_CORE_BY_ID.get(idOrName) ??
    CHARACTER_CORE_BY_NORM_KEY.get(idOrName.trim().replace(/[\\s\\-_]/g, '').toLowerCase())
  );
}
`;
}

export function buildWeaponsCoreContent(weapons) {
  const rows = weapons.map((w) => `  ${JSON.stringify(projectCoreWeapon(w))}`).join(',\n');
  return `// AUTO-GENERATED FROM src/data/weapons.ts by scripts/sync-core-datasets.mjs — DO NOT EDIT MANUALLY
import type { CoreWeaponData, WeaponType } from '../types/genshin';

export function normalizeWeaponCoreKey(nameOrKey: string): string {
  if (!nameOrKey || typeof nameOrKey !== 'string') return '';
  return nameOrKey
    .trim()
    .replace(/^["'“”«»]+|["'“”«»]+$/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

export const WEAPONS_CORE: CoreWeaponData[] = [
${rows}
];

export const WEAPONS_CORE_BY_KEY: Record<string, CoreWeaponData> = {};
export const CANONICAL_WEAPON_CORE_MAP: Map<string, CoreWeaponData> = new Map();
export const WEAPONS_CORE_BY_TYPE: Record<WeaponType, CoreWeaponData[]> = {
  Sword: [],
  Claymore: [],
  Polearm: [],
  Bow: [],
  Catalyst: [],
};

for (const weapon of WEAPONS_CORE) {
  WEAPONS_CORE_BY_KEY[weapon.key] = weapon;
  const strippedName = weapon.name.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
  if (strippedName !== weapon.name) {
    CANONICAL_WEAPON_CORE_MAP.set(normalizeWeaponCoreKey(strippedName), weapon);
  }
  CANONICAL_WEAPON_CORE_MAP.set(normalizeWeaponCoreKey(weapon.key), weapon);
  CANONICAL_WEAPON_CORE_MAP.set(normalizeWeaponCoreKey(weapon.name), weapon);
  if (WEAPONS_CORE_BY_TYPE[weapon.weaponType]) {
    WEAPONS_CORE_BY_TYPE[weapon.weaponType].push(weapon);
  }
}

// Canonical Aliases & Quest Variants (mirrors src/data/weapons.ts)
if (CANONICAL_WEAPON_CORE_MAP.has('dialoguesofthedesertsages')) {
  CANONICAL_WEAPON_CORE_MAP.set('dialogueofthedesertsages', CANONICAL_WEAPON_CORE_MAP.get('dialoguesofthedesertsages')!);
}
if (WEAPONS_CORE_BY_KEY['TheCatch']) {
  CANONICAL_WEAPON_CORE_MAP.set('thecatch', WEAPONS_CORE_BY_KEY['TheCatch']);
  CANONICAL_WEAPON_CORE_MAP.set('catch', WEAPONS_CORE_BY_KEY['TheCatch']);
}
if (WEAPONS_CORE_BY_KEY['UltimateOverlordSMegaMagicSword']) {
  CANONICAL_WEAPON_CORE_MAP.set('ultimateoverlordsmegamagicsword', WEAPONS_CORE_BY_KEY['UltimateOverlordSMegaMagicSword']);
  CANONICAL_WEAPON_CORE_MAP.set('ultimateoverlordmegamagicsword', WEAPONS_CORE_BY_KEY['UltimateOverlordSMegaMagicSword']);
  CANONICAL_WEAPON_CORE_MAP.set('megamagicsword', WEAPONS_CORE_BY_KEY['UltimateOverlordSMegaMagicSword']);
}
if (WEAPONS_CORE_BY_KEY['PrimordialJadeWingedSpear']) {
  CANONICAL_WEAPON_CORE_MAP.set('primordialjadewingedspear', WEAPONS_CORE_BY_KEY['PrimordialJadeWingedSpear']);
  CANONICAL_WEAPON_CORE_MAP.set('pjws', WEAPONS_CORE_BY_KEY['PrimordialJadeWingedSpear']);
}
if (WEAPONS_CORE_BY_KEY['StaffOfHoma']) {
  CANONICAL_WEAPON_CORE_MAP.set('homa', WEAPONS_CORE_BY_KEY['StaffOfHoma']);
}
if (WEAPONS_CORE_BY_KEY['ThrillingTalesOfDragonSlayers']) {
  CANONICAL_WEAPON_CORE_MAP.set('ttds', WEAPONS_CORE_BY_KEY['ThrillingTalesOfDragonSlayers']);
}
if (WEAPONS_CORE_BY_KEY['TheWidsith']) {
  CANONICAL_WEAPON_CORE_MAP.set('widsith', WEAPONS_CORE_BY_KEY['TheWidsith']);
}
if (WEAPONS_CORE_BY_KEY['PrizedIsshinBlade']) {
  CANONICAL_WEAPON_CORE_MAP.set('prizedisshinblade', WEAPONS_CORE_BY_KEY['PrizedIsshinBlade']);
  CANONICAL_WEAPON_CORE_MAP.set('prizedisshinblade0', WEAPONS_CORE_BY_KEY['PrizedIsshinBlade']);
}
if (WEAPONS_CORE_BY_KEY['PrizedIsshinBlade1']) {
  CANONICAL_WEAPON_CORE_MAP.set('prizedisshinblade1', WEAPONS_CORE_BY_KEY['PrizedIsshinBlade1']);
}
if (WEAPONS_CORE_BY_KEY['PrizedIsshinBlade2']) {
  CANONICAL_WEAPON_CORE_MAP.set('prizedisshinblade2', WEAPONS_CORE_BY_KEY['PrizedIsshinBlade2']);
}

export function getWeaponCoreByKey(keyOrName: string): CoreWeaponData | undefined {
  if (!keyOrName || typeof keyOrName !== 'string') return undefined;
  if (WEAPONS_CORE_BY_KEY[keyOrName]) {
    return WEAPONS_CORE_BY_KEY[keyOrName];
  }
  const stripped = keyOrName.trim().replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
  if (WEAPONS_CORE_BY_KEY[stripped]) {
    return WEAPONS_CORE_BY_KEY[stripped];
  }
  const normalized = normalizeWeaponCoreKey(keyOrName);
  return CANONICAL_WEAPON_CORE_MAP.get(normalized);
}

export function getWeaponCoreByName(name: string): CoreWeaponData | undefined {
  return getWeaponCoreByKey(name);
}
`;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sync-core-datasets.mjs')) {
  const characters = parseCharactersSSOT(readNormalized('src/data/characters.ts'));
  const weapons = parseWeaponsSSOT(readNormalized('src/data/weapons.ts'));

  fs.writeFileSync('src/data/characters-core.ts', buildCharactersCoreContent(characters), 'utf8');
  fs.writeFileSync(
    'src/data/character-constellation-summaries.ts',
    buildConstellationSummariesContent(characters),
    'utf8',
  );
  fs.writeFileSync('src/data/weapons-core.ts', buildWeaponsCoreContent(weapons), 'utf8');

  console.log(
    `✓ Synchronized ${characters.length} characters -> src/data/characters-core.ts (+ character-constellation-summaries.ts) & ${weapons.length} weapons -> src/data/weapons-core.ts`,
  );
}
