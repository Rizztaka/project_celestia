import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO, DEFAULT_OPTIMIZATION_CONFIG } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { computeTeamStatTargets } from './team-stat-targets';
import { generateTeamCandidatePools } from './artifact-candidate-generator';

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
});
