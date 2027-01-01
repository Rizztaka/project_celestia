import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { ENERGY_KIT_PROFILES, evaluateTeamEnergy } from './team-energy-evaluator';

function makeErArtifacts(charId: string, erTotalPct: number) {
  const sandsEr = erTotalPct > 130 ? 51.8 : 0;
  // Distribute remaining ER using exact legal 5* +20 substat roll tiers (exact 8 rolls per piece)
  const targetSubEr = Math.max(0, erTotalPct - 100 - sandsEr);
  const perPieceErRolls = Math.min(5, Math.max(1, Math.round(targetSubEr / (4 * 5.5))));
  const erVal = Number((perPieceErRolls * 5.5).toFixed(1));
  const fillerRolls = 8 - perPieceErRolls;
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

function makeCritCirclet(charId: string) {
  return [
    { id: `${charId}_cr_c`, slotKey: 'circlet', setKey: 'Noblesse Oblige', rarity: 5, level: 20, mainStatKey: 'critRate_', substats: [], location: charId },
  ];
}

function makeShimenawa4pc(charId: string) {
  return [
    { id: `${charId}_shim_f`, slotKey: 'flower', setKey: "Shimenawa's Reminiscence", rarity: 5, level: 20, mainStatKey: 'hp', substats: [], location: charId },
    { id: `${charId}_shim_p`, slotKey: 'plume', setKey: "Shimenawa's Reminiscence", rarity: 5, level: 20, mainStatKey: 'atk', substats: [], location: charId },
    { id: `${charId}_shim_s`, slotKey: 'sands', setKey: "Shimenawa's Reminiscence", rarity: 5, level: 20, mainStatKey: 'atk_', substats: [], location: charId },
    { id: `${charId}_shim_g`, slotKey: 'goblet', setKey: "Shimenawa's Reminiscence", rarity: 5, level: 20, mainStatKey: 'pyro_dmg_', substats: [], location: charId },
  ];
}

describe('M13.4 + Phase 11 Energy Math v2 Team Energy Evaluator', () => {
  it('ships 60+ verified kit profiles and leaves unverified v7.3 units on honest fallback', () => {
    expect(Object.keys(ENERGY_KIT_PROFILES).length).toBeGreaterThanOrEqual(60);
    expect(ENERGY_KIT_PROFILES.Anastasya).toBeUndefined();
    expect(ENERGY_KIT_PROFILES.Danica).toBeUndefined();
    expect(ENERGY_KIT_PROFILES.TravelerCryo?.particlesPerRotation).toBe(3.0);

    const inv = indexArtifactInventory([]);
    const v73Team = resolveTeamBuilds(
      [
        { characterId: 'Anastasya' },
        { characterId: 'Danica', constellationOverride: 1 },
        { characterId: 'TravelerCryo' },
        { characterId: 'Venti', ascensionOverride: 4 },
      ],
      { inventory: inv },
    );
    const ev = evaluateTeamEnergy(v73Team, DEFAULT_COMBAT_SCENARIO, 5);
    expect(ev.confidence).toBe('community_reference');
    // Danica C1 (+20) + Venti A4 Electro infusion (+15) = 35
    expect(ev.byCharacter.Danica.flatEnergyRefund).toBe(35);
    expect(ev.byCharacter.Anastasya.flatEnergyRefund).toBe(0);
    expect(ev.byCharacter.Venti.flatEnergyRefund).toBe(15);
  });

  it('detects Xiangling 80-cost Burst ER deficit vs Raiden battery + sufficient ER', () => {
    const lowErInv = indexArtifactInventory([...makeErArtifacts('Xiangling', 100)]);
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

    const highErInv = indexArtifactInventory([...makeErArtifacts('Xiangling', 205)]);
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

  it('weights Favonius procs by holder CRIT Rate (low-CR vs high-CR)', () => {
    const lowCrTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        {
          characterId: 'Bennett',
          weaponOverride: { key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 5 },
        },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: indexArtifactInventory([]) },
    );
    const highCrTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        {
          characterId: 'Bennett',
          weaponOverride: { key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 5 },
        },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: indexArtifactInventory(makeCritCirclet('Bennett')) },
    );

    const lowCrEval = evaluateTeamEnergy(lowCrTeam, DEFAULT_COMBAT_SCENARIO, 5);
    const highCrEval = evaluateTeamEnergy(highCrTeam, DEFAULT_COMBAT_SCENARIO, 5);

    expect(lowCrEval.totalFavoniusProcsPerRotation).toBeGreaterThan(0);
    expect(lowCrEval.totalFavoniusProcsPerRotation).toBeLessThan(0.5);
    expect(highCrEval.totalFavoniusProcsPerRotation).toBeGreaterThan(1.0);
    expect(highCrEval.byCharacter.Xiangling.requiredErPct).toBeLessThan(
      lowCrEval.byCharacter.Xiangling.requiredErPct,
    );
    expect(highCrEval.byCharacter.Bennett.notes.some((n) => n.includes('CR'))).toBe(true);
  });

  it('scales Sacrificial reset particles strictly by refinement R1 vs R5', () => {
    const inv = indexArtifactInventory([]);
    const r1Team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        {
          characterId: 'Xingqiu',
          weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 1 },
        },
        { characterId: 'Bennett' },
        { characterId: 'Sucrose' },
      ],
      { inventory: inv },
    );
    const r5Team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        {
          characterId: 'Xingqiu',
          weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 },
        },
        { characterId: 'Bennett' },
        { characterId: 'Sucrose' },
      ],
      { inventory: inv },
    );

    const r1Eval = evaluateTeamEnergy(r1Team, DEFAULT_COMBAT_SCENARIO, 5);
    const r5Eval = evaluateTeamEnergy(r5Team, DEFAULT_COMBAT_SCENARIO, 5);

    expect(r5Eval.byCharacter.Xingqiu.particleEnergyAt100Er).toBeGreaterThan(
      r1Eval.byCharacter.Xingqiu.particleEnergyAt100Er,
    );
    expect(r5Eval.byCharacter.Xingqiu.requiredErPct).toBeLessThan(
      r1Eval.byCharacter.Xingqiu.requiredErPct,
    );
    expect(r5Eval.byCharacter.Xingqiu.notes.some((n) => n.includes('R5') && n.includes('16s CD'))).toBe(true);
  });

  it('applies Yelan/Xiao/Shenhe/Sucrose/Kazuha C1 extra E particles and Venti A4 PECH refund', () => {
    const inv = indexArtifactInventory([]);
    const c0 = evaluateTeamEnergy(
      resolveTeamBuilds(
        [
          { characterId: 'Yelan', constellationOverride: 0 },
          { characterId: 'Xiao', constellationOverride: 0 },
          { characterId: 'Shenhe', constellationOverride: 0 },
          { characterId: 'Venti', ascensionOverride: 4 },
        ],
        { inventory: inv },
      ),
      DEFAULT_COMBAT_SCENARIO,
      5,
    );
    const c1 = evaluateTeamEnergy(
      resolveTeamBuilds(
        [
          { characterId: 'Yelan', constellationOverride: 1 },
          { characterId: 'Xiao', constellationOverride: 1 },
          { characterId: 'Shenhe', constellationOverride: 1 },
          { characterId: 'Venti', ascensionOverride: 4 },
        ],
        { inventory: inv },
      ),
      DEFAULT_COMBAT_SCENARIO,
      5,
    );

    expect(c1.byCharacter.Yelan.particleEnergyAt100Er).toBeGreaterThan(c0.byCharacter.Yelan.particleEnergyAt100Er);
    expect(c1.byCharacter.Xiao.particleEnergyAt100Er).toBeGreaterThan(c0.byCharacter.Xiao.particleEnergyAt100Er);
    expect(c1.byCharacter.Shenhe.particleEnergyAt100Er).toBeGreaterThan(c0.byCharacter.Shenhe.particleEnergyAt100Er);

    // Venti A4 restores +15 to self AND +15 to Hydro (first PECH priority: Yelan), NOT Anemo (Xiao) or Cryo (Shenhe)
    expect(c0.byCharacter.Venti.flatEnergyRefund).toBe(15);
    expect(c0.byCharacter.Yelan.flatEnergyRefund).toBe(15);
    expect(c0.byCharacter.Xiao.flatEnergyRefund).toBe(0);
    expect(c0.byCharacter.Shenhe.flatEnergyRefund).toBe(0);

    // Kazuha C1 resets E CD (+3 particles) & Sucrose C1 (+4 particles)
    const anemoC0 = evaluateTeamEnergy(
      resolveTeamBuilds(
        [
          { characterId: 'KaedeharaKazuha', constellationOverride: 0 },
          { characterId: 'Sucrose', constellationOverride: 0 },
          { characterId: 'Bennett' },
          { characterId: 'Xiangling' },
        ],
        { inventory: inv },
      ),
      DEFAULT_COMBAT_SCENARIO,
      5,
    );
    const anemoC1 = evaluateTeamEnergy(
      resolveTeamBuilds(
        [
          { characterId: 'KaedeharaKazuha', constellationOverride: 1 },
          { characterId: 'Sucrose', constellationOverride: 1 },
          { characterId: 'Bennett' },
          { characterId: 'Xiangling' },
        ],
        { inventory: inv },
      ),
      DEFAULT_COMBAT_SCENARIO,
      5,
    );
    expect(anemoC1.byCharacter.KaedeharaKazuha.particleEnergyAt100Er).toBeGreaterThan(
      anemoC0.byCharacter.KaedeharaKazuha.particleEnergyAt100Er,
    );
    expect(anemoC1.byCharacter.Sucrose.particleEnergyAt100Er).toBeGreaterThan(
      anemoC0.byCharacter.Sucrose.particleEnergyAt100Er,
    );
  });

  it('treats Mavuika and Skirk as strict 0-Energy special bursts immune to Shimenawa drain', () => {
    const inv = indexArtifactInventory([
      ...makeShimenawa4pc('Mavuika'),
      ...makeShimenawa4pc('Skirk'),
    ]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Mavuika' },
        { characterId: 'Skirk' },
        { characterId: 'Furina' },
        { characterId: 'Escoffier' },
      ],
      { inventory: inv },
    );
    expect(team.members.find((m) => m.characterId === 'Mavuika')?.burstEnergyCost).toBe(0);
    expect(team.members.find((m) => m.characterId === 'Skirk')?.burstEnergyCost).toBe(0);

    const ev = evaluateTeamEnergy(team, DEFAULT_COMBAT_SCENARIO, 5);
    for (const id of ['Mavuika', 'Skirk']) {
      expect(ev.byCharacter[id].burstCost).toBe(0);
      expect(ev.byCharacter[id].isSufficient).toBe(true);
      expect(ev.byCharacter[id].requiredErPct).toBe(100);
      expect(ev.byCharacter[id].burstUptimeFactor).toBe(1);
      expect(ev.byCharacter[id].notes.some((n) => n.includes('Shimenawa'))).toBe(true);
    }
  });

  it('is strictly deterministic across repeated invocations', () => {
    const inv = indexArtifactInventory(makeCritCirclet('Bennett'));
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Yelan', constellationOverride: 1 },
        {
          characterId: 'Bennett',
          weaponOverride: { key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 3 },
        },
        { characterId: 'Venti', ascensionOverride: 4 },
      ],
      { inventory: inv },
    );
    const first = evaluateTeamEnergy(team, DEFAULT_COMBAT_SCENARIO, 5);
    const second = evaluateTeamEnergy(team, DEFAULT_COMBAT_SCENARIO, 5);
    expect(first).toEqual(second);
  });
});
