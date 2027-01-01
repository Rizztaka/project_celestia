import type { ArtifactSlot, Element, StatKey } from '../types/genshin';
import type {
  CombatScenarioConfig,
  ResolvedCharacterBuild,
  TeamBuildSnapshot,
  TeamCombatEvaluation,
} from '../types/team-optimizer';
import { getArtifactMainStatValue } from '../data/artifact-main-stats';

export interface GCSimExportResult {
  script: string;
  mappedCharacterCount: number;
  unmappableEntities: string[];
}

export interface GCSimExportOptions {
  dominantElement?: Element | 'Physical';
  combatEval?: TeamCombatEvaluation;
}

const CHAR_ID_TO_GCSIM: Record<string, string> = {
  Xiangling: 'xiangling',
  Xingqiu: 'xingqiu',
  Bennett: 'bennett',
  RaidenShogun: 'raidenshogun',
  KaedeharaKazuha: 'kazuha',
  Sucrose: 'sucrose',
  Furina: 'furina',
  Nahida: 'nahida',
  Fischl: 'fischl',
  Yelan: 'yelan',
  Zhongli: 'zhongli',
  HuTao: 'hutao',
  Alhaitham: 'alhaitham',
  Chevreuse: 'chevreuse',
  Clorinde: 'clorinde',
  Arlecchino: 'arlecchino',
  KukiShinobu: 'kuki',
  Faruzan: 'faruzan',
  YaeMiko: 'yaemiko',
  KamisatoAyaka: 'ayaka',
  Neuvillette: 'neuvillette',
  SangonomiyaKokomi: 'kokomi',
  Mavuika: 'mavuika',
  Xilonen: 'xilonen',
  Citlali: 'citlali',
  Navia: 'navia',
  Kinich: 'kinich',
  Mualani: 'mualani',
  Chasca: 'chasca',
  Wriothesley: 'wriothesley',
  Xiao: 'xiao',
  Wanderer: 'wanderer',
  AratakiItto: 'itto',
  Ganyu: 'ganyu',
  Lyney: 'lyney',
  Varesa: 'varesa',
  Nilou: 'nilou',
  Thoma: 'thoma',
  // Phase 11 Wave 3 verified against genshinsim/gcsim pkg/shortcut/character.dm.go
  Skirk: 'skirk',
  Nicole: 'nicole',
  Varka: 'varka',
  Sandrone: 'sandrone',
  Durin: 'durin',
  Aino: 'aino',
  Beidou: 'beidou',
  Tartaglia: 'tartaglia',
  KamisatoAyato: 'ayato',
  Yoimiya: 'yoimiya',
  Tighnari: 'tighnari',
  Cyno: 'cyno',
  Keqing: 'keqing',
  Shenhe: 'shenhe',
  Emilie: 'emilie',
  Escoffier: 'escoffier',
  Chiori: 'chiori',
  Albedo: 'albedo',
  Xianyun: 'xianyun',
  Venti: 'venti',
  Diluc: 'diluc',
  Eula: 'eula',
  Mona: 'mona',
};

const STAT_TO_GCSIM: Partial<Record<StatKey | string, string>> = {
  hp: 'hp',
  hp_: 'hp%',
  atk: 'atk',
  atk_: 'atk%',
  def: 'def',
  def_: 'def%',
  eleMas: 'em',
  enerRech_: 'er',
  critRate_: 'cr',
  critDMG_: 'cd',
  heal_: 'heal',
  pyro_dmg_: 'pyro%',
  hydro_dmg_: 'hydro%',
  electro_dmg_: 'electro%',
  anemo_dmg_: 'anemo%',
  dendro_dmg_: 'dendro%',
  cryo_dmg_: 'cryo%',
  geo_dmg_: 'geo%',
  physical_dmg_: 'phys%',
};

