import type { ArtifactSlot, StatKey } from '../types/genshin';
import type { CombatScenarioConfig, ResolvedCharacterBuild, TeamBuildSnapshot } from '../types/team-optimizer';

export interface GCSimExportResult {
  script: string;
  mappedCharacterCount: number;
  unmappableEntities: string[];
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
      // Main stat numeric fallback approximated linearly for script readability
      statTotals[msKey] = (statTotals[msKey] ?? 0) + (msKey.endsWith('%') ? 0.466 : msKey === 'em' ? 186.5 : 311);
    }
    for (const sub of p.substats) {
      const sk = STAT_TO_GCSIM[sub.key];
      if (!sk) continue;
      const isPct = sk.endsWith('%') || sk === 'cr' || sk === 'cd' || sk === 'er';
      statTotals[sk] = (statTotals[sk] ?? 0) + (isPct ? sub.value / 100 : sub.value);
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
): GCSimExportResult {
  const unmappableEntities: string[] = [];
  const lines: string[] = [
    '# Exported from Project Celestia M13 Team-Aware Artifact Optimizer',
    `options swap_delay=12 iteration=1000 duration=${Math.round(scenario.rotationDurationOverrideSec ?? 20)};`,
    `target lvl=${scenario.enemyLevel} resist=${(scenario.baseResistances.Pyro / 100).toFixed(2)} hp=10000000;`,
    '',
  ];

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
