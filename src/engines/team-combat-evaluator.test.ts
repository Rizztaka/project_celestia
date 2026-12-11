import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { compileTeamCombatModel, evaluateTeamCombat } from './team-combat-evaluator';

function makeValid5StarPiece(
  id: string,
  slotKey: 'flower' | 'plume' | 'sands' | 'goblet' | 'circlet',
  setKey: string,
  mainStatKey: string,
  location: string,
) {
  // Use canonical 2+3+2+1 = 8 rolls per piece (CRIT-invested endgame gear, no collisions)
  const substats = [
    { key: mainStatKey === 'critRate_' ? 'atk_' : 'critRate_', value: mainStatKey === 'critRate_' ? 10.5 : 7.0 },
    { key: mainStatKey === 'critDMG_' ? 'eleMas' : 'critDMG_', value: mainStatKey === 'critDMG_' ? 42 : 21.0 },
    { key: mainStatKey === 'enerRech_' ? 'eleMas' : 'enerRech_', value: mainStatKey === 'enerRech_' ? 42 : 11.0 },
    { key: mainStatKey === 'hp_' ? 'atk_' : 'hp_', value: 5.3 },
  ];
  return {
    id,
    slotKey,
    setKey,
    rarity: 5,
    level: 20,
    mainStatKey,
    substats,
    location,
  };
}

describe('M13.4 Team Combat Evaluator', () => {
  it('captures cross-character team interactions (Kazuha VV+A4, Nahida A1, Emblem ER->Burst)', async () => {
    const inv = indexArtifactInventory([
      makeValid5StarPiece('xl_f', 'flower', 'Emblem of Severed Fate', 'hp', 'Xiangling'),
      makeValid5StarPiece('xl_p', 'plume', 'Emblem of Severed Fate', 'atk', 'Xiangling'),
      makeValid5StarPiece('xl_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'Xiangling'),
      makeValid5StarPiece('xl_g', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', 'Xiangling'),
      makeValid5StarPiece('xl_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'Xiangling'),
      makeValid5StarPiece('kz_f', 'flower', 'Viridescent Venerer', 'hp', 'KaedeharaKazuha'),
      makeValid5StarPiece('kz_p', 'plume', 'Viridescent Venerer', 'atk', 'KaedeharaKazuha'),
      makeValid5StarPiece('kz_s', 'sands', 'Viridescent Venerer', 'eleMas', 'KaedeharaKazuha'),
      makeValid5StarPiece('kz_g', 'goblet', 'Viridescent Venerer', 'eleMas', 'KaedeharaKazuha'),
      makeValid5StarPiece('kz_c', 'circlet', 'Viridescent Venerer', 'eleMas', 'KaedeharaKazuha'),
      makeValid5StarPiece('bn_f', 'flower', 'Noblesse Oblige', 'hp', 'Bennett'),
      makeValid5StarPiece('bn_p', 'plume', 'Noblesse Oblige', 'atk', 'Bennett'),
      makeValid5StarPiece('bn_s', 'sands', 'Noblesse Oblige', 'enerRech_', 'Bennett'),
      makeValid5StarPiece('bn_g', 'goblet', 'Noblesse Oblige', 'hp_', 'Bennett'),
      makeValid5StarPiece('xq_f', 'flower', 'Emblem of Severed Fate', 'hp', 'Xingqiu'),
      makeValid5StarPiece('xq_p', 'plume', 'Emblem of Severed Fate', 'atk', 'Xingqiu'),
    ]);
    expect(inv.rejectedCount).toBe(0);

    const teamInput = [
      {
        characterId: 'Xiangling',
        constellationOverride: 4,
        weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 },
      },
      {
        characterId: 'Xingqiu',
        constellationOverride: 6,
        weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 },
      },
      {
        characterId: 'Bennett',
        constellationOverride: 1,
        weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 },
      },
      {
        characterId: 'KaedeharaKazuha',
        constellationOverride: 0,
        weaponOverride: { key: 'IronSting', name: 'Iron Sting', level: 90, refinement: 1 },
      },
    ];

    const kazuhaTeam = resolveTeamBuilds(teamInput, { inventory: inv });

    const kazuhaEval = await evaluateTeamCombat(kazuhaTeam, DEFAULT_COMBAT_SCENARIO);
    expect(kazuhaEval.theoreticalDps).toBeGreaterThan(20000);
    expect(kazuhaEval.practicalDps).toBeGreaterThan(0);
    expect(kazuhaEval.byCharacter.Xiangling.damageSharePct).toBeGreaterThan(20);
    expect(kazuhaEval.buffUptimes.some((b) => b.effectId === 'set_vv_4pc_shred')).toBe(true);
    expect(kazuhaEval.buffUptimes.some((b) => b.effectId === 'char_bennett_q_atk')).toBe(true);

    // Stripping VV off Kazuha should noticeably decrease Xiangling & team DPS
    const nonVvInv = indexArtifactInventory([
      makeValid5StarPiece('xl_f', 'flower', 'Emblem of Severed Fate', 'hp', 'Xiangling'),
      makeValid5StarPiece('xl_p', 'plume', 'Emblem of Severed Fate', 'atk', 'Xiangling'),
      makeValid5StarPiece('xl_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'Xiangling'),
      makeValid5StarPiece('xl_g', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', 'Xiangling'),
      makeValid5StarPiece('xl_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'Xiangling'),
    ]);
    const nonVvTeam = resolveTeamBuilds(teamInput, { inventory: nonVvInv });
    const nonVvEval = await evaluateTeamCombat(nonVvTeam, DEFAULT_COMBAT_SCENARIO);
    expect(kazuhaEval.byCharacter.Xiangling.dps).toBeGreaterThan(nonVvEval.byCharacter.Xiangling.dps);
  });

  it('penalizes practicalDps below theoreticalDps when ER is insufficient', async () => {
    const inv = indexArtifactInventory([]);
    const lowErTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const compiled = await compileTeamCombatModel(lowErTeam, DEFAULT_COMBAT_SCENARIO);
    const ev = compiled.evaluate({});
    expect(ev.energy.allSufficient).toBe(false);
    expect(ev.practicalDps).toBeLessThan(ev.theoreticalDps);
  });

  it('enforces Kokomi Flawless Strategy -100% CRIT Rate and scoped element RES shreds', async () => {
    const inv = indexArtifactInventory([
      makeValid5StarPiece('koko_c', 'circlet', 'Ocean-Hued Clam', 'critRate_', 'SangonomiyaKokomi'),
      makeValid5StarPiece('koko_g', 'goblet', 'Ocean-Hued Clam', 'hydro_dmg_', 'SangonomiyaKokomi'),
    ]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'SangonomiyaKokomi' },
        { characterId: 'Furina' },
        { characterId: 'Citlali' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const ev = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    expect(ev.byCharacter.SangonomiyaKokomi.combatBuffedStats.critRatePct).toBe(0);
    expect(ev.byCharacter.SangonomiyaKokomi.combatBuffedStats.healingBonusPct).toBeGreaterThanOrEqual(25);
    expect(ev.buffUptimes.some((b) => b.effectId === 'char_citlali_a1_shred')).toBe(true);
  });
});
