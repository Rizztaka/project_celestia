import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { evaluateUnifiedProgressionRoi } from './unified-progression-roi';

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

describe('Phase 4A Unified Progression ROI Advisor', () => {
  it('ranks Kuki Shinobu Lv.80->90 transformative Hyperbloom jump above low-ROI auto-attack talent upgrade', async () => {
    const req = {
      team: [
        { characterId: 'Alhaitham', levelOverride: 90, ascensionOverride: 6, talentsOverride: { auto: 8, skill: 8, burst: 8 }, weaponOverride: { key: 'LightOfFoliarIncision', name: 'Light of Foliar Incision', level: 80, refinement: 1 } },
        { characterId: 'Nahida', levelOverride: 90, ascensionOverride: 6, talentsOverride: { auto: 6, skill: 8, burst: 8 } },
        { characterId: 'Xingqiu', levelOverride: 90, ascensionOverride: 6, talentsOverride: { auto: 6, skill: 8, burst: 8 } },
        { characterId: 'KukiShinobu', levelOverride: 80, ascensionOverride: 5, talentsOverride: { auto: 6, skill: 8, burst: 8 } },
      ],
      rawArtifacts: [
        ...gearSet('Alhaitham', 'Gilded Dreams', 'eleMas', 'dendro_dmg_', 'critRate_'),
        ...gearSet('Nahida', 'Deepwood Memories', 'eleMas', 'eleMas', 'eleMas'),
        ...gearSet('Xingqiu', 'Emblem of Severed Fate', 'atk_', 'hydro_dmg_', 'critRate_'),
        ...gearSet('KukiShinobu', 'Flower of Paradise Lost', 'eleMas', 'eleMas', 'eleMas'),
      ],
      scenario: DEFAULT_COMBAT_SCENARIO,
    };

    const res1 = await evaluateUnifiedProgressionRoi(req);
    const res2 = await evaluateUnifiedProgressionRoi(req);

    // Deterministic output across runs
    expect(res1.actions.map((a) => `${a.id}:${a.teamDpsPctPer1000Resin}`)).toEqual(
      res2.actions.map((a) => `${a.id}:${a.teamDpsPctPer1000Resin}`),
    );

    // Kuki Lv.80->90 yields major transformative Hyperbloom gain
    const kuki90 = res1.actions.find((a) => a.id === 'char_lvl_KukiShinobu_90_a6');
    expect(kuki90).toBeDefined();
    expect(kuki90!.guaranteeType).toBe('guaranteed');
    expect(kuki90!.practicalDpsDeltaPct).toBeGreaterThan(5);
    expect(kuki90!.plainSummary).toContain('guaranteed');

    // Alhaitham weapon Lv.80->90 produces measurable guaranteed DPS delta
    const alhaithamWep90 = res1.actions.find((a) => a.id === 'wep_lvl_Alhaitham_90');
    expect(alhaithamWep90).toBeDefined();
    expect(alhaithamWep90!.practicalDpsDelta).toBeGreaterThan(0);

    // Low-ROI NA talent upgrade on Xingqiu either omitted or ranked far below Kuki 80->90
    const xqNa = res1.actions.find((a) => a.id === 'tal_Xingqiu_auto_9');
    if (xqNa) {
      expect(kuki90!.teamDpsPctPer1000Resin).toBeGreaterThan(xqNa.teamDpsPctPer1000Resin);
    }

    // Guaranteed Resin vs RNG artifact farming remain cleanly tagged and segregated from Primogems
    expect(res1.actions.some((a) => a.axis === 'artifact_farming' && a.guaranteeType === 'rng')).toBe(true);
    expect(res1.actions.every((a) => !a.label.toLowerCase().includes('primogem'))).toBe(true);

    // Unmodeled next constellations (e.g., Kuki C1 / Alhaitham C1) excluded honestly per M9
    expect(res1.excludedPullWhatIfs.some((e) => e.characterId === 'KukiShinobu')).toBe(true);
    expect(res1.pullWhatIfs.some((p) => p.characterId === 'Nahida' && p.targetLabel.includes('C1'))).toBe(false);
    // (Nahida C1 not modeled, Nahida C2 IS modeled — so at C0, C1 must be excluded cleanly!)
    expect(res1.excludedPullWhatIfs.some((e) => e.characterId === 'Nahida' && e.label === 'Nahida C1')).toBe(true);
    expect(res1.reliability.isActionable).toBe(false);
    expect(res1.reliability.status).toBe('qualified');
  });

  it('surfaces modeled C+1 constellation what-ifs strictly in pullWhatIfs (e.g., Nahida C1->C2, Raiden C1->C2)', async () => {
    const res = await evaluateUnifiedProgressionRoi({
      team: [
        { characterId: 'RaidenShogun', constellationOverride: 1, levelOverride: 90, ascensionOverride: 6, talentsOverride: { auto: 6, skill: 9, burst: 9 }, weaponOverride: { key: 'EngulfingLightning', name: 'Engulfing Lightning', level: 90, refinement: 1 } },
        { characterId: 'Xiangling', constellationOverride: 4, levelOverride: 90, ascensionOverride: 6, talentsOverride: { auto: 6, skill: 9, burst: 9 }, weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 } },
        { characterId: 'Xingqiu', constellationOverride: 1, levelOverride: 90, ascensionOverride: 6, talentsOverride: { auto: 6, skill: 9, burst: 9 }, weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 } },
        { characterId: 'Bennett', constellationOverride: 0, levelOverride: 90, ascensionOverride: 6, talentsOverride: { auto: 6, skill: 8, burst: 9 }, weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 } },
      ],
      rawArtifacts: [
        ...gearSet('RaidenShogun', 'Emblem of Severed Fate', 'enerRech_', 'electro_dmg_', 'critRate_'),
        ...gearSet('Xiangling', 'Emblem of Severed Fate', 'enerRech_', 'pyro_dmg_', 'critRate_'),
        ...gearSet('Xingqiu', 'Emblem of Severed Fate', 'enerRech_', 'hydro_dmg_', 'critRate_'),
        ...gearSet('Bennett', 'Noblesse Oblige', 'enerRech_', 'hp_', 'heal_'),
      ],
      scenario: DEFAULT_COMBAT_SCENARIO,
    });

    const raidenC2 = res.pullWhatIfs.find((p) => p.characterId === 'RaidenShogun' && p.targetLabel.includes('C2'));
    const bennettC1 = res.pullWhatIfs.find((p) => p.characterId === 'Bennett' && p.targetLabel.includes('C1'));
    expect(raidenC2).toBeDefined();
    expect(raidenC2!.practicalDpsDeltaPct).toBeGreaterThan(3);
    expect(raidenC2!.estimatedAveragePulls).toBe(94);
    expect(bennettC1).toBeDefined();
    expect(bennettC1!.estimatedAveragePulls).toBe(35);
    // Primogems never appear in Resin actions list
    expect(res.actions.every((a) => !a.id.startsWith('pull_'))).toBe(true);
  });
});
