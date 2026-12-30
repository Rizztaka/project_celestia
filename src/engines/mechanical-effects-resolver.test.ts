import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { resolveTeamMechanicalEffects } from './mechanical-effects-resolver';

function make4pcSet(charId: string, setKey: string) {
  return [
    { id: `${charId}_f`, slotKey: 'flower', setKey, rarity: 5, level: 20, mainStatKey: 'hp', substats: [], location: charId },
    { id: `${charId}_p`, slotKey: 'plume', setKey, rarity: 5, level: 20, mainStatKey: 'atk', substats: [], location: charId },
    { id: `${charId}_s`, slotKey: 'sands', setKey, rarity: 5, level: 20, mainStatKey: 'enerRech_', substats: [], location: charId },
    { id: `${charId}_g`, slotKey: 'goblet', setKey, rarity: 5, level: 20, mainStatKey: 'atk_', substats: [], location: charId },
  ];
}

describe('M13.3 Conditional Effect Resolution & Stacking Engine', () => {
  it('prevents double-stacking of duplicate 4pc Noblesse Oblige while stacking TTDS + Noblesse additively', () => {
    const inv = indexArtifactInventory([
      ...make4pcSet('Bennett', 'Noblesse Oblige'),
      ...make4pcSet('Xingqiu', 'Noblesse Oblige'),
    ]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        {
          characterId: 'Sucrose',
          weaponOverride: {
            key: 'ThrillingTalesOfDragonSlayers',
            name: 'Thrilling Tales of Dragon Slayers',
            level: 90,
            refinement: 5,
          },
        },
        { characterId: 'Bennett' },
      ],
      { inventory: inv },
    );

    const resolved = resolveTeamMechanicalEffects(team, DEFAULT_COMBAT_SCENARIO);
    const noblesseEffects = resolved.activeEffects.filter(
      (e) => e.effect.stacking.stackKey === 'noblesse_4pc_atk',
    );
    expect(noblesseEffects).toHaveLength(1);
    expect(noblesseEffects[0].resolvedValue).toBe(20);

    const ttds = resolved.activeEffects.find(
      (e) => e.effect.source.id === 'ThrillingTalesOfDragonSlayers',
    );
    expect(ttds?.resolvedValue).toBe(48);
  });

  it('enforces constellation gates and Chevreuse element exclusivity', () => {
    const inv = indexArtifactInventory([]);
    const nonPureTeam = resolveTeamBuilds(
      [
        { characterId: 'Clorinde', constellationOverride: 0 },
        { characterId: 'Chevreuse', constellationOverride: 6 },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' }, // Anemo breaks Chevreuse pure Pyro/Electro passive!
      ],
      { inventory: inv },
    );
    const nonPureEffects = resolveTeamMechanicalEffects(nonPureTeam, DEFAULT_COMBAT_SCENARIO);
    expect(
      nonPureEffects.activeEffects.some(
        (e) => e.effect.source.id === 'Chevreuse' && e.effect.effectType === 'resShred_',
      ),
    ).toBe(false);

    const pureTeam = resolveTeamBuilds(
      [
        { characterId: 'Clorinde' },
        { characterId: 'Chevreuse', constellationOverride: 0 },
        { characterId: 'Bennett' },
        { characterId: 'Fischl' },
      ],
      { inventory: inv },
    );
    const pureEffects = resolveTeamMechanicalEffects(pureTeam, DEFAULT_COMBAT_SCENARIO);
    expect(
      pureEffects.activeEffects.some(
        (e) => e.effect.source.id === 'Chevreuse' && e.effect.effectType === 'resShred_',
      ),
    ).toBe(true);
  });

  it('collects unsupported mechanics explicitly when using unmapped v7.2 kits or weapons', () => {
    const inv = indexArtifactInventory([]);
    const team = resolveTeamBuilds(
      [
        {
          characterId: 'Odette',
          weaponOverride: {
            key: 'StarsealedEdict',
            name: 'Starsealed Edict',
            level: 90,
            refinement: 1,
          },
        },
        { characterId: 'Furina' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const resolved = resolveTeamMechanicalEffects(team, DEFAULT_COMBAT_SCENARIO);
    expect(resolved.unsupportedMechanics.length).toBeGreaterThan(0);
  });

  it('discloses Celestial Gift 4pc Witch Homework / Hexerei exclusions instead of fabricating unconditional DMG%', () => {
    const inv = indexArtifactInventory(make4pcSet('Sucrose', 'Celestial Gift'));
    const team = resolveTeamBuilds(
      [
        { characterId: 'Sucrose' },
        { characterId: 'Fischl' },
        { characterId: 'Bennett' },
        { characterId: 'Xiangling' },
      ],
      { inventory: inv },
    );
    const resolved = resolveTeamMechanicalEffects(team, DEFAULT_COMBAT_SCENARIO);
    expect(resolved.activeEffects.some((e) => e.effect.source.id === 'Celestial Gift')).toBe(false);
    expect(
      resolved.unsupportedMechanics.some((m) =>
        m.includes("Celestial Gift 4pc: Witch's Homework-gated Light's Guidance"),
      ),
    ).toBe(true);
  });
});
