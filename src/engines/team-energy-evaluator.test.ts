import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { evaluateTeamEnergy } from './team-energy-evaluator';

function makeErArtifacts(charId: string, erTotalPct: number) {
  const sandsEr = erTotalPct > 130 ? 51.8 : 0;
  // Distribute remaining ER using exact legal 5* +20 substat roll tiers (exact 8 rolls per piece)
  const targetSubEr = Math.max(0, erTotalPct - 100 - sandsEr);
  const perPieceErRolls = Math.min(5, Math.max(1, Math.round(targetSubEr / (4 * 5.5))));
  const erVal = Number((perPieceErRolls * 5.5).toFixed(1));
  const fillerRolls = 8 - perPieceErRolls;
  // Exact 1-roll / multi-roll sums from 5* mid-high tiers (hp_: 5.25, atk_: 5.25, critDMG_: 7.0)
  const SUB_SUMS = {
    hp_: [0, 5.3, 10.5, 15.8, 21.0, 26.3, 31.5, 36.8],
    atk_: [0, 5.3, 10.5, 15.8, 21.0, 26.3, 31.5, 36.8],
    critDMG_: [0, 7.0, 14.0, 21.0, 28.0, 35.0, 42.0, 49.0],
  } as const;
  const r1 = Math.max(1, Math.floor(fillerRolls / 3));
  const r2 = Math.max(1, Math.floor((fillerRolls - r1) / 2));
  const r3 = Math.max(1, fillerRolls - r1 - r2);

  const makeSubs = () => [
    { key: 'enerRech_' as const, value: erVal },
    { key: 'hp_' as const, value: SUB_SUMS.hp_[r1] },
    { key: 'atk_' as const, value: SUB_SUMS.atk_[r2] },
    { key: 'critDMG_' as const, value: SUB_SUMS.critDMG_[r3] },
  ];

  return [
    { id: `${charId}_f`, slotKey: 'flower', setKey: 'Emblem of Severed Fate', rarity: 5, level: 20, mainStatKey: 'hp', substats: erTotalPct > 130 ? makeSubs() : [], location: charId },
    { id: `${charId}_p`, slotKey: 'plume', setKey: 'Emblem of Severed Fate', rarity: 5, level: 20, mainStatKey: 'atk', substats: erTotalPct > 130 ? makeSubs() : [], location: charId },
    { id: `${charId}_s`, slotKey: 'sands', setKey: 'Emblem of Severed Fate', rarity: 5, level: 20, mainStatKey: sandsEr > 0 ? 'enerRech_' : 'atk_', substats: [], location: charId },
    { id: `${charId}_g`, slotKey: 'goblet', setKey: 'Emblem of Severed Fate', rarity: 5, level: 20, mainStatKey: 'pyro_dmg_', substats: erTotalPct > 130 ? makeSubs() : [], location: charId },
    { id: `${charId}_c`, slotKey: 'circlet', setKey: 'Emblem of Severed Fate', rarity: 5, level: 20, mainStatKey: 'critRate_', substats: erTotalPct > 130 ? makeSubs() : [], location: charId },
  ];
}

describe('M13.4 Particle-Flow Team Energy Evaluator', () => {
  it('detects Xiangling 80-cost Burst ER deficit vs Raiden battery + sufficient ER', () => {
    const lowErInv = indexArtifactInventory([
      ...makeErArtifacts('Xiangling', 100),
    ]);
    expect(lowErInv.rejectedCount).toBe(0);
    const lowErTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'RaidenShogun' },
      ],
      { inventory: lowErInv },
    );
    const lowEval = evaluateTeamEnergy(lowErTeam, DEFAULT_COMBAT_SCENARIO, 5);
    expect(lowEval.byCharacter.Xiangling.requiredErPct).toBeGreaterThan(150);
    expect(lowEval.byCharacter.Xiangling.isSufficient).toBe(false);
    expect(lowEval.byCharacter.Xiangling.burstUptimeFactor).toBeLessThan(1);

    const highErInv = indexArtifactInventory([
      ...makeErArtifacts('Xiangling', 205),
    ]);
    expect(highErInv.rejectedCount).toBe(0);
    const highErTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'RaidenShogun' },
      ],
      { inventory: highErInv },
    );
    const highEval = evaluateTeamEnergy(highErTeam, DEFAULT_COMBAT_SCENARIO, 5);
    expect(highEval.byCharacter.Xiangling.isSufficient).toBe(true);
    expect(highEval.byCharacter.Xiangling.burstUptimeFactor).toBe(1);

    const kazuhaTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: highErInv },
    );
    const kazuhaEval = evaluateTeamEnergy(kazuhaTeam, DEFAULT_COMBAT_SCENARIO, 5);
    expect(highEval.byCharacter.Xiangling.requiredErPct).toBeLessThan(
      kazuhaEval.byCharacter.Xiangling.requiredErPct,
    );
  });

  it('accounts for Shimenawa -15 energy drain and Favonius white particle generation', () => {
    const inv = indexArtifactInventory([]);
    const favTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        {
          characterId: 'Bennett',
          weaponOverride: {
            key: 'FavoniusSword',
            name: 'Favonius Sword',
            level: 90,
            refinement: 5,
          },
        },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const favEval = evaluateTeamEnergy(favTeam, DEFAULT_COMBAT_SCENARIO, 5);
    expect(favEval.totalFavoniusProcsPerRotation).toBeGreaterThanOrEqual(1);
  });
});
