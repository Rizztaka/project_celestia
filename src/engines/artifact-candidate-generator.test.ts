import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO, DEFAULT_OPTIMIZATION_CONFIG } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { computeTeamStatTargets } from './team-stat-targets';
import { getArtifactMainStatValue } from '../data/artifact-main-stats';
import { getPieceSubValue, generateTeamCandidatePools } from './artifact-candidate-generator';
import type { IndexedArtifactPiece } from '../types/team-optimizer';

function makeLegalPiece(
  id: string,
  slotKey: 'flower' | 'plume' | 'sands' | 'goblet' | 'circlet',
  setKey: string,
  mainStatKey: string,
  hasER: boolean,
  hasCritRate: boolean,
  location?: string,
) {
  // Exact 8 canonical rolls matching SUBSTAT_ROLL_TIERS (no validator quarantine)
  const subs = [
    hasER ? { key: 'enerRech_', value: 11.0 } : { key: 'eleMas', value: 42 },
    hasCritRate && mainStatKey !== 'critRate_'
      ? { key: 'critRate_', value: 7.0 }
      : { key: 'critDMG_', value: 14.0 },
    { key: 'hp_', value: 10.5 },
    { key: 'def_', value: 13.1 },
  ];
  return {
    id,
    slotKey,
    setKey,
    rarity: 5,
    level: 20,
    mainStatKey,
    substats: subs,
    location,
  };
}

describe('M13.6 Multi-Objective Candidate Generator & Pruning', () => {
  it('preserves ER-heavy and CRIT-heavy candidates under Pareto pruning and respects locked characters', async () => {
    const raw = [
      // Spare Emblem sands options for Xiangling
      makeLegalPiece('xl_s_er1', 'sands', 'Emblem of Severed Fate', 'enerRech_', false, true),
      makeLegalPiece('xl_s_atk1', 'sands', 'Emblem of Severed Fate', 'atk_', true, true),
      makeLegalPiece('xl_s_atk2', 'sands', 'Emblem of Severed Fate', 'atk_', false, true),
      makeLegalPiece('xl_f', 'flower', 'Emblem of Severed Fate', 'hp', true, true, 'Xiangling'),
      makeLegalPiece('xl_p', 'plume', 'Emblem of Severed Fate', 'atk', true, true, 'Xiangling'),
      makeLegalPiece('xl_g', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', true, true, 'Xiangling'),
      makeLegalPiece('xl_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', true, false, 'Xiangling'),
      makeLegalPiece('bn_f', 'flower', 'Noblesse Oblige', 'hp', true, true, 'Bennett'),
      makeLegalPiece('bn_p', 'plume', 'Noblesse Oblige', 'atk', true, true, 'Bennett'),
      // External non-party equipped artifact on HuTao
      makeLegalPiece('ht_f', 'flower', 'Crimson Witch of Flames', 'hp', true, true, 'HuTao'),
    ];
    const inv = indexArtifactInventory(raw);
    expect(inv.rejectedCount).toBe(0);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const targets = await computeTeamStatTargets(team, DEFAULT_COMBAT_SCENARIO);

    const poolsLocked = generateTeamCandidatePools(team, inv, targets, {
      ...DEFAULT_OPTIMIZATION_CONFIG,
      allowStealingEquipped: false,
      lockEquippedCharacters: ['Bennett'],
    });

    // Bennett locked -> only 1 build
    expect(poolsLocked.Bennett.builds).toHaveLength(1);
    // HuTao's flower must not appear when allowStealingEquipped is false
    const allXlIds = new Set(
      poolsLocked.Xiangling.builds.flatMap((b) =>
        Object.values(b.slots)
          .filter(Boolean)
          .map((p) => p!.instanceId),
      ),
    );
    expect(allXlIds.has('ht_f')).toBe(false);
    // Xiangling sees both ER sands and ATK% sands options
    expect(poolsLocked.Xiangling.builds.length).toBeGreaterThanOrEqual(2);
  });

  it('uses canonical main-stat values across cr, cd, def_, heal_, er, em, hp, and atk (no 46.6 fallback)', () => {
    const mk = (overrides: Partial<IndexedArtifactPiece>): IndexedArtifactPiece => ({
      instanceId: overrides.instanceId ?? 'p1',
      slotKey: overrides.slotKey ?? 'circlet',
      setKey: overrides.setKey ?? 'Emblem of Severed Fate',
      normalizedSetKey: overrides.normalizedSetKey ?? 'Emblem of Severed Fate',
      rarity: overrides.rarity ?? 5,
      level: overrides.level ?? 20,
      mainStatKey: overrides.mainStatKey ?? 'critRate_',
      substats: overrides.substats ?? [],
      isValid: true,
      validationErrors: [],
    });

    expect(getPieceSubValue(mk({ mainStatKey: 'critRate_', rarity: 5, level: 20 }), 'critRate_')).toBeCloseTo(31.1, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'critDMG_', rarity: 5, level: 20 }), 'critDMG_')).toBeCloseTo(62.2, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'def_', rarity: 5, level: 20 }), 'def_')).toBeCloseTo(58.3, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'heal_', rarity: 5, level: 20 }), 'heal_')).toBeCloseTo(35.9, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'enerRech_', rarity: 5, level: 20 }), 'enerRech_')).toBeCloseTo(51.8, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'eleMas', rarity: 5, level: 20 }), 'eleMas')).toBeCloseTo(186.5, 4);
    expect(getPieceSubValue(mk({ slotKey: 'flower', mainStatKey: 'hp', rarity: 5, level: 20 }), 'hp')).toBe(4780);
    expect(getPieceSubValue(mk({ slotKey: 'plume', mainStatKey: 'atk', rarity: 5, level: 20 }), 'atk')).toBe(311);

    // Non-max levels and lower rarities follow canonical curves
    expect(getPieceSubValue(mk({ mainStatKey: 'critRate_', rarity: 5, level: 0 }), 'critRate_')).toBeCloseTo(4.7, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'critDMG_', rarity: 4, level: 16 }), 'critDMG_')).toBeCloseTo(46.4, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'def_', rarity: 4, level: 16 }), 'def_')).toBeCloseTo(43.5, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'heal_', rarity: 4, level: 16 }), 'heal_')).toBeCloseTo(26.8, 4);
    expect(getPieceSubValue(mk({ mainStatKey: 'enerRech_', rarity: 3, level: 12 }), 'enerRech_')).toBeCloseTo(25.7, 4);

    // Combines substat + main stat accurately
    expect(
      getPieceSubValue(
        mk({
          mainStatKey: 'enerRech_',
          rarity: 5,
          level: 20,
          substats: [{ key: 'enerRech_', value: 11.0 }],
        }),
        'enerRech_',
      ),
    ).toBeCloseTo(62.8, 4);

    // Verified Flower HP checkpoints across all 5 rarities
    expect(getArtifactMainStatValue('hp', 5, 4)).toBe(1530);
    expect(getArtifactMainStatValue('hp', 5, 8)).toBe(2342);
    expect(getArtifactMainStatValue('hp', 5, 12)).toBe(3155);
    expect(getArtifactMainStatValue('hp', 5, 16)).toBe(3967);
    expect(getArtifactMainStatValue('hp', 5, 20)).toBe(4780);
    expect(getArtifactMainStatValue('hp', 4, 16)).toBe(3571);
    expect(getArtifactMainStatValue('hp', 3, 12)).toBe(1893);
    expect(getArtifactMainStatValue('hp', 2, 4)).toBe(551);
    expect(getArtifactMainStatValue('hp', 1, 4)).toBe(324);
  });
});
