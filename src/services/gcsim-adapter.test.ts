import { describe, it, expect } from 'vitest';
import { exportTeamToGCSimConfig } from './gcsim-adapter';
import { indexArtifactInventory } from '../engines/artifact-inventory';
import { resolveTeamBuilds } from '../engines/character-build-resolver';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';

describe('M13.4 GCSim Compatibility Adapter', () => {
  it('exports valid gcsim config for mapped teams and flags unmapped v7.2 characters honestly', () => {
    const inv = indexArtifactInventory([]);
    const national = resolveTeamBuilds(
      [
        { characterId: 'Xiangling', constellationOverride: 4 },
        { characterId: 'Xingqiu', constellationOverride: 6 },
        { characterId: 'Bennett', constellationOverride: 1 },
        { characterId: 'RaidenShogun', constellationOverride: 0 },
      ],
      { inventory: inv },
    );
    const exported = exportTeamToGCSimConfig(national, DEFAULT_COMBAT_SCENARIO);
    expect(exported.script).toContain('xiangling');
    expect(exported.script).toContain('raidenshogun');
    expect(exported.script).toContain('target lvl=100');
    expect(exported.unmappableEntities).toHaveLength(0);

    const nodKrai = resolveTeamBuilds(
      [
        { characterId: 'Odette' },
        { characterId: 'Furina' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const partial = exportTeamToGCSimConfig(nodKrai, DEFAULT_COMBAT_SCENARIO);
    expect(partial.unmappableEntities.some((e) => e.includes('Odette'))).toBe(true);
  });

  it('exports exact canonical main-stat values across slots/rarities/levels and converts heal_ as percentage', () => {
    const inv = indexArtifactInventory([
      {
        id: 'xl_f',
        slotKey: 'flower',
        setKey: 'Emblem of Severed Fate',
        rarity: 5,
        level: 20,
        mainStatKey: 'hp',
        substats: [
          { key: 'critRate_', value: 7.0 },
          { key: 'critDMG_', value: 14.0 },
          { key: 'enerRech_', value: 11.0 },
          { key: 'atk_', value: 10.5 },
        ],
        location: 'Xiangling',
      },
      {
        id: 'xl_p',
        slotKey: 'plume',
        setKey: 'Emblem of Severed Fate',
        rarity: 5,
        level: 20,
        mainStatKey: 'atk',
        substats: [],
        location: 'Xiangling',
      },
      {
        id: 'xl_s',
        slotKey: 'sands',
        setKey: 'Emblem of Severed Fate',
        rarity: 5,
        level: 20,
        mainStatKey: 'enerRech_',
        substats: [],
        location: 'Xiangling',
      },
      {
        id: 'xl_g',
        slotKey: 'goblet',
        setKey: 'Emblem of Severed Fate',
        rarity: 5,
        level: 20,
        mainStatKey: 'physical_dmg_',
        substats: [],
        location: 'Xiangling',
      },
      {
        id: 'xl_c',
        slotKey: 'circlet',
        setKey: 'Emblem of Severed Fate',
        rarity: 5,
        level: 20,
        mainStatKey: 'critRate_',
        substats: [],
        location: 'Xiangling',
      },
      {
        id: 'bn_s',
        slotKey: 'sands',
        setKey: 'Noblesse Oblige',
        rarity: 5,
        level: 20,
        mainStatKey: 'def_',
        substats: [],
        location: 'Bennett',
      },
      {
        id: 'bn_c',
        slotKey: 'circlet',
        setKey: 'Noblesse Oblige',
        rarity: 5,
        level: 20,
        mainStatKey: 'heal_',
        substats: [],
        location: 'Bennett',
      },
      {
        id: 'xq_c',
        slotKey: 'circlet',
        setKey: 'Emblem of Severed Fate',
        rarity: 5,
        level: 20,
        mainStatKey: 'critDMG_',
        substats: [],
        location: 'Xingqiu',
      },
      {
        id: 'xq_s',
        slotKey: 'sands',
        setKey: 'Emblem of Severed Fate',
        rarity: 4,
        level: 16,
        mainStatKey: 'eleMas',
        substats: [],
        location: 'Xingqiu',
      },
    ]);
    // Inject a synthetic heal_ substat directly on an already-built member snapshot to verify isGCSimPercentStat('heal')
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Bennett' },
        { characterId: 'Xingqiu' },
        { characterId: 'RaidenShogun' },
      ],
      { inventory: inv },
    );
    const bnFlower = team.members[1].artifacts.flower;
    expect(bnFlower).toBeUndefined();
    team.members[1].artifacts.flower = {
      instanceId: 'syn_heal_sub',
      slotKey: 'flower',
      setKey: 'Noblesse Oblige',
      normalizedSetKey: 'Noblesse Oblige',
      rarity: 4,
      level: 16,
      mainStatKey: 'hp',
      substats: [{ key: 'heal_', value: 10 }],
      isValid: true,
      validationErrors: [],
    };

    const exported = exportTeamToGCSimConfig(team, DEFAULT_COMBAT_SCENARIO);
    // Xiangling: hp=4780.0 (not 311), atk=311.0, er=0.5180+0.1100=0.6280, phys%=0.5830, cr=0.3110+0.0700=0.3810
    expect(exported.script).toContain('hp=4780.0');
    expect(exported.script).toContain('atk=311.0');
    expect(exported.script).toContain('er=0.6280');
    expect(exported.script).toContain('phys%=0.5830');
    expect(exported.script).toContain('cr=0.3810');
    expect(exported.script).not.toContain('cr=311');
    expect(exported.script).not.toContain('er=311');
    // Bennett: def%=0.5830, heal=0.3590 + 0.1000 = 0.4590 (percentage, not 311 or 10.0), 4* +16 flower hp=3571.0
    expect(exported.script).toContain('def%=0.5830');
    expect(exported.script).toContain('heal=0.4590');
    expect(exported.script).toContain('hp=3571.0');
    // Xingqiu: cd=0.6220, 4* +16 em=139.3
    expect(exported.script).toContain('cd=0.6220');
    expect(exported.script).toContain('em=139.3');
  });

  it('derives target resist from dominant damage element and documents per-element differences', () => {
    const inv = indexArtifactInventory([
      {
        id: 'ayk_g',
        slotKey: 'goblet',
        setKey: 'Blizzard Strayer',
        rarity: 5,
        level: 20,
        mainStatKey: 'cryo_dmg_',
        substats: [],
        location: 'KamisatoAyaka',
      },
    ]);
    const freezeTeam = resolveTeamBuilds(
      [
        { characterId: 'KamisatoAyaka' },
        { characterId: 'Furina' },
        { characterId: 'KaedeharaKazuha' },
        { characterId: 'Citlali' },
      ],
      { inventory: inv },
    );
    const mixedResScenario = {
      ...DEFAULT_COMBAT_SCENARIO,
      baseResistances: {
        ...DEFAULT_COMBAT_SCENARIO.baseResistances,
        Pyro: 10,
        Cryo: 50,
        Hydro: 20,
      },
    };

    const exported = exportTeamToGCSimConfig(freezeTeam, mixedResScenario);
    expect(exported.script).toContain('target lvl=100 resist=0.50 hp=10000000;');
    expect(exported.script).toContain('# Note: Enemy base RES differs by element');
    expect(exported.script).toContain('using dominant element Cryo');

    // Explicit dominantElement override takes precedence
    const overridden = exportTeamToGCSimConfig(freezeTeam, mixedResScenario, {
      dominantElement: 'Hydro',
    });
    expect(overridden.script).toContain('target lvl=100 resist=0.20 hp=10000000;');
    expect(overridden.script).toContain('using dominant element Hydro');
  });
});