function toGCSimSetSlug(setName: string): string {
  return setName.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function toGCSimWeaponSlug(nameOrKey: string): string {
  return nameOrKey.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const GOBLET_STAT_TO_ELEMENT: Partial<Record<StatKey, Element | 'Physical'>> = {
  pyro_dmg_: 'Pyro',
  hydro_dmg_: 'Hydro',
  electro_dmg_: 'Electro',
  anemo_dmg_: 'Anemo',
  dendro_dmg_: 'Dendro',
  cryo_dmg_: 'Cryo',
  geo_dmg_: 'Geo',
  physical_dmg_: 'Physical',
};

const ALL_RES_ELEMENTS: readonly (Element | 'Physical')[] = [
  'Pyro',
  'Hydro',
  'Anemo',
  'Electro',
  'Dendro',
  'Cryo',
  'Geo',
  'Physical',
];

function isGCSimPercentStat(statSlug: string): boolean {
  return (
    statSlug.endsWith('%') ||
    statSlug === 'cr' ||
    statSlug === 'cd' ||
    statSlug === 'er' ||
    statSlug === 'heal'
  );
}

function resolveDominantElement(
  snapshot: TeamBuildSnapshot,
  options?: GCSimExportOptions,
): Element | 'Physical' {
  if (options?.dominantElement) {
    return options.dominantElement;
  }
  if (options?.combatEval) {
    const entries = Object.values(options.combatEval.byCharacter);
    if (entries.length > 0) {
      entries.sort((a, b) => b.totalDamage - a.totalDamage);
      const topMember = snapshot.members.find((m) => m.characterId === entries[0].characterId);
      if (topMember) return topMember.element;
    }
  }
  // Prefer elemental/physical DMG goblet counts as a signal for carry damage type
  const dmgCounts = new Map<Element | 'Physical', number>();
  for (const m of snapshot.members) {
    const gob = m.artifacts.goblet;
    const gobEl = gob ? GOBLET_STAT_TO_ELEMENT[gob.mainStatKey] : undefined;
    if (gobEl) {
      dmgCounts.set(gobEl, (dmgCounts.get(gobEl) ?? 0) + 1);
    }
  }
  if (dmgCounts.size > 0) {
    return Array.from(dmgCounts.entries()).sort((a, b) => b[1] - a[1])[0][0];
  }
  // Fallback to most common member element (first member wins ties)
  const memberCounts = new Map<Element, number>();
  for (const m of snapshot.members) {
    memberCounts.set(m.element, (memberCounts.get(m.element) ?? 0) + 1);
  }
  if (memberCounts.size > 0) {
    return Array.from(memberCounts.entries()).sort((a, b) => b[1] - a[1])[0][0];
  }
  return 'Pyro';
}

function formatCharacterBlock(
  member: ResolvedCharacterBuild,
  unmappableEntities: string[],
): string[] {
  const gcsimChar = CHAR_ID_TO_GCSIM[member.characterId];
  if (!gcsimChar) {
    unmappableEntities.push(`${member.name} (${member.characterId}): not present in verified gcsim character map.`);
  }
  const slug = gcsimChar ?? member.characterId.toLowerCase();
  const lines: string[] = [];

  lines.push(
    `${slug} char lvl=${member.level}/90 cons=${member.constellation} talent=${member.talents.auto},${member.talents.skill},${member.talents.burst};`,
  );

  if (member.weapon) {
    lines.push(
      `${slug} add weapon="${toGCSimWeaponSlug(member.weapon.name)}" refine=${member.weapon.refinement} lvl=${member.weapon.level}/90;`,
    );
  }

  for (const set4 of member.active4pcSets) {
    lines.push(`${slug} add set="${toGCSimSetSlug(set4)}" count=4;`);
  }
  if (member.active4pcSets.length === 0) {
    for (const set2 of member.active2pcSets.slice(0, 2)) {
      lines.push(`${slug} add set="${toGCSimSetSlug(set2)}" count=2;`);
    }
  }

  const statTotals: Record<string, number> = {};
  for (const slot of ['flower', 'plume', 'sands', 'goblet', 'circlet'] as ArtifactSlot[]) {
    const p = member.artifacts[slot];
    if (!p) continue;
    const msKey = STAT_TO_GCSIM[p.mainStatKey];
    if (msKey) {
      const mainVal = getArtifactMainStatValue(p.mainStatKey, p.rarity, p.level);
      statTotals[msKey] = (statTotals[msKey] ?? 0) + (isGCSimPercentStat(msKey) ? mainVal / 100 : mainVal);
    }
    for (const sub of p.substats) {
      const sk = STAT_TO_GCSIM[sub.key];
      if (!sk) continue;
      statTotals[sk] = (statTotals[sk] ?? 0) + (isGCSimPercentStat(sk) ? sub.value / 100 : sub.value);
    }
  }

  const statTokens = Object.entries(statTotals)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}=${v.toFixed(k === 'em' || k === 'hp' || k === 'atk' ? 1 : 4)}`);
  if (statTokens.length > 0) {
    lines.push(`${slug} add stats ${statTokens.join(' ')};`);
  }
  return lines;
}

/**
 * Exports a resolved Celestia team snapshot + combat scenario into a valid gcsim config script,
 * explicitly reporting any unmapped v7.2 or custom characters.
 */
export function exportTeamToGCSimConfig(
  snapshot: TeamBuildSnapshot,
  scenario: CombatScenarioConfig,
  options?: GCSimExportOptions,
): GCSimExportResult {
  const unmappableEntities: string[] = [];
  const dominantElement = resolveDominantElement(snapshot, options);
  const dominantRes = scenario.baseResistances[dominantElement] ?? 10;
  const distinctResValues = new Set(
    ALL_RES_ELEMENTS.map((el) => scenario.baseResistances[el] ?? 10),
  );
  const lines: string[] = [
    '# Exported from Project Celestia M13 Team-Aware Artifact Optimizer',
    `options swap_delay=12 iteration=1000 duration=${Math.round(scenario.rotationDurationOverrideSec ?? 20)};`,
  ];

  if (distinctResValues.size > 1) {
    const resList = ALL_RES_ELEMENTS.map(
      (el) => `${el}:${(scenario.baseResistances[el] ?? 10).toFixed(0)}%`,
    ).join(', ');
    lines.push(
      `# Note: Enemy base RES differs by element (${resList}); gcsim uses one scalar resist — using dominant element ${dominantElement}.`,
    );
  }

  lines.push(
    `target lvl=${scenario.enemyLevel} resist=${(dominantRes / 100).toFixed(2)} hp=10000000;`,
    '',
  );

  let mappedCharacterCount = 0;
  for (const member of snapshot.members) {
    const beforeLen = unmappableEntities.length;
    lines.push(...formatCharacterBlock(member, unmappableEntities));
    lines.push('');
    if (unmappableEntities.length === beforeLen) {
      mappedCharacterCount += 1;
    }
  }

  const activeNames = snapshot.members.map((m) => CHAR_ID_TO_GCSIM[m.characterId] ?? m.characterId.toLowerCase());
  if (activeNames.length > 0) {
    lines.push(`active ${activeNames[0]};`);
  }

  return {
    script: lines.join('\n'),
    mappedCharacterCount,
    unmappableEntities,
  };
}
