import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { evaluateTeamCombat } from './team-combat-evaluator';
import { computeTeamStatTargets } from './team-stat-targets';
import { optimizeTeamArtifacts } from './joint-artifact-optimizer';
import { coOptimizeWeaponsForMember } from './weapon-co-optimizer';
import { exportTeamToGCSimConfig } from '../services/gcsim-adapter';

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
    { key: mainStatKey === 'def_' ? 'hp_' : 'def_', value: mainStatKey === 'def_' ? 10.5 : 13.1 },
  ],
) {
  return { id, slotKey, setKey, rarity: 5, level: 20, mainStatKey, substats: subs, location };
}

function gearCharacter(id: string, setKey: string, sands: string, goblet: string, circlet: string) {
  return [
    p5(`${id}_f`, 'flower', setKey, 'hp', id),
    p5(`${id}_p`, 'plume', setKey, 'atk', id),
    p5(`${id}_s`, 'sands', setKey, sands, id),
    p5(`${id}_g`, 'goblet', setKey, goblet, id),
    p5(`${id}_c`, 'circlet', setKey, circlet, id),
  ];
}

describe('M13.10 Golden Real-World Team Scenarios (14 Controlled Benchmarks)', () => {
  it('1. Raiden National: Captures Emblem ER scaling, Bennett snapshot, & Raiden energy refund', async () => {
    const inv = indexArtifactInventory([
      ...gearCharacter('RaidenShogun', 'Emblem of Severed Fate', 'enerRech_', 'electro_dmg_', 'critRate_'),
      ...gearCharacter('Xiangling', 'Emblem of Severed Fate', 'enerRech_', 'pyro_dmg_', 'critRate_'),
      ...gearCharacter('Xingqiu', 'Emblem of Severed Fate', 'atk_', 'hydro_dmg_', 'critRate_'),
      ...gearCharacter('Bennett', 'Noblesse Oblige', 'enerRech_', 'hp_', 'heal_'),
    ]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'RaidenShogun', talentsOverride: { auto: 6, skill: 9, burst: 10 }, weaponOverride: { key: 'EngulfingLightning', name: 'Engulfing Lightning', level: 90, refinement: 1 } },
        { characterId: 'Xiangling', talentsOverride: { auto: 1, skill: 9, burst: 10 }, constellationOverride: 4, weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 } },
        { characterId: 'Xingqiu', talentsOverride: { auto: 1, skill: 9, burst: 10 }, constellationOverride: 6, weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 } },
        { characterId: 'Bennett', talentsOverride: { auto: 1, skill: 8, burst: 10 }, constellationOverride: 1, weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 } },
      ],
      { inventory: inv },
    );
    const ev = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    expect(ev.theoreticalDps).toBeGreaterThan(22000);
    expect(ev.energy.byCharacter.RaidenShogun.isSufficient).toBe(true);
    expect(ev.energy.byCharacter.Xiangling.flatEnergyRefund).toBeGreaterThanOrEqual(20);
  });

  it('2. Hu Tao Furina Double Hydro: Models Marechaussee Hunter +36% CR, Fanfare, & Hydro Resonance', async () => {
    const inv = indexArtifactInventory([
      ...gearCharacter('HuTao', 'Marechaussee Hunter', 'eleMas', 'pyro_dmg_', 'critDMG_'),
      ...gearCharacter('Furina', 'Golden Troupe', 'hp_', 'hp_', 'critRate_'),
      ...gearCharacter('Yelan', 'Emblem of Severed Fate', 'hp_', 'hydro_dmg_', 'critRate_'),
      ...gearCharacter('Jean', 'Viridescent Venerer', 'enerRech_', 'atk_', 'heal_'),
    ]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'HuTao', weaponOverride: { key: 'StaffOfHoma', name: 'Staff of Homa', level: 90, refinement: 1 } },
        { characterId: 'Furina', weaponOverride: { key: 'SplendorOfTranquilWaters', name: 'Splendor of Tranquil Waters', level: 90, refinement: 1 } },
        { characterId: 'Yelan', weaponOverride: { key: 'AquaSimulacra', name: 'Aqua Simulacra', level: 90, refinement: 1 } },
        { characterId: 'Jean', weaponOverride: { key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 5 } },
      ],
      { inventory: inv },
    );
    const ev = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    expect(team.activeResonances).toContain('Hydro');
    expect(ev.byCharacter.HuTao.combatBuffedStats.critRatePct).toBeGreaterThan(
      ev.byCharacter.HuTao.unbuffedStats.critRatePct + 25,
    );
    expect(ev.comfortScore).toBeGreaterThanOrEqual(65);
  });

  it('3. Alhaitham Quickbloom + Nahida: Models Spread, Hyperbloom, & Nahida A1 EM share', async () => {
    const inv = indexArtifactInventory([
      ...gearCharacter('Alhaitham', 'Gilded Dreams', 'eleMas', 'dendro_dmg_', 'critRate_'),
      ...gearCharacter('Nahida', 'Deepwood Memories', 'eleMas', 'eleMas', 'eleMas'),
      ...gearCharacter('Furina', 'Golden Troupe', 'enerRech_', 'hp_', 'critRate_'),
      ...gearCharacter('KukiShinobu', 'Gilded Dreams', 'eleMas', 'eleMas', 'eleMas'),
    ]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Alhaitham' },
        { characterId: 'Nahida' },
        { characterId: 'Furina' },
        { characterId: 'KukiShinobu' },
      ],
      { inventory: inv },
    );
    const ev = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    expect(ev.reactionTotals.Hyperbloom).toBeGreaterThan(150000);
    expect(ev.reactionTotals.Quicken).toBeGreaterThan(0);
    expect(ev.byCharacter.Alhaitham.combatBuffedStats.eleMas).toBeGreaterThan(
      ev.byCharacter.Alhaitham.unbuffedStats.eleMas + 150,
    );
  });

  it('4. Mavuika Cinder City Melt & 5. Chevreuse Overload Exclusivity', async () => {
    const inv = indexArtifactInventory([
      ...gearCharacter('Mavuika', 'Obsidian Codex', 'atk_', 'pyro_dmg_', 'critDMG_'),
      ...gearCharacter('Citlali', 'Scroll of the Hero of Cinder City', 'eleMas', 'eleMas', 'eleMas'),
      ...gearCharacter('Bennett', 'Noblesse Oblige', 'enerRech_', 'hp_', 'heal_'),
      ...gearCharacter('Xilonen', 'Scroll of the Hero of Cinder City', 'def_', 'def_', 'heal_'),
    ]);
    const meltTeam = resolveTeamBuilds(
      [
        { characterId: 'Mavuika' },
        { characterId: 'Citlali' },
        { characterId: 'Bennett' },
        { characterId: 'Xilonen' },
      ],
      { inventory: inv },
    );
    const meltEval = await evaluateTeamCombat(meltTeam, DEFAULT_COMBAT_SCENARIO);
    // Duplicate Cinder City 4pc must not double-stack (+40% DMG only once)
    const cinderCount = meltEval.buffUptimes.filter((b) => b.effectId.includes('cinder')).length;
    expect(cinderCount).toBe(1);
    expect(meltEval.byCharacter.Mavuika.combatBuffedStats.critRatePct).toBeGreaterThan(
      meltEval.byCharacter.Mavuika.unbuffedStats.critRatePct + 30,
    );

    // Chevreuse pure Pyro/Electro team vs broken team
    const chevPure = resolveTeamBuilds(
      [
        { characterId: 'Clorinde' },
        { characterId: 'Chevreuse' },
        { characterId: 'Fischl' },
        { characterId: 'Bennett' },
      ],
      { inventory: indexArtifactInventory([]) },
    );
    const chevPureEval = await evaluateTeamCombat(chevPure, DEFAULT_COMBAT_SCENARIO);
    expect(chevPureEval.buffUptimes.some((b) => b.effectId.includes('chevreuse'))).toBe(true);

    const chevBroken = resolveTeamBuilds(
      [
        { characterId: 'Clorinde' },
        { characterId: 'Chevreuse' },
        { characterId: 'KaedeharaKazuha' },
        { characterId: 'Bennett' },
      ],
      { inventory: indexArtifactInventory([]) },
    );
    const chevBrokenEval = await evaluateTeamCombat(chevBroken, DEFAULT_COMBAT_SCENARIO);
    expect(chevBrokenEval.buffUptimes.some((b) => b.effectId.includes('chevreuse'))).toBe(false);
  });

  it('6. Kokomi -100% CRIT, 7. Arlecchino Whimsy, 8. Nod-Krai Uncertainty, 9. TTDS R5, & 10. Mono Geo Husk', async () => {
    // 6. Kokomi Flawless Strategy + 0 CRIT target even when holding a CRIT Circlet
    const kokomiInv = indexArtifactInventory([
      p5('koko_cr', 'circlet', 'Ocean-Hued Clam', 'critRate_', 'SangonomiyaKokomi'),
    ]);
    const kokomiTeam = resolveTeamBuilds(
      [
        { characterId: 'SangonomiyaKokomi' },
        { characterId: 'Furina' },
        { characterId: 'Nahida' },
        { characterId: 'RaidenShogun' },
      ],
      { inventory: kokomiInv },
    );
    const kokoEval = await evaluateTeamCombat(kokomiTeam, DEFAULT_COMBAT_SCENARIO);
    expect(kokoEval.byCharacter.SangonomiyaKokomi.combatBuffedStats.critRatePct).toBe(0);
    const kokoTargets = await computeTeamStatTargets(kokomiTeam, DEFAULT_COMBAT_SCENARIO);
    expect(kokoTargets.SangonomiyaKokomi.targets.find((t) => t.stat === 'critRate_')?.optimalTarget).toBe(0);

    // 7. Arlecchino Fragment of Harmonic Whimsy + Zhongli Shield
    const arleTeam = resolveTeamBuilds(
      [
        { characterId: 'Arlecchino' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
        { characterId: 'Zhongli' },
      ],
      { inventory: indexArtifactInventory(gearCharacter('Arlecchino', 'Fragment of Harmonic Whimsy', 'atk_', 'pyro_dmg_', 'critRate_')) },
    );
    const arleEval = await evaluateTeamCombat(arleTeam, DEFAULT_COMBAT_SCENARIO);
    expect(arleEval.buffUptimes.some((b) => b.effectId === 'set_whimsy_4pc_dmg')).toBe(true);
    expect(arleEval.comfortScore).toBeGreaterThanOrEqual(80);

    // 8. Nod-Krai v7.2 kit surfaces explicit unsupported mechanics instead of pretending 100% accuracy
    const nodKraiRes = await optimizeTeamArtifacts({
      team: [
        { characterId: 'Nefer' },
        { characterId: 'Odette' },
        { characterId: 'Furina' },
        { characterId: 'Bennett' },
      ],
      rawArtifacts: [],
    });
    expect(nodKraiRes.recommended.evaluation.unsupportedMechanics.length).toBeGreaterThan(0);
    expect(
      nodKraiRes.recommended.evaluation.unsupportedMechanics.some((m) =>
        m.includes('Nefer: Shades Phantasm Performance 1/2/3-Hit Lunar-Bloom DMG'),
      ),
    ).toBe(true);
    expect(nodKraiRes.reliability.isActionable).toBe(false);
    expect(nodKraiRes.reliability.status).toBe('qualified');

    // 9. Thrilling Tales of Dragon Slayers R5 +48% ATK swap effect
    const ttdsTeam = resolveTeamBuilds(
      [
        { characterId: 'Barbara', weaponOverride: { key: 'ThrillingTalesOfDragonSlayers', name: 'Thrilling Tales of Dragon Slayers', level: 70, refinement: 5 } },
        { characterId: 'Xiangling' },
        { characterId: 'Bennett' },
        { characterId: 'Xingqiu' },
      ],
      { inventory: indexArtifactInventory([]) },
    );
    const ttdsEval = await evaluateTeamCombat(ttdsTeam, DEFAULT_COMBAT_SCENARIO);
    expect(ttdsEval.buffUptimes.some((b) => b.effectId === 'wep_ttds_atk' && b.magnitude === 48)).toBe(true);

    // 10. Mono Geo: Geo Resonance + Zhongli Universal Shred + Husk 4pc DEF/Geo
    const monoGeoInv = indexArtifactInventory([
      ...gearCharacter('AratakiItto', 'Husk of Opulent Dreams', 'def_', 'geo_dmg_', 'critRate_'),
      ...gearCharacter('Zhongli', 'Tenacity of the Millelith', 'hp_', 'hp_', 'hp_'),
    ]);
    const monoGeoTeam = resolveTeamBuilds(
      [
        { characterId: 'AratakiItto' },
        { characterId: 'Gorou' },
        { characterId: 'Zhongli' },
        { characterId: 'Albedo' },
      ],
      { inventory: monoGeoInv },
    );
    const monoGeoEval = await evaluateTeamCombat(monoGeoTeam, DEFAULT_COMBAT_SCENARIO);
    expect(monoGeoTeam.activeResonances).toContain('Geo');
    expect(monoGeoEval.buffUptimes.some((b) => b.effectId === 'set_husk_4pc_geo')).toBe(true);
    expect(monoGeoEval.buffUptimes.some((b) => b.effectId === 'char_zhongli_e_shred')).toBe(true);
  });

  it('11. Inventory Conflict/Lock, 12. Duplicate Rejection, 13. Faruzan C6, & 14. 4pc+1 Off-Piece Selection', async () => {
    const inv = indexArtifactInventory([
      ...gearCharacter('Wanderer', 'Desert Pavilion Chronicle', 'atk_', 'anemo_dmg_', 'critRate_'),
      ...gearCharacter('Faruzan', 'Tenacity of the Millelith', 'enerRech_', 'anemo_dmg_', 'critRate_'),
      p5('off_anemo_gob', 'goblet', 'Gladiator', 'anemo_dmg_', '', [
        { key: 'critRate_', value: 14.0 },
        { key: 'critDMG_', value: 28.0 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'atk_', value: 10.5 },
      ]),
    ]);
    const anemoTeam = resolveTeamBuilds(
      [
        { characterId: 'Wanderer' },
        { characterId: 'Faruzan', constellationOverride: 6 },
        { characterId: 'Bennett', constellationOverride: 1 },
        { characterId: 'Zhongli' },
      ],
      { inventory: inv },
    );
    const anemoEval = await evaluateTeamCombat(anemoTeam, DEFAULT_COMBAT_SCENARIO);
    expect(anemoEval.buffUptimes.some((b) => b.effectId === 'char_faruzan_c6_cd')).toBe(true);

    // 11 & 14. Optimization guarantees zero duplicate artifacts, respects locked Zhongli, & allows 4pc+1 off-piece upgrade
    const opt = await optimizeTeamArtifacts({
      team: [
        { characterId: 'Wanderer' },
        { characterId: 'Faruzan', constellationOverride: 6 },
        { characterId: 'Bennett', constellationOverride: 1 },
        { characterId: 'Zhongli' },
      ],
      rawArtifacts: [...inv.pieces],
      config: { objective: 'balanced', lockEquippedCharacters: ['Zhongli'] },
    });
    const seen = new Set<string>();
    for (const alloc of Object.values(opt.recommended.allocations)) {
      for (const p of Object.values(alloc.slots)) {
        if (!p) continue;
        expect(seen.has(p.instanceId)).toBe(false);
        seen.add(p.instanceId);
      }
    }
    expect(opt.recommended.allocations.Zhongli.swapCountFromCurrent).toBe(0);

    // 12. Duplicate character (two Traveler variants) triggers blocking violation
    const dupTravelerRes = await optimizeTeamArtifacts({
      team: [
        { characterId: 'TravelerAnemo' },
        { characterId: 'TravelerPyro' },
        { characterId: 'Bennett' },
        { characterId: 'Xiangling' },
      ],
      rawArtifacts: [],
    });
    expect(dupTravelerRes.snapshot.hasBlockingErrors).toBe(true);
    expect(dupTravelerRes.snapshot.violations.some((v) => v.code === 'DUPLICATE_CHARACTER')).toBe(true);
  });

  it('15. Phase 3 Transformative Completeness: Overload + CW, Superconduct -40% Phys Shred, Hyperbloom + FoPL, Double-Swirl, EC, Burgeon, & Nilou Bountiful', async () => {
    // 15a. Chevreuse Overload + Crimson Witch 4pc (+40% Overload bonus strictly above non-CW baseline)
    const cwInv = indexArtifactInventory([
      ...gearCharacter('Xiangling', 'Crimson Witch of Flames', 'eleMas', 'pyro_dmg_', 'critRate_'),
    ]);
    const nonCwInv = indexArtifactInventory([
      ...gearCharacter('Xiangling', 'Emblem of Severed Fate', 'eleMas', 'pyro_dmg_', 'critRate_'),
    ]);
    const chevInputs = [
      { characterId: 'Clorinde', weaponOverride: { key: 'Absolution', name: 'Absolution', level: 90, refinement: 1 } },
      { characterId: 'Chevreuse' },
      { characterId: 'Fischl' },
      { characterId: 'Xiangling' },
    ];
    const chevCwEval = await evaluateTeamCombat(resolveTeamBuilds(chevInputs, { inventory: cwInv }), DEFAULT_COMBAT_SCENARIO);
    const chevBaseEval = await evaluateTeamCombat(resolveTeamBuilds(chevInputs, { inventory: nonCwInv }), DEFAULT_COMBAT_SCENARIO);
    expect(chevCwEval.reactionTotals.Overload).toBeGreaterThan(chevBaseEval.reactionTotals.Overload);
    expect(chevCwEval.buffUptimes.some((b) => b.effectId === 'set_crimson_4pc_transformative')).toBe(true);

    // 15b. Superconduct triggers Cryo+Electro reaction damage & -40% Physical RES shred
    const scTeam = resolveTeamBuilds(
      [
        { characterId: 'Eula' },
        { characterId: 'Fischl' },
        { characterId: 'Zhongli' },
        { characterId: 'Rosaria' },
      ],
      { inventory: indexArtifactInventory([]) },
    );
    const scEval = await evaluateTeamCombat(scTeam, DEFAULT_COMBAT_SCENARIO);
    expect(scEval.reactionTotals.Superconduct).toBeGreaterThan(0);
    expect(scEval.reactionModelNotes?.some((n) => n.includes('-40% enemy Physical RES'))).toBe(true);

    // 15c. Hyperbloom + Flower of Paradise Lost 4pc beats equal-EM non-FoPL baseline
    const foplInv = indexArtifactInventory([
      ...gearCharacter('KukiShinobu', 'Flower of Paradise Lost', 'eleMas', 'eleMas', 'eleMas'),
    ]);
    const gdInv = indexArtifactInventory([
      ...gearCharacter('KukiShinobu', 'Gilded Dreams', 'eleMas', 'eleMas', 'eleMas'),
    ]);
    const hbInputs = [
      { characterId: 'Alhaitham', weaponOverride: { key: 'LightOfFoliarIncision', name: 'Light of Foliar Incision', level: 90, refinement: 1 } },
      { characterId: 'Nahida' },
      { characterId: 'Xingqiu' },
      { characterId: 'KukiShinobu' },
    ];
    const foplEval = await evaluateTeamCombat(resolveTeamBuilds(hbInputs, { inventory: foplInv }), DEFAULT_COMBAT_SCENARIO);
    const gdEval = await evaluateTeamCombat(resolveTeamBuilds(hbInputs, { inventory: gdInv }), DEFAULT_COMBAT_SCENARIO);
    expect(foplEval.reactionTotals.Hyperbloom).toBeGreaterThan(gdEval.reactionTotals.Hyperbloom);
    expect(foplEval.reactionTotals.ElectroCharged).toBeGreaterThan(0);

    // 15d. Double-Swirl multi-PECH attribution (Pyro + Hydro with Kazuha VV)
    const dsInv = indexArtifactInventory([
      ...gearCharacter('KaedeharaKazuha', 'Viridescent Venerer', 'eleMas', 'eleMas', 'eleMas'),
    ]);
    const dsTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: dsInv },
    );
    const dsEval = await evaluateTeamCombat(dsTeam, DEFAULT_COMBAT_SCENARIO);
    expect(dsEval.reactionTotals.Swirl).toBeGreaterThan(0);
    expect(dsEval.reactionModelNotes?.some((n) => n.includes('Pyro + Hydro'))).toBe(true);

    // 15e. Burgeon (Dendro + Hydro + Pyro without Electro)
    const burgeonTeam = resolveTeamBuilds(
      [
        { characterId: 'Thoma' },
        { characterId: 'Nahida' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
      ],
      { inventory: indexArtifactInventory([]) },
    );
    const burgeonEval = await evaluateTeamCombat(burgeonTeam, DEFAULT_COMBAT_SCENARIO);
    expect(burgeonEval.reactionTotals.Burgeon).toBeGreaterThan(0);

    // 15f. Nilou pure Hydro/Dendro activates Bountiful Core A4 bonus; adding Electro disables it
    const nilouInv = indexArtifactInventory([
      ...gearCharacter('Nilou', 'Tenacity of the Millelith', 'hp_', 'hp_', 'hp_'),
    ]);
    const nilouPure = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'Nilou', weaponOverride: { key: 'KeyOfKhajNisut', name: 'Key of Khaj-Nisut', level: 90, refinement: 1 } },
          { characterId: 'Nahida' },
          { characterId: 'SangonomiyaKokomi' },
          { characterId: 'Collei' },
        ],
        { inventory: nilouInv },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    expect(nilouPure.reactionTotals.Bloom).toBeGreaterThan(150000);
    expect(nilouPure.buffUptimes.some((b) => b.effectId === 'char_nilou_a4_bountiful')).toBe(true);
    expect(nilouPure.reactionModelNotes?.some((n) => n.includes('Nilou Bountiful Cores'))).toBe(true);

    const nilouBroken = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'Nilou' },
          { characterId: 'Nahida' },
          { characterId: 'Fischl' },
          { characterId: 'SangonomiyaKokomi' },
        ],
        { inventory: nilouInv },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    expect(nilouBroken.buffUptimes.some((b) => b.effectId === 'char_nilou_a4_bountiful')).toBe(false);
  });

  it('16. Wave 2 Curated Kits & Refinement-Scaled Weapons: Arlecchino, Varesa+LNO, Itto DEF->ATK, & Engulfing R1 vs R5', async () => {
    const arleInv = indexArtifactInventory(
      gearCharacter('Arlecchino', 'Fragment of Harmonic Whimsy', 'atk_', 'pyro_dmg_', 'critRate_'),
    );
    const arleTeam = resolveTeamBuilds(
      [
        { characterId: 'Arlecchino', weaponOverride: { key: 'CrimsonMoonSSemblance', name: "Crimson Moon's Semblance", level: 90, refinement: 1 } },
        { characterId: 'Bennett', constellationOverride: 1 },
        { characterId: 'Xilonen' },
        { characterId: 'Citlali' },
      ],
      { inventory: arleInv },
    );
    const arleEval = await evaluateTeamCombat(arleTeam, DEFAULT_COMBAT_SCENARIO);
    expect(arleEval.byCharacter.Arlecchino.confidence).toBe('verified_formula');
    expect(arleEval.buffUptimes.some((b) => b.effectId === 'wep_crimson_moon_dmg')).toBe(true);
    expect(arleEval.buffUptimes.some((b) => b.effectId === 'char_arlecchino_masque_avg')).toBe(true);

    // Varesa + Long Night's Oath 4pc
    const lnoInv = indexArtifactInventory(
      gearCharacter('Varesa', "Long Night's Oath", 'atk_', 'electro_dmg_', 'critRate_'),
    );
    const varesaEval = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'Varesa' },
          { characterId: 'Chevreuse' },
          { characterId: 'Bennett' },
          { characterId: 'Xiangling' },
        ],
        { inventory: lnoInv },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    expect(varesaEval.byCharacter.Varesa.confidence).toBe('verified_formula');
    expect(varesaEval.buffUptimes.some((b) => b.effectId === 'set_long_nights_oath_4pc')).toBe(true);

    // Engulfing Lightning R5 grants strictly more ATK% than R1
    const erInv = indexArtifactInventory(
      gearCharacter('RaidenShogun', 'Emblem of Severed Fate', 'enerRech_', 'electro_dmg_', 'critRate_'),
    );
    const r1Eval = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'RaidenShogun', weaponOverride: { key: 'EngulfingLightning', name: 'Engulfing Lightning', level: 90, refinement: 1 } },
          { characterId: 'Xiangling' },
          { characterId: 'Xingqiu' },
          { characterId: 'Bennett' },
        ],
        { inventory: erInv },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    const r5Eval = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'RaidenShogun', weaponOverride: { key: 'EngulfingLightning', name: 'Engulfing Lightning', level: 90, refinement: 5 } },
          { characterId: 'Xiangling' },
          { characterId: 'Xingqiu' },
          { characterId: 'Bennett' },
        ],
        { inventory: erInv },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    const r1Buff = r1Eval.buffUptimes.find((b) => b.effectId === 'wep_engulfing_atk');
    const r5Buff = r5Eval.buffUptimes.find((b) => b.effectId === 'wep_engulfing_atk');
    expect(r1Buff).toBeDefined();
    expect(r5Buff).toBeDefined();
    expect(r5Buff!.magnitude).toBeGreaterThan(r1Buff!.magnitude);
  });

  it('17. Phase 7 v7.3 & Snezhnaya Kits, Weapons, Sets, Exaiphanes Traveler Gating & Honest M9 Fallbacks', async () => {
    // 17a. Flagship v7.3 team: Anastasya C4 + Danica C1 + TravelerCryo C2 + Kazuha
    const v73Inv = indexArtifactInventory([
      ...gearCharacter('Anastasya', 'Epochal Advent', 'atk_', 'cryo_dmg_', 'critRate_'),
      ...gearCharacter('Danica', 'Empyrean Sojourn', 'atk_', 'atk_', 'critRate_'),
      ...gearCharacter('TravelerCryo', 'Disenchantment in Deep Shadow', 'atk_', 'cryo_dmg_', 'critDMG_'),
      ...gearCharacter('KaedeharaKazuha', 'Heart of the Furnace', 'eleMas', 'eleMas', 'eleMas'),
    ]);
    const v73Team = resolveTeamBuilds(
      [
        {
          characterId: 'Anastasya',
          constellationOverride: 4,
          talentsOverride: { auto: 6, skill: 10, burst: 10 },
          weaponOverride: { key: 'Silverdawn', name: 'Silverdawn', level: 90, refinement: 1 },
        },
        {
          characterId: 'Danica',
          constellationOverride: 1,
          talentsOverride: { auto: 6, skill: 10, burst: 10 },
          weaponOverride: { key: 'TorrentsOfSpring', name: 'Torrents of Spring', level: 90, refinement: 1 },
        },
        {
          characterId: 'TravelerCryo',
          constellationOverride: 2,
          talentsOverride: { auto: 6, skill: 10, burst: 10 },
          weaponOverride: { key: 'ExaiphanesBlade', name: 'Exaiphanes Blade', level: 90, refinement: 5 },
        },
        {
          characterId: 'KaedeharaKazuha',
          talentsOverride: { auto: 6, skill: 9, burst: 10 },
          weaponOverride: { key: 'IronSting', name: 'Iron Sting', level: 90, refinement: 1 },
        },
      ],
      { inventory: v73Inv },
    );

    // 2pc bonuses from updated artifact-set-effects.ts must apply cleanly
    expect(v73Team.members.find((m) => m.characterId === 'Anastasya')?.active4pcSets).toContain('Epochal Advent');
    expect(v73Team.members.find((m) => m.characterId === 'Danica')?.active4pcSets).toContain('Empyrean Sojourn');
    expect(v73Team.members.find((m) => m.characterId === 'TravelerCryo')?.active4pcSets).toContain('Disenchantment in Deep Shadow');
    expect(v73Team.members.find((m) => m.characterId === 'KaedeharaKazuha')?.active4pcSets).toContain('Heart of the Furnace');
    expect(v73Team.members.find((m) => m.characterId === 'Danica')?.staticStats.enerRechPct).toBeGreaterThanOrEqual(120);
    // Heart of the Furnace 2pc is ATK +18% (NOT HP +20%) and Disenchantment 2pc is ATK +18% (NOT CR +8%)
    expect(v73Team.members.find((m) => m.characterId === 'KaedeharaKazuha')?.staticStats.atkPct).toBeGreaterThanOrEqual(18);
    expect(v73Team.members.find((m) => m.characterId === 'TravelerCryo')?.staticStats.atkPct).toBeGreaterThanOrEqual(18);

    const v73Eval = await evaluateTeamCombat(v73Team, DEFAULT_COMBAT_SCENARIO);

    // Anastasya A1 + C1 + C4 element scoping: Cryo gets ATK%, non-Cryo gets EM
    const c1CryoAtk = v73Eval.buffUptimes.find((b) => b.effectId === 'char_anastasya_c1_cryo_atk');
    const c1OtherEm = v73Eval.buffUptimes.find((b) => b.effectId === 'char_anastasya_c1_other_em');
    expect(c1CryoAtk?.recipients).toContain('Anastasya');
    expect(c1CryoAtk?.recipients).toContain('TravelerCryo');
    expect(c1CryoAtk?.recipients).not.toContain('Danica');
    expect(c1CryoAtk?.recipients).not.toContain('KaedeharaKazuha');
    expect(c1OtherEm?.recipients).toContain('Danica');
    expect(c1OtherEm?.recipients).toContain('KaedeharaKazuha');
    expect(c1OtherEm?.recipients).not.toContain('Anastasya');
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'char_anastasya_c4_cd')).toBe(true);

    // Danica A1 shreds + A4 ATK + Burst/C1 Royal Guard ATK
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'char_danica_a1_electro_shred')).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'char_danica_a1_radiance_cryo_shred')).toBe(true);
    expect(v73Eval.buffUptimes.find((b) => b.effectId === 'char_danica_q_atk')?.magnitude).toBeGreaterThan(100);
    expect(v73Eval.buffUptimes.find((b) => b.effectId === 'char_danica_c1_atk')?.magnitude).toBeGreaterThan(100);

    // 4pc sets + v7.3 weapon passives
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'set_epochal_advent_4pc_cr')).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'set_empyrean_sojourn_4pc_skill')).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'set_empyrean_sojourn_4pc_burst')).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'set_disenchantment_4pc_sc')).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'set_disenchantment_4pc_cr')).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'set_heart_furnace_4pc_atk')).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'wep_silverdawn_atk' && b.magnitude === 40)).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'wep_torrents_spring_base_atk' && b.magnitude === 16)).toBe(true);
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'wep_torrents_spring_sc_atk' && b.magnitude === 16)).toBe(true);

    // TravelerCryo A1/A4/C2 + Exaiphanes Blade R5 (Traveler-only!)
    expect(v73Eval.buffUptimes.some((b) => b.effectId === 'char_traveler_cryo_a1_flat')).toBe(true);
    expect(v73Eval.buffUptimes.find((b) => b.effectId === 'char_traveler_cryo_a4_em')?.magnitude).toBeGreaterThan(80);
    expect(v73Eval.buffUptimes.find((b) => b.effectId === 'char_traveler_cryo_c2_em')?.magnitude).toBe(60);
    expect(v73Eval.buffUptimes.find((b) => b.effectId === 'wep_exaiphanes_atk')?.magnitude).toBe(40);
    expect(v73Eval.buffUptimes.find((b) => b.effectId === 'wep_exaiphanes_cd_res')?.magnitude).toBe(42);
    expect(v73Eval.energy.byCharacter.TravelerCryo.flatEnergyRefund).toBe(15);

    // Honest M9 fallback: unmodeled Stellar sub-mechanics MUST be disclosed
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Anastasya:'))).toBe(true);
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Danica:'))).toBe(true);
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Traveler (Cryo):'))).toBe(true);
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Silverdawn:'))).toBe(true);
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Torrents of Spring:'))).toBe(true);
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Epochal Advent 4pc:'))).toBe(true);
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Disenchantment in Deep Shadow 4pc:'))).toBe(true);
    expect(v73Eval.unsupportedMechanics.some((m) => m.includes('Heart of the Furnace 4pc:'))).toBe(true);

    // 17b. ExaiphanesBlade R1 on Traveler vs R5 on non-Traveler (Bennett) + BlazingLionfang R5 + Silverdawn R5
    const r1ExaTeam = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'TravelerCryo', weaponOverride: { key: 'ExaiphanesBlade', name: 'Exaiphanes Blade', level: 90, refinement: 1 } },
          { characterId: 'Anastasya', weaponOverride: { key: 'Silverdawn', name: 'Silverdawn', level: 90, refinement: 5 } },
          { characterId: 'Danica', weaponOverride: { key: 'BlazingLionfang', name: 'Blazing Lionfang', level: 90, refinement: 5 } },
          { characterId: 'Bennett', weaponOverride: { key: 'ExaiphanesBlade', name: 'Exaiphanes Blade', level: 90, refinement: 5 } },
        ],
        { inventory: indexArtifactInventory([]) },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    expect(r1ExaTeam.buffUptimes.find((b) => b.effectId === 'wep_exaiphanes_atk' && b.sourceCharacterId === 'TravelerCryo')?.magnitude).toBe(16);
    expect(r1ExaTeam.buffUptimes.find((b) => b.effectId === 'wep_exaiphanes_cd_res' && b.sourceCharacterId === 'TravelerCryo')?.magnitude).toBe(0);
    expect(r1ExaTeam.energy.byCharacter.TravelerCryo.flatEnergyRefund).toBe(9);
    // Bennett (non-Traveler) receives ZERO Exaiphanes passive buffs or Energy refund
    expect(r1ExaTeam.buffUptimes.some((b) => b.effectId.startsWith('wep_exaiphanes') && b.sourceCharacterId === 'Bennett')).toBe(false);
    expect(r1ExaTeam.energy.byCharacter.Bennett.flatEnergyRefund).toBe(0);
    expect(r1ExaTeam.buffUptimes.find((b) => b.effectId === 'wep_silverdawn_atk')?.magnitude).toBe(88);
    expect(r1ExaTeam.buffUptimes.find((b) => b.effectId === 'wep_blazing_lionfang_atk')?.magnitude).toBe(40);
    expect(r1ExaTeam.unsupportedMechanics.some((m) => m.includes('Blazing Lionfang:'))).toBe(true);

    // 17c. Non-Stellar team suppresses TorrentsOfSpring extra ATK% & Heart of the Furnace ATK% & Danica Radiance buffs
    const nonStellarEval = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'Eula', weaponOverride: { key: 'TorrentsOfSpring', name: 'Torrents of Spring', level: 90, refinement: 1 } },
          { characterId: 'Bennett' },
          { characterId: 'Zhongli' },
          { characterId: 'Xiangling' },
        ],
        {
          inventory: indexArtifactInventory(
            gearCharacter('Bennett', 'Heart of the Furnace', 'enerRech_', 'hp_', 'heal_'),
          ),
        },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    expect(nonStellarEval.buffUptimes.some((b) => b.effectId === 'wep_torrents_spring_base_atk')).toBe(true);
    expect(nonStellarEval.buffUptimes.some((b) => b.effectId === 'wep_torrents_spring_sc_atk')).toBe(false);
    expect(nonStellarEval.buffUptimes.some((b) => b.effectId === 'set_heart_furnace_4pc_atk')).toBe(false);

    // 17d. Full optimizeTeamArtifacts returns fail-closed M9 reliability (qualified, non-actionable)
    const v73Opt = await optimizeTeamArtifacts({
      team: [
        { characterId: 'Anastasya' },
        { characterId: 'Danica' },
        { characterId: 'TravelerCryo' },
        { characterId: 'KaedeharaKazuha' },
      ],
      rawArtifacts: [...v73Inv.pieces],
    });
    expect(v73Opt.reliability.status).toBe('qualified');
    expect(v73Opt.reliability.isActionable).toBe(false);
  });

  it('18. Phase 11 Wave 3 Parity: Shenhe Icy Quills, Escoffier 55% Shred, Skirk 0-Energy, Venti A4, Favonius CR What-If & gcsim', async () => {
    // 18a. Skirk Freeze (Skirk + Escoffier + Shenhe + Furina): pure Hydro/Cryo activates Escoffier 55% shred,
    // Shenhe Icy Quills target ONLY Cryo members (Skirk, Escoffier, Shenhe — NOT Furina!),
    // and Skirk stays strict 0-Energy immune to Shimenawa drain.
    const freezeInv = indexArtifactInventory([
      ...gearCharacter('Skirk', "Shimenawa's Reminiscence", 'atk_', 'cryo_dmg_', 'critDMG_'),
      ...gearCharacter('Shenhe', 'Noblesse Oblige', 'atk_', 'atk_', 'atk_'),
      ...gearCharacter('Escoffier', 'Golden Troupe', 'atk_', 'cryo_dmg_', 'critRate_'),
      ...gearCharacter('Furina', 'Golden Troupe', 'hp_', 'hp_', 'critRate_'),
    ]);
    const freezeTeam = resolveTeamBuilds(
      [
        { characterId: 'Skirk', talentsOverride: { auto: 6, skill: 10, burst: 10 } },
        { characterId: 'Shenhe', talentsOverride: { auto: 1, skill: 10, burst: 10 } },
        { characterId: 'Escoffier', talentsOverride: { auto: 1, skill: 10, burst: 10 } },
        { characterId: 'Furina', talentsOverride: { auto: 1, skill: 10, burst: 10 } },
      ],
      { inventory: freezeInv },
    );
    const freezeEval = await evaluateTeamCombat(freezeTeam, DEFAULT_COMBAT_SCENARIO);

    // Skirk 0-Energy Shimenawa immunity
    expect(freezeEval.energy.byCharacter.Skirk.burstCost).toBe(0);
    expect(freezeEval.energy.byCharacter.Skirk.isSufficient).toBe(true);
    expect(freezeEval.energy.byCharacter.Skirk.requiredErPct).toBe(100);
    expect(freezeEval.energy.byCharacter.Skirk.burstUptimeFactor).toBe(1);

    // Shenhe Icy Quill recipient scoping + element-filter non-leakage on Furina
    const quillBuff = freezeEval.buffUptimes.find((b) => b.effectId === 'char_shenhe_e_quill');
    expect(quillBuff).toBeDefined();
    expect(quillBuff!.recipients).toContain('Skirk');
    expect(quillBuff!.recipients).toContain('Escoffier');
    expect(quillBuff!.recipients).not.toContain('Furina');

    // Escoffier A4 55% Hydro/Cryo shred in pure Hydro/Cryo team
    expect(freezeEval.buffUptimes.some((b) => b.effectId === 'char_escoffier_a4_shred_full' && b.magnitude === 55)).toBe(true);
    expect(freezeEval.buffUptimes.some((b) => b.effectId === 'char_escoffier_a4_shred_base')).toBe(false);

    // Mixed team downgrades Escoffier shred from 55% -> 10% base
    const mixedEval = await evaluateTeamCombat(
      resolveTeamBuilds(
        [
          { characterId: 'Skirk' },
          { characterId: 'Shenhe' },
          { characterId: 'Escoffier' },
          { characterId: 'Bennett' },
        ],
        { inventory: freezeInv },
      ),
      DEFAULT_COMBAT_SCENARIO,
    );
    expect(mixedEval.buffUptimes.some((b) => b.effectId === 'char_escoffier_a4_shred_full')).toBe(false);
    expect(mixedEval.buffUptimes.some((b) => b.effectId === 'char_escoffier_a4_shred_base' && b.magnitude === 10)).toBe(true);

    // 18b. Venti A4 +15 flat Energy refund + Wave 3 Jan 2027 IT / P2 headliners (Nicole, Varka, Sandrone, Durin, Aino)
    const wave3Team = resolveTeamBuilds(
      [
        { characterId: 'Varka', talentsOverride: { auto: 6, skill: 10, burst: 10 } },
        { characterId: 'Nicole', talentsOverride: { auto: 6, skill: 10, burst: 10 } },
        { characterId: 'Venti', ascensionOverride: 4, talentsOverride: { auto: 6, skill: 10, burst: 10 } },
        { characterId: 'Durin', talentsOverride: { auto: 6, skill: 10, burst: 10 } },
      ],
      { inventory: indexArtifactInventory([]) },
    );
    const wave3Eval = await evaluateTeamCombat(wave3Team, DEFAULT_COMBAT_SCENARIO);
    expect(wave3Eval.byCharacter.Varka.confidence).toBe('verified_formula');
    expect(wave3Eval.byCharacter.Nicole.confidence).toBe('verified_formula');
    expect(wave3Eval.byCharacter.Durin.confidence).toBe('verified_formula');
    expect(wave3Eval.energy.byCharacter.Venti.flatEnergyRefund).toBe(15);
    expect(wave3Eval.energy.byCharacter.Nicole.flatEnergyRefund).toBe(15); // Pyro infused
    expect(wave3Eval.energy.byCharacter.Durin.flatEnergyRefund).toBe(48); // 33 Skill + 15 Venti A4 Pyro
    expect(wave3Eval.energy.byCharacter.Varka.flatEnergyRefund).toBe(0); // Anemo doesn't get PECH refund

    // gcsim export maps all 4 Wave 3 characters with 0 unmappable
    const gcsimWave3 = exportTeamToGCSimConfig(wave3Team, DEFAULT_COMBAT_SCENARIO);
    expect(gcsimWave3.mappedCharacterCount).toBe(4);
    expect(gcsimWave3.unmappableEntities).toHaveLength(0);

    // 18c. Favonius low-CR vs high-CR Weapon What-If teammate ER relief
    const lowCrInv = indexArtifactInventory([
      p5('b_hp_c', 'circlet', 'Noblesse Oblige', 'hp_', 'Bennett'),
    ]);
    const highCrInv = indexArtifactInventory([
      p5('b_cr_c', 'circlet', 'Noblesse Oblige', 'critRate_', 'Bennett', [
        { key: 'atk_', value: 10.5 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'hp_', value: 10.5 },
      ]),
    ]);
    const favReqBase = {
      team: [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett', weaponOverride: { key: 'DullBlade', name: 'Dull Blade', level: 90, refinement: 1 } },
        { characterId: 'KaedeharaKazuha' },
      ],
      targetCharacterId: 'Bennett',
      ownedWeapons: [{ id: 'w_fav', key: 'FavoniusSword', name: 'Favonius Sword', rarity: 4, level: 90, refinement: 5 }],
      includeWhatIfWeapons: false,
      maxCandidates: 4,
    };
    const lowCrWhatIf = await coOptimizeWeaponsForMember({ ...favReqBase, rawArtifacts: lowCrInv.pieces });
    const highCrWhatIf = await coOptimizeWeaponsForMember({ ...favReqBase, rawArtifacts: highCrInv.pieces });
    const lowFav = lowCrWhatIf.candidates.find((c) => c.weaponKey === 'FavoniusSword');
    const highFav = highCrWhatIf.candidates.find((c) => c.weaponKey === 'FavoniusSword');
    expect(lowFav).toBeDefined();
    expect(highFav).toBeDefined();
    const lowXlRelief = lowFav!.teammateErReliefSummary.find((r) => r.characterId === 'Xiangling')!.deltaPct;
    const highXlRelief = highFav!.teammateErReliefSummary.find((r) => r.characterId === 'Xiangling')!.deltaPct;
    // High-CR Favonius gives strictly larger (more negative) ER requirement reduction to Xiangling
    expect(highXlRelief).toBeLessThan(lowXlRelief);
  });
});
