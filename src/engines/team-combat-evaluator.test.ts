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

  it('snapshots cast-time stat-sheet buffs on Pyronado/Guoba while keeping non-snapshottable effects dynamic', async () => {
    const inv = indexArtifactInventory([
      makeValid5StarPiece('xl_f', 'flower', 'Emblem of Severed Fate', 'hp', 'Xiangling'),
      makeValid5StarPiece('xl_p', 'plume', 'Emblem of Severed Fate', 'atk', 'Xiangling'),
      makeValid5StarPiece('xl_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'Xiangling'),
      makeValid5StarPiece('xl_g', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', 'Xiangling'),
      makeValid5StarPiece('xl_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'Xiangling'),
      makeValid5StarPiece('bn_f', 'flower', 'Noblesse Oblige', 'hp', 'Bennett'),
      makeValid5StarPiece('bn_p', 'plume', 'Noblesse Oblige', 'atk', 'Bennett'),
      makeValid5StarPiece('bn_s', 'sands', 'Noblesse Oblige', 'enerRech_', 'Bennett'),
      makeValid5StarPiece('bn_g', 'goblet', 'Noblesse Oblige', 'hp_', 'Bennett'),
      makeValid5StarPiece('bn_c', 'circlet', 'Noblesse Oblige', 'heal_', 'Bennett'),
    ]);

    const team = resolveTeamBuilds(
      [
        {
          characterId: 'Xiangling',
          constellationOverride: 6,
          weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 },
        },
        {
          characterId: 'Bennett',
          constellationOverride: 1,
          weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 },
        },
        {
          characterId: 'Xingqiu',
          constellationOverride: 6,
          weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 },
        },
        {
          characterId: 'KaedeharaKazuha',
          constellationOverride: 0,
          weaponOverride: { key: 'IronSting', name: 'Iron Sting', level: 90, refinement: 1 },
        },
      ],
      { inventory: inv },
    );

    // 24s rotation forces Bennett Q (12s duration -> 0.50 uptime) & Noblesse (0.50 uptime)
    // to decay dynamically, whereas snapshotting Pyronado/Guoba lock full 1.00 magnitude.
    const longScenario = {
      ...DEFAULT_COMBAT_SCENARIO,
      rotationDurationOverrideSec: 24,
    };
    const compiled = await compileTeamCombatModel(team, longScenario);
    const ev = compiled.evaluate({});

    const bennettQ = ev.buffUptimes.find((b) => b.effectId === 'char_bennett_q_atk');
    expect(bennettQ).toBeDefined();
    expect(bennettQ!.uptimeRatio).toBeCloseTo(0.5, 2);

    // Verify Xiangling's snapshotting hits deal strictly MORE damage than if hit.snapshots were false
    const dynamicHits = compiled.actionHitsByChar.Xiangling.map((h) => ({ ...h, snapshots: false }));
    const savedHits = compiled.actionHitsByChar.Xiangling;
    compiled.actionHitsByChar.Xiangling = dynamicHits;
    const dynamicEval = compiled.evaluate({});
    compiled.actionHitsByChar.Xiangling = savedHits;

    expect(ev.byCharacter.Xiangling.totalDamage).toBeGreaterThan(
      dynamicEval.byCharacter.Xiangling.totalDamage,
    );

    // Verify non-snapshottable Furina Fanfare / Xiangling C6 do NOT gain extra damage from hit.snapshots
    const furinaTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling', constellationOverride: 6 },
        { characterId: 'Furina', constellationOverride: 1 },
        { characterId: 'Xingqiu', constellationOverride: 6 },
        { characterId: 'SangonomiyaKokomi', constellationOverride: 0 },
      ],
      { inventory: inv },
    );
    const furinaCompiled = await compileTeamCombatModel(furinaTeam, longScenario);
    const furinaSnap = furinaCompiled.evaluate({});
    const furinaOrig = furinaCompiled.actionHitsByChar.Xiangling;
    furinaCompiled.actionHitsByChar.Xiangling = furinaOrig.map((h) => ({ ...h, snapshots: false }));
    const furinaDyn = furinaCompiled.evaluate({});
    furinaCompiled.actionHitsByChar.Xiangling = furinaOrig;
    // Only Furina Fanfare (non-snapshottable), Xiangling C6 (non-snapshottable), and Hydro resonance (static) are present
    expect(furinaSnap.byCharacter.Xiangling.totalDamage).toBe(
      furinaDyn.byCharacter.Xiangling.totalDamage,
    );
  });

  it('scopes Raiden C2 Steelbreaker 60% DEF ignore strictly to Burst hits and never Skill hits', async () => {
    const inv = indexArtifactInventory([
      makeValid5StarPiece('rd_f', 'flower', 'Emblem of Severed Fate', 'hp', 'RaidenShogun'),
      makeValid5StarPiece('rd_p', 'plume', 'Emblem of Severed Fate', 'atk', 'RaidenShogun'),
      makeValid5StarPiece('rd_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'RaidenShogun'),
      makeValid5StarPiece('rd_g', 'goblet', 'Emblem of Severed Fate', 'electro_dmg_', 'RaidenShogun'),
      makeValid5StarPiece('rd_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'RaidenShogun'),
    ]);
    const mkTeam = (cons: number) =>
      resolveTeamBuilds(
        [
          {
            characterId: 'RaidenShogun',
            constellationOverride: cons,
            weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 },
          },
          { characterId: 'Xingqiu' },
          { characterId: 'Bennett' },
          { characterId: 'Xiangling' },
        ],
        { inventory: inv },
      );

    // 1. Burst hits: C2 strictly exceeds C1 (60% DEF ignore on Musou Shinsetsu / Musou Isshin)
    const c1Burst = await evaluateTeamCombat(mkTeam(1), DEFAULT_COMBAT_SCENARIO);
    const c2Burst = await evaluateTeamCombat(mkTeam(2), DEFAULT_COMBAT_SCENARIO);
    expect(c2Burst.byCharacter.RaidenShogun.totalDamage).toBeGreaterThan(
      c1Burst.byCharacter.RaidenShogun.totalDamage * 1.3,
    );

    // 2. Skill hits (Eye of Stormy Judgment): C2 MUST equal C1 identically (zero DEF ignore leakage)
    const skillOnlyHit = [
      {
        id: 'raiden_eye_of_stormy_judgment',
        label: 'Eye of Stormy Judgment Co-ordinated Attack',
        talentSlot: 'skill' as const,
        paramKey: 'param2',
        multiplier: 0.75,
        attackType: 'skill' as const,
        element: 'Electro' as const,
        scalingStat: 'atk' as const,
        hitsPerRotation: 10,
        canReact: false,
        reactionShare: 0,
        snapshots: false,
        relativeTimeStartRatio: 0,
        relativeTimeEndRatio: 1,
        confidence: 'verified_data' as const,
      },
    ];
    const c1Compiled = await compileTeamCombatModel(mkTeam(1), DEFAULT_COMBAT_SCENARIO);
    const c2Compiled = await compileTeamCombatModel(mkTeam(2), DEFAULT_COMBAT_SCENARIO);
    c1Compiled.actionHitsByChar.RaidenShogun = skillOnlyHit;
    c2Compiled.actionHitsByChar.RaidenShogun = skillOnlyHit;
    const c1Skill = c1Compiled.evaluate({});
    const c2Skill = c2Compiled.evaluate({});
    expect(c2Skill.byCharacter.RaidenShogun.directDamage).toBe(
      c1Skill.byCharacter.RaidenShogun.directDamage,
    );
  });
});
