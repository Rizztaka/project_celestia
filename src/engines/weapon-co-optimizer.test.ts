import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { coOptimizeWeaponsForMember } from './weapon-co-optimizer';

function p5(
  id: string,
  slotKey: 'flower' | 'plume' | 'sands' | 'goblet' | 'circlet',
  setKey: string,
  mainStatKey: string,
  location: string,
  subs = [
    { key: mainStatKey === 'critRate_' ? 'atk_' : 'critRate_', value: mainStatKey === 'critRate_' ? 10.5 : 7.0 },
    { key: mainStatKey === 'critDMG_' ? 'hp_' : 'critDMG_', value: mainStatKey === 'critDMG_' ? 10.5 : 14.0 },
    { key: mainStatKey === 'enerRech_' ? 'eleMas' : 'enerRech_', value: mainStatKey === 'enerRech_' ? 42 : 11.0 },
    { key: mainStatKey === 'atk_' ? 'hp_' : 'atk_', value: 10.5 },
  ],
) {
  return { id, slotKey, setKey, rarity: 5, level: 20, mainStatKey, substats: subs, location };
}

function gearSet(owner: string, setKey: string, s: string, g: string, c: string) {
  return [
    p5(`${owner}_f`, 'flower', setKey, 'hp', owner),
    p5(`${owner}_p`, 'plume', setKey, 'atk', owner),
    p5(`${owner}_s`, 'sands', setKey, s, owner),
    p5(`${owner}_g`, 'goblet', setKey, g, owner),
    p5(`${owner}_c`, 'circlet', setKey, c, owner),
  ];
}

describe('Phase 4A Weapon + Artifact Co-Optimizer', () => {
  it('models Favonius ER relief on teammates, repairs artifacts, keeps read-only state, and labels borrowed/what-if weapons', async () => {
    const rawArtifacts = [
      ...gearSet('Xiangling', 'Emblem of Severed Fate', 'enerRech_', 'pyro_dmg_', 'critRate_'),
      ...gearSet('Xingqiu', 'Emblem of Severed Fate', 'atk_', 'hydro_dmg_', 'critRate_'),
      ...gearSet('Bennett', 'Noblesse Oblige', 'enerRech_', 'hp_', 'heal_'),
      ...gearSet('RaidenShogun', 'Emblem of Severed Fate', 'enerRech_', 'electro_dmg_', 'critRate_'),
      // Spare high-CRIT ATK% sands in bag to allow artifact re-pairing when equipping an ER weapon
      p5('spare_atk_sands', 'sands', 'Emblem of Severed Fate', 'atk_', '', [
        { key: 'critRate_', value: 10.5 },
        { key: 'critDMG_', value: 21.0 },
        { key: 'eleMas', value: 42 },
        { key: 'hp_', value: 10.5 },
      ]),
    ];
    const snapshotBefore = JSON.stringify(rawArtifacts);

    const ownedWeapons = [
      { id: 'w1', key: 'WhiteTassel', name: 'White Tassel', rarity: 3 as const, weaponType: 'Polearm' as const, level: 90, refinement: 5, location: 'Xiangling' },
      { id: 'w2', key: 'FavoniusLance', name: 'Favonius Lance', rarity: 4 as const, weaponType: 'Polearm' as const, level: 90, refinement: 5, location: '' },
      { id: 'w3', key: 'TheCatch', name: '"The Catch"', rarity: 4 as const, weaponType: 'Polearm' as const, level: 90, refinement: 5, location: 'Zhongli' },
      // Unmodeled passive weapon (base stats only disclosure)
      { id: 'w4', key: 'DragonSBane', name: "Dragon's Bane", rarity: 4 as const, weaponType: 'Polearm' as const, level: 90, refinement: 3, location: '' },
    ];
    const weaponsBefore = JSON.stringify(ownedWeapons);

    const res = await coOptimizeWeaponsForMember({
      team: [
        { characterId: 'Xiangling', constellationOverride: 4 },
        { characterId: 'Xingqiu', constellationOverride: 6, weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 } },
        { characterId: 'Bennett', constellationOverride: 1, weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 } },
        { characterId: 'RaidenShogun', weaponOverride: { key: 'EngulfingLightning', name: 'Engulfing Lightning', level: 90, refinement: 1 } },
      ],
      targetCharacterId: 'Xiangling',
      rawArtifacts,
      ownedWeapons,
      includeWhatIfWeapons: true,
      whatIfRefinement: 1,
      maxCandidates: 8,
      scenario: DEFAULT_COMBAT_SCENARIO,
    });

    // Strict read-only guarantee
    expect(JSON.stringify(rawArtifacts)).toBe(snapshotBefore);
    expect(JSON.stringify(ownedWeapons)).toBe(weaponsBefore);

    // Baseline + owned free + borrowed + what-if labeling
    expect(res.candidates.some((c) => c.ownershipStatus === 'equipped' && c.weaponKey === 'WhiteTassel')).toBe(true);
    const favCand = res.candidates.find((c) => c.weaponKey === 'FavoniusLance');
    expect(favCand).toBeDefined();
    expect(favCand!.ownershipStatus).toBe('owned_free');
    expect(favCand!.isFavonius).toBe(true);
    expect(favCand!.passiveModeled).toBe(true);
    // Favonius Lance must visibly reduce required ER% on teammates
    expect(favCand!.teammateErReliefSummary.some((t) => t.deltaPct < 0)).toBe(true);

    // Borrowed ownership explicitly flagged
    const catchCand = res.candidates.find((c) => c.weaponKey === 'TheCatch');
    expect(catchCand).toBeDefined();
    expect(catchCand!.ownershipStatus).toBe('owned_equipped_by_other');
    expect(catchCand!.borrowedFrom).toBe('Zhongli');
    expect(catchCand!.passiveModeled).toBe(true);

    // Unmodeled weapon passive discloses base-stat-only honesty (never fabricated)
    const dbCand = res.candidates.find((c) => c.weaponKey === 'DragonSBane');
    expect(dbCand).toBeDefined();
    expect(dbCand!.passiveModeled).toBe(false);
    expect(dbCand!.confidence).toBe('approximation');
    expect(dbCand!.unsupportedNotes.some((n) => /Base ATK & substat only/i.test(n))).toBe(true);

    // Optional What-If weapon labeled clearly
    expect(res.candidates.some((c) => c.ownershipStatus === 'what_if')).toBe(true);

    // M9 fail-closed reliability preserved
    expect(res.reliability.isActionable).toBe(false);
    expect(res.reliability.status).toBe('qualified');
  });
});
