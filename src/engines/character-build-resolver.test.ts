import { describe, it, expect } from 'vitest';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveCharacterBuild, resolveTeamBuilds } from './character-build-resolver';

describe('M13.2 Character & Team Build Resolver', () => {
  it('reconstructs exact Lv.90 static stat sheet without double counting', () => {
    const rawArtifacts = [
      {
        id: 'f1',
        slotKey: 'flower',
        setKey: 'EmblemOfSeveredFate',
        rarity: 5,
        level: 20,
        mainStatKey: 'hp',
        substats: [
          { key: 'critRate_', value: 10.5 }, // 3 rolls
          { key: 'enerRech_', value: 11.0 }, // 2 rolls
          { key: 'critDMG_', value: 14.0 },  // 2 rolls
          { key: 'eleMas', value: 21 },      // 1 roll => 8 rolls
        ],
        location: 'Xiangling',
      },
      {
        id: 'p1',
        slotKey: 'plume',
        setKey: 'EmblemOfSeveredFate',
        rarity: 5,
        level: 20,
        mainStatKey: 'atk',
        substats: [
          { key: 'atk_', value: 10.5 },      // 2 rolls
          { key: 'critRate_', value: 7.0 },  // 2 rolls
          { key: 'critDMG_', value: 14.0 },  // 2 rolls
          { key: 'eleMas', value: 42 },      // 2 rolls => 8 rolls
        ],
        location: 'Xiangling',
      },
    ];
    const inv = indexArtifactInventory(rawArtifacts);
    const build = resolveCharacterBuild(
      { characterId: 'Xiangling' },
      {
        profiles: {
          Xiangling: {
            id: 'Xiangling',
            level: 90,
            ascension: 6,
            constellation: 4,
            talents: { auto: 1, skill: 9, burst: 12 },
          },
        },
        ownedWeapons: [
          {
            id: 'w_catch',
            key: 'TheCatch',
            name: '"The Catch"',
            level: 90,
            ascension: 6,
            refinement: 5,
            rarity: 4,
            location: 'Xiangling',
          },
        ],
        inventory: inv,
      },
    );

    // Xiangling Lv90 baseAtk = 225, The Catch Lv90 baseAtk = 510 -> baseAtk = 735
    expect(build.baseStats.charAtk).toBeCloseTo(225, 0);
    expect(build.baseStats.weaponAtk).toBeCloseTo(510, 0);
    expect(build.staticStats.baseAtk).toBeCloseTo(735, 0);
    // 10.5% atk_ + 311 plume flat atk -> 735 * 1.105 + 311 = 1123.175
    expect(build.staticStats.totalAtk).toBeCloseTo(735 * 1.105 + 311, 1);
    // 2pc Emblem (+20% ER) + The Catch (+45.9% ER) + Flower substat (+11.0% ER) + base 100% = 176.9%
    expect(build.staticStats.enerRechPct).toBeCloseTo(176.9, 1);
    expect(build.active2pcSets).toContain('Emblem of Severed Fate');
    expect(build.dataCompleteness.weaponOrigin).toBe('owned_bag');
    expect(build.violations).toHaveLength(0);
  });

  it('enforces weapon resolution precedence and flags inferred ascension/talents', () => {
    const inv = indexArtifactInventory([]);
    const build = resolveCharacterBuild(
      {
        characterId: 'Bennett',
        weaponOverride: {
          key: 'AquilaFavonia',
          name: 'Aquila Favonia',
          level: 90,
          refinement: 1,
        },
      },
      {
        profiles: {
          Bennett: {
            id: 'Bennett',
            level: 80,
            constellation: 5,
            weapon: { key: 'SapwoodBlade', name: 'Sapwood Blade', level: 80, refinement: 1 },
          },
        },
        ownedWeapons: [
          {
            id: 'w_fav',
            key: 'FavoniusSword',
            name: 'Favonius Sword',
            level: 90,
            refinement: 3,
            location: 'Bennett',
          },
        ],
        inventory: inv,
      },
    );

    expect(build.weapon?.key).toBe('AquilaFavonia');
    expect(build.dataCompleteness.weaponOrigin).toBe('request_override');
    expect(build.dataCompleteness.ascensionInferred).toBe(true);
    expect(build.dataCompleteness.talentsInferred).toBe(true);
    expect(build.dataCompleteness.isEnkaProfileIncomplete).toBe(true);
    expect(build.confidence).toBe('approximation');
  });

  it('detects duplicate characters, weapon mismatches, and duplicate artifact instanceIds across a team', () => {
    const inv = indexArtifactInventory([
      {
        id: 'shared_goblet',
        slotKey: 'goblet',
        setKey: 'EmblemOfSeveredFate',
        rarity: 5,
        level: 20,
        mainStatKey: 'pyro_dmg_',
        substats: [
          { key: 'critRate_', value: 7.0 },
          { key: 'critDMG_', value: 14.0 },
          { key: 'atk_', value: 10.5 },
          { key: 'enerRech_', value: 11.0 },
        ],
      },
    ]);
    const sharedPiece = inv.byInstanceId.shared_goblet;

    const snapshot = resolveTeamBuilds(
      [
        {
          characterId: 'Xiangling',
          artifactSlotsOverride: { goblet: sharedPiece },
          weaponOverride: { key: 'FavoniusWarbow', name: 'Favonius Warbow', level: 90, refinement: 1 },
        },
        {
          characterId: 'Bennett',
          artifactSlotsOverride: { goblet: sharedPiece },
        },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
      ],
      { inventory: inv },
    );

    expect(snapshot.hasBlockingErrors).toBe(true);
    expect(snapshot.violations.some((v) => v.code === 'DUPLICATE_CHARACTER')).toBe(true);
    expect(snapshot.violations.some((v) => v.code === 'INCOMPATIBLE_WEAPON_TYPE')).toBe(true);
    expect(snapshot.violations.some((v) => v.code === 'DUPLICATE_ARTIFACT_INSTANCE')).toBe(true);
  });

  it('treats Traveler element variants as the same character and rejects invalid team sizes', () => {
    const inv = indexArtifactInventory([]);
    const dupTraveler = resolveTeamBuilds(
      [
        { characterId: 'TravelerAnemo' },
        { characterId: 'TravelerGeo' },
        { characterId: 'Xiangling' },
        { characterId: 'Bennett' },
      ],
      { inventory: inv },
    );
    expect(dupTraveler.hasBlockingErrors).toBe(true);
    expect(dupTraveler.violations.some((v) => v.code === 'DUPLICATE_CHARACTER')).toBe(true);

    const shortTeam = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Bennett' },
        { characterId: 'Xingqiu' },
      ],
      { inventory: inv },
    );
    expect(shortTeam.hasBlockingErrors).toBe(true);
    expect(shortTeam.violations.some((v) => v.code === 'INVALID_TEAM_SIZE')).toBe(true);
  });
});
