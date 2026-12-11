import { describe, it, expect } from 'vitest';
import { optimizeTeamArtifacts } from './joint-artifact-optimizer';

function p5(
  id: string,
  slotKey: 'flower' | 'plume' | 'sands' | 'goblet' | 'circlet',
  setKey: string,
  mainStatKey: string,
  subs: Array<{ key: string; value: number }>,
  location?: string,
) {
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

const GOOD_CRIT_SUBS = [
  { key: 'critRate_', value: 7.0 },
  { key: 'critDMG_', value: 14.0 },
  { key: 'enerRech_', value: 11.0 },
  { key: 'atk_', value: 10.5 },
];

const PURE_ER_SUBS = [
  { key: 'enerRech_', value: 22.0 },
  { key: 'critRate_', value: 7.0 },
  { key: 'hp_', value: 10.5 },
  { key: 'def_', value: 13.1 },
];

describe('M13.6 Joint 4-Character Artifact Optimizer', () => {
  it('jointly allocates unique artifact instances with zero conflicts and beats unoptimized baseline', async () => {
    const rawArtifacts = [
      // Spare Emblem + VV + Noblesse pieces in inventory
      p5('sands_er_emb', 'sands', 'Emblem of Severed Fate', 'enerRech_', GOOD_CRIT_SUBS.map((s) => s.key === 'enerRech_' ? { key: 'eleMas', value: 42 } : s)),
      p5('flower_emb1', 'flower', 'Emblem of Severed Fate', 'hp', GOOD_CRIT_SUBS),
      p5('plume_emb1', 'plume', 'Emblem of Severed Fate', 'atk', GOOD_CRIT_SUBS),
      p5('goblet_pyro_emb', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', GOOD_CRIT_SUBS),
      p5('circlet_cr_emb', 'circlet', 'Emblem of Severed Fate', 'critRate_', PURE_ER_SUBS.map((s) => s.key === 'critRate_' ? { key: 'critDMG_', value: 14.0 } : s)),
      // Current weak off-set pieces equipped on Xiangling
      p5('xl_cur_f', 'flower', 'Gladiator', 'hp', PURE_ER_SUBS, 'Xiangling'),
      // VV 4pc for Kazuha currently sitting unequipped in inventory
      p5('kz_f', 'flower', 'Viridescent Venerer', 'hp', GOOD_CRIT_SUBS),
      p5('kz_p', 'plume', 'Viridescent Venerer', 'atk', GOOD_CRIT_SUBS),
      p5('kz_s', 'sands', 'Viridescent Venerer', 'eleMas', PURE_ER_SUBS),
      p5('kz_g', 'goblet', 'Viridescent Venerer', 'eleMas', PURE_ER_SUBS),
    ];

    const res = await optimizeTeamArtifacts({
      team: [
        { characterId: 'Xiangling', weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 } },
        { characterId: 'Xingqiu', weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 } },
        { characterId: 'Bennett', weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 } },
        { characterId: 'KaedeharaKazuha', weaponOverride: { key: 'IronSting', name: 'Iron Sting', level: 90, refinement: 1 } },
      ],
      rawArtifacts,
      config: { objective: 'balanced', timeBudgetMs: 1500 },
    });

    // Zero duplicate artifact instanceIds across all 4 characters
    const usedIds = new Set<string>();
    for (const alloc of Object.values(res.recommended.allocations)) {
      for (const piece of Object.values(alloc.slots)) {
        if (!piece) continue;
        expect(usedIds.has(piece.instanceId)).toBe(false);
        usedIds.add(piece.instanceId);
      }
    }

    expect(res.recommended.evaluation.practicalDps).toBeGreaterThanOrEqual(res.baseline.practicalDps);
    expect(res.reliability.status).toBe('qualified');
    expect(res.resinRoi.perCharacter).toHaveLength(4);
  });

  it('respects AbortSignal cancellation cleanly', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      optimizeTeamArtifacts(
        {
          team: [
            { characterId: 'Xiangling' },
            { characterId: 'Xingqiu' },
            { characterId: 'Bennett' },
            { characterId: 'KaedeharaKazuha' },
          ],
          rawArtifacts: [],
        },
        { signal: controller.signal },
      ),
    ).rejects.toThrow();
  });

  it('builds 4pc + 1 best off-piece variants, runs beam_coordinate search cleanly, and short-circuits duplicate teams', async () => {
    const sets = [
      'Emblem of Severed Fate',
      'Crimson Witch of Flames',
      'Deepwood Memories',
      'Gilded Dreams',
      'Golden Troupe',
      'Tenacity of the Millelith',
      'Noblesse Oblige',
    ];
    const richArtifacts = [];
    const PURE_CRIT = [
      { key: 'critRate_', value: 10.5 }, // 3
      { key: 'critDMG_', value: 21.0 }, // 3
      { key: 'atk_', value: 5.3 },       // 1
      { key: 'hp_', value: 5.3 },        // 1 => 8 rolls
    ];
    const PURE_EM = [
      { key: 'eleMas', value: 63 },      // 3
      { key: 'hp_', value: 10.5 },       // 2
      { key: 'def_', value: 13.1 },      // 2
      { key: 'atk_', value: 5.3 },       // 1 => 8 rolls
    ];
    const STRICT_ER = [
      { key: 'enerRech_', value: 22.0 }, // 4
      { key: 'hp_', value: 10.5 },       // 2
      { key: 'def_', value: 6.6 },       // 1
      { key: 'atk_', value: 5.3 },       // 1 => 8 rolls
    ];
    for (let sIdx = 0; sIdx < sets.length; sIdx++) {
      const setKey = sets[sIdx];
      richArtifacts.push(p5(`f_${sIdx}_a`, 'flower', setKey, 'hp', PURE_CRIT, sIdx === 6 ? 'Xiangling' : undefined));
      richArtifacts.push(p5(`f_${sIdx}_b`, 'flower', setKey, 'hp', STRICT_ER, sIdx === 6 ? 'Furina' : undefined));
      richArtifacts.push(p5(`f_${sIdx}_c`, 'flower', setKey, 'hp', PURE_EM));
      richArtifacts.push(p5(`p_${sIdx}_a`, 'plume', setKey, 'atk', PURE_CRIT, sIdx === 6 ? 'Xingqiu' : undefined));
      richArtifacts.push(p5(`p_${sIdx}_b`, 'plume', setKey, 'atk', STRICT_ER));
      richArtifacts.push(p5(`p_${sIdx}_c`, 'plume', setKey, 'atk', PURE_EM, sIdx === 6 ? 'Nahida' : undefined));
      richArtifacts.push(p5(`s_${sIdx}_a`, 'sands', setKey, 'enerRech_', [
        { key: 'hp_', value: 10.5 },
        { key: 'def_', value: 13.1 },
        { key: 'atk_', value: 10.5 },
        { key: 'critRate_', value: 7.0 },
      ]));
      richArtifacts.push(p5(`s_${sIdx}_b`, 'sands', setKey, 'atk_', [
        { key: 'critRate_', value: 10.5 },
        { key: 'critDMG_', value: 21.0 },
        { key: 'hp_', value: 5.3 },
        { key: 'def_', value: 6.6 },
      ]));
      richArtifacts.push(p5(`s_${sIdx}_c`, 'sands', setKey, 'eleMas', [
        { key: 'enerRech_', value: 16.5 },
        { key: 'atk_', value: 10.5 },
        { key: 'hp_', value: 10.5 },
        { key: 'def_', value: 6.6 },
      ]));
      richArtifacts.push(p5(`s_${sIdx}_d`, 'sands', setKey, 'hp_', [
        { key: 'critRate_', value: 10.5 },
        { key: 'critDMG_', value: 21.0 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'atk_', value: 5.3 },
      ]));
      const gobMain = sIdx <= 1 ? 'pyro_dmg_' : sIdx <= 3 ? 'dendro_dmg_' : 'hydro_dmg_';
      richArtifacts.push(p5(`g_${sIdx}_a`, 'goblet', setKey, gobMain, PURE_CRIT));
      richArtifacts.push(p5(`g_${sIdx}_b`, 'goblet', setKey, 'eleMas', [
        { key: 'enerRech_', value: 16.5 },
        { key: 'atk_', value: 10.5 },
        { key: 'hp_', value: 10.5 },
        { key: 'def_', value: 6.6 },
      ]));
      richArtifacts.push(p5(`g_${sIdx}_c`, 'goblet', setKey, 'hp_', [
        { key: 'enerRech_', value: 22.0 },
        { key: 'critRate_', value: 7.0 },
        { key: 'def_', value: 6.6 },
        { key: 'atk_', value: 5.3 },
      ]));
      richArtifacts.push(p5(`c_${sIdx}_a`, 'circlet', setKey, 'critRate_', [
        { key: 'critDMG_', value: 21.0 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'atk_', value: 10.5 },
        { key: 'hp_', value: 5.3 },
      ]));
      richArtifacts.push(p5(`c_${sIdx}_b`, 'circlet', setKey, 'critDMG_', [
        { key: 'critRate_', value: 10.5 },
        { key: 'atk_', value: 10.5 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'hp_', value: 5.3 },
      ]));
      richArtifacts.push(p5(`c_${sIdx}_c`, 'circlet', setKey, 'eleMas', [
        { key: 'enerRech_', value: 16.5 },
        { key: 'critRate_', value: 7.0 },
        { key: 'atk_', value: 10.5 },
        { key: 'hp_', value: 5.3 },
      ]));
    }
    // Superior off-set Pyro goblet should replace on-set goblet as the 1 off-piece in 4pc Emblem
    richArtifacts.push(
      p5('off_pyro_gob', 'goblet', 'Gladiator', 'pyro_dmg_', [
        { key: 'critRate_', value: 10.5 },
        { key: 'critDMG_', value: 21.0 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'eleMas', value: 21 },
      ]),
    );

    const beamRes = await optimizeTeamArtifacts({
      team: [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Nahida' },
        { characterId: 'Furina' },
      ],
      rawArtifacts: richArtifacts,
      config: { objective: 'balanced', maxCandidatesPerSlot: 8, timeBudgetMs: 3000 },
    });

    expect(beamRes.searchMetadata.mode).toBe('beam_coordinate');
    expect(beamRes.searchMetadata.evaluatedCount).toBeGreaterThan(10);
    const seenIds = new Set<string>();
    for (const alloc of Object.values(beamRes.recommended.allocations)) {
      for (const piece of Object.values(alloc.slots)) {
        if (!piece) continue;
        expect(seenIds.has(piece.instanceId)).toBe(false);
        seenIds.add(piece.instanceId);
      }
    }

    // Duplicate Traveler configuration short-circuits cleanly without running full search
    const dupRes = await optimizeTeamArtifacts({
      team: [
        { characterId: 'TravelerAnemo' },
        { characterId: 'TravelerGeo' },
        { characterId: 'Bennett' },
        { characterId: 'Xiangling' },
      ],
      rawArtifacts: [],
    });
    expect(dupRes.snapshot.hasBlockingErrors).toBe(true);
    expect(dupRes.searchMetadata.evaluatedCount).toBe(0);
    expect(dupRes.recommended.id).toBe('blocked');
  });
});
