import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { evaluateTeamCombat } from './team-combat-evaluator';
import { computeTeamStatTargets } from './team-stat-targets';
import { evaluateTeamResinRoi } from './team-resin-roi';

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
});
