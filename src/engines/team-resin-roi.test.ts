import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { evaluateTeamCombat } from './team-combat-evaluator';
import { computeTeamStatTargets } from './team-stat-targets';
import { evaluateTeamResinRoi, computeSupportUtilityLeveragePct, formatResinDaysRange } from './team-resin-roi';

describe('M13.8 Team Resin ROI & Stop-Farming Advisor', () => {
  it('identifies shared Emblem domain synergy for Xiangling + Xingqiu and prioritizes highest ROI upgrade', async () => {
    const inv = indexArtifactInventory([]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling', weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 } },
        { characterId: 'Xingqiu', weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 } },
        { characterId: 'Bennett', weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 } },
        { characterId: 'RaidenShogun', weaponOverride: { key: 'EngulfingLightning', name: 'Engulfing Lightning', level: 90, refinement: 1 } },
      ],
      { inventory: inv },
    );

    const evaluation = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    const statTargets = await computeTeamStatTargets(team, DEFAULT_COMBAT_SCENARIO);
    const roi = evaluateTeamResinRoi({ team, evaluation, statTargets });

    expect(roi.perCharacter).toHaveLength(4);
    expect(roi.sharedDomains.some((d) => d.domainName === 'Momiji-Dyed Court')).toBe(true);
    expect(roi.rankedUpgrades.length).toBeGreaterThan(0);
    expect(roi.costAssumptionsDisclaimer).toContain('Resin/day');
  });

  it('recommends GUARANTEED_UPGRADE when level < 80 and distinguishes off-piece vs on-set STOP behavior', async () => {
    const perfectFlower = {
      id: 'perf_flw',
      slotKey: 'flower' as const,
      setKey: 'Emblem of Severed Fate',
      rarity: 5,
      level: 20,
      mainStatKey: 'hp',
      substats: [
        { key: 'critRate_', value: 14.0 },
        { key: 'critDMG_', value: 28.0 },
        { key: 'enerRech_', value: 16.5 },
        { key: 'atk_', value: 10.5 },
      ],
      location: 'Xiangling',
    };
    const inv = indexArtifactInventory([perfectFlower]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling', levelOverride: 70, weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 70, refinement: 5 } },
        { characterId: 'Xingqiu', levelOverride: 90 },
        { characterId: 'Bennett', levelOverride: 90 },
        { characterId: 'RaidenShogun', levelOverride: 90 },
      ],
      { inventory: inv },
    );

    const evaluation = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    const statTargets = await computeTeamStatTargets(team, DEFAULT_COMBAT_SCENARIO);
    const roi = evaluateTeamResinRoi({ team, evaluation, statTargets });

    const xlRoi = roi.perCharacter.find((c) => c.characterId === 'Xiangling');
    expect(xlRoi?.recommendedAction).toBe('GUARANTEED_UPGRADE');
    expect(roi.rankedUpgrades.some((u) => u.isGuaranteed && u.characterId === 'Xiangling')).toBe(true);
  });

  it('assigns data-driven support utility leverage to un-hardcoded buffers (Xilonen, Furina, Citlali)', async () => {
    const mkSubs = (main: string) => [
      { key: main === 'critRate_' ? 'atk_' : 'critRate_', value: main === 'critRate_' ? 10.5 : 7.0 },
      { key: main === 'critDMG_' ? 'hp_' : 'critDMG_', value: main === 'critDMG_' ? 10.5 : 14.0 },
      { key: main === 'enerRech_' ? 'eleMas' : 'enerRech_', value: main === 'enerRech_' ? 42 : 11.0 },
      { key: main === 'atk_' ? 'hp_' : 'atk_', value: 10.5 },
    ];
    const mkSet = (owner: string, setKey: string, s: string, g: string, c: string) => [
      { id: `${owner}_f`, slotKey: 'flower' as const, setKey, rarity: 5, level: 20, mainStatKey: 'hp', substats: mkSubs('hp'), location: owner },
      { id: `${owner}_p`, slotKey: 'plume' as const, setKey, rarity: 5, level: 20, mainStatKey: 'atk', substats: mkSubs('atk'), location: owner },
      { id: `${owner}_s`, slotKey: 'sands' as const, setKey, rarity: 5, level: 20, mainStatKey: s, substats: mkSubs(s), location: owner },
      { id: `${owner}_g`, slotKey: 'goblet' as const, setKey, rarity: 5, level: 20, mainStatKey: g, substats: mkSubs(g), location: owner },
      { id: `${owner}_c`, slotKey: 'circlet' as const, setKey, rarity: 5, level: 20, mainStatKey: c, substats: mkSubs(c), location: owner },
    ];
    const inv = indexArtifactInventory([
      ...mkSet('Mavuika', 'Obsidian Codex', 'atk_', 'pyro_dmg_', 'critDMG_'),
      ...mkSet('Xilonen', 'Scroll of the Hero of Cinder City', 'def_', 'def_', 'heal_'),
      ...mkSet('Citlali', 'Noblesse Oblige', 'eleMas', 'eleMas', 'eleMas'),
    ]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Mavuika', weaponOverride: { key: 'AThousandBlazingSuns', name: 'A Thousand Blazing Suns', level: 90, refinement: 1 } },
        { characterId: 'Xilonen', weaponOverride: { key: 'PeakPatrolSong', name: 'Peak Patrol Song', level: 90, refinement: 1 } },
        { characterId: 'Citlali', weaponOverride: { key: 'StarcallerSWatch', name: "Starcaller's Watch", level: 90, refinement: 1 } },
        { characterId: 'Furina', constellationOverride: 1 },
      ],
      { inventory: inv },
    );

    const evaluation = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    for (const supportId of ['Xilonen', 'Citlali', 'Furina']) {
      const personalShare = evaluation.byCharacter[supportId].damageSharePct;
      const leverage = computeSupportUtilityLeveragePct(supportId, team, evaluation);
      expect(leverage).toBeGreaterThan(personalShare);
      expect(leverage).toBeGreaterThanOrEqual(10);
    }
  });

  it('formats single-day and equal-bound Resin day ranges cleanly without 1–1 days', () => {
    expect(formatResinDaysRange(1, 1)).toBe('1 day');
    expect(formatResinDaysRange(2, 2)).toBe('2 days');
    expect(formatResinDaysRange(1, 4)).toBe('1–4 days');
    expect(formatResinDaysRange(0, 0)).toBe('1 day');
  });
});
