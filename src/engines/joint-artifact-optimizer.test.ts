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

  it('seeds beam_coordinate with a deterministic carry-first pass so supports do not starve the carry of contested ER/Emblem pieces', async () => {
    // Strictly canonical 8-roll and 9-roll +20 5-star substat profiles (0 validator rejections)
    const VALID_OK_8 = [
      { key: 'enerRech_', value: 11.0 }, // 2
      { key: 'hp_', value: 10.5 },       // 2
      { key: 'def_', value: 13.1 },      // 2
      { key: 'atk_', value: 10.5 },      // 2 => 8 rolls
    ];
    const VALID_OK_ER_MAIN_8 = [
      { key: 'eleMas', value: 42 },      // 2
      { key: 'hp_', value: 10.5 },       // 2
      { key: 'def_', value: 13.1 },      // 2
      { key: 'atk_', value: 10.5 },      // 2 => 8 rolls
    ];
    const VALID_CRIT_8 = [
      { key: 'critRate_', value: 7.0 },  // 2
      { key: 'critDMG_', value: 14.0 },  // 2
      { key: 'atk_', value: 10.5 },      // 2
      { key: 'hp_', value: 10.5 },       // 2 => 8 rolls
    ];
    const VALID_ER_8 = [
      { key: 'enerRech_', value: 16.5 }, // 3
      { key: 'hp_', value: 10.5 },       // 2
      { key: 'def_', value: 13.1 },      // 2
      { key: 'atk_', value: 5.3 },       // 1 => 8 rolls
    ];
    const VALID_EM_8 = [
      { key: 'eleMas', value: 63 },      // 3
      { key: 'hp_', value: 10.5 },       // 2
      { key: 'def_', value: 13.1 },      // 2
      { key: 'atk_', value: 5.3 },       // 1 => 8 rolls
    ];

    // Supports placed BEFORE primary carry (Xiangling) in team order, sharing Emblem ER/Crit pool
    const contestedArtifacts = [
      // Single contested 9-roll god-roll Emblem ER Sands & Crit Rate Circlet in inventory
      p5('contested_er_sands', 'sands', 'Emblem of Severed Fate', 'enerRech_', [
        { key: 'critRate_', value: 10.5 }, // 3
        { key: 'critDMG_', value: 21.0 },  // 3
        { key: 'atk_', value: 10.5 },      // 2
        { key: 'eleMas', value: 21 },      // 1 => 9 rolls
      ]),
      p5('contested_cr_circlet', 'circlet', 'Emblem of Severed Fate', 'critRate_', [
        { key: 'critDMG_', value: 21.0 },  // 3
        { key: 'enerRech_', value: 11.0 }, // 2
        { key: 'atk_', value: 10.5 },      // 2
        { key: 'hp_', value: 5.3 },        // 1 => 8 rolls
      ]),

      // Xingqiu (sub-DPS, index 0) — also wants Emblem ER/Crit
      p5('xq_f', 'flower', 'Emblem of Severed Fate', 'hp', VALID_OK_8, 'Xingqiu'),
      p5('xq_p', 'plume', 'Emblem of Severed Fate', 'atk', VALID_OK_8, 'Xingqiu'),
      p5('xq_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', VALID_OK_ER_MAIN_8, 'Xingqiu'),
      p5('xq_g', 'goblet', 'Emblem of Severed Fate', 'hydro_dmg_', VALID_OK_8, 'Xingqiu'),
      p5('xq_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', VALID_OK_8, 'Xingqiu'),

      // Bennett (Pyro battery, index 1)
      p5('bn_f', 'flower', 'Noblesse Oblige', 'hp', VALID_OK_8, 'Bennett'),
      p5('bn_p', 'plume', 'Noblesse Oblige', 'atk', VALID_OK_8, 'Bennett'),
      p5('bn_s', 'sands', 'Noblesse Oblige', 'enerRech_', VALID_OK_ER_MAIN_8, 'Bennett'),
      p5('bn_g', 'goblet', 'Noblesse Oblige', 'hp_', VALID_OK_8, 'Bennett'),
      p5('bn_c', 'circlet', 'Noblesse Oblige', 'heal_', VALID_OK_8, 'Bennett'),

      // Furina (support, index 2) — equip baseline pieces so she is not naked in baseline
      p5('fr_f', 'flower', 'Golden Troupe', 'hp', VALID_OK_8, 'Furina'),
      p5('fr_p', 'plume', 'Golden Troupe', 'atk', VALID_OK_8, 'Furina'),
      p5('fr_s', 'sands', 'Golden Troupe', 'enerRech_', VALID_OK_ER_MAIN_8, 'Furina'),
      p5('fr_g', 'goblet', 'Golden Troupe', 'hydro_dmg_', VALID_OK_8, 'Furina'),
      p5('fr_c', 'circlet', 'Golden Troupe', 'critRate_', VALID_OK_8, 'Furina'),

      // Xiangling (primary carry, LAST in team order: index 3)
      p5('xl_f', 'flower', 'Emblem of Severed Fate', 'hp', VALID_OK_8, 'Xiangling'),
      p5('xl_p', 'plume', 'Emblem of Severed Fate', 'atk', VALID_OK_8, 'Xiangling'),
      p5('xl_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', VALID_OK_ER_MAIN_8, 'Xiangling'),
      p5('xl_g', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', VALID_OK_8, 'Xiangling'),
      p5('xl_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', VALID_OK_8, 'Xiangling'),
    ];

    // Multi-archetype pool across 7 sets (same shape that triggers beam_coordinate) keeping contested_er_sands &
    // contested_cr_circlet as the strongest Emblem ER/CR upgrades without a strictly stronger EM+22%-ER substitute
    const extraSets = [
      'Emblem of Severed Fate',
      'Crimson Witch of Flames',
      'Deepwood Memories',
      'Gilded Dreams',
      'Noblesse Oblige',
      'Golden Troupe',
      'Tenacity of the Millelith',
    ];
    for (let i = 0; i < extraSets.length; i++) {
      const sk = extraSets[i];
      const gobMain = i <= 1 ? 'pyro_dmg_' : i <= 3 ? 'dendro_dmg_' : 'hydro_dmg_';
      contestedArtifacts.push(p5(`xf_${i}_c`, 'flower', sk, 'hp', VALID_CRIT_8));
      contestedArtifacts.push(p5(`xf_${i}_e`, 'flower', sk, 'hp', VALID_ER_8));
      contestedArtifacts.push(p5(`xf_${i}_m`, 'flower', sk, 'hp', VALID_EM_8));
      contestedArtifacts.push(p5(`xp_${i}_c`, 'plume', sk, 'atk', VALID_CRIT_8));
      contestedArtifacts.push(p5(`xp_${i}_e`, 'plume', sk, 'atk', VALID_ER_8));
      contestedArtifacts.push(p5(`xp_${i}_m`, 'plume', sk, 'atk', VALID_EM_8));
      contestedArtifacts.push(p5(`xs_${i}_a`, 'sands', sk, 'atk_', VALID_CRIT_8));
      contestedArtifacts.push(p5(`xs_${i}_m`, 'sands', sk, 'eleMas', VALID_EM_8));
      contestedArtifacts.push(p5(`xs_${i}_h`, 'sands', sk, 'hp_', VALID_ER_8));
      if (i > 0) {
        contestedArtifacts.push(p5(`xs_${i}_e`, 'sands', sk, 'enerRech_', VALID_OK_ER_MAIN_8));
      }
      contestedArtifacts.push(p5(`xg_${i}_d`, 'goblet', sk, gobMain, VALID_CRIT_8));
      contestedArtifacts.push(p5(`xg_${i}_m`, 'goblet', sk, 'eleMas', VALID_EM_8));
      contestedArtifacts.push(p5(`xg_${i}_h`, 'goblet', sk, 'hp_', VALID_ER_8));
      contestedArtifacts.push(p5(`xc_${i}_d`, 'circlet', sk, 'critDMG_', VALID_CRIT_8));
      contestedArtifacts.push(p5(`xc_${i}_m`, 'circlet', sk, 'eleMas', VALID_EM_8));
    }

    const teamInput = [
      { characterId: 'Xingqiu', weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 } },
      { characterId: 'Bennett', weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 } },
      { characterId: 'Furina' },
      { characterId: 'Xiangling', weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 } },
    ];

    const run1 = await optimizeTeamArtifacts({
      team: teamInput,
      rawArtifacts: contestedArtifacts,
      config: { objective: 'balanced', maxCandidatesPerSlot: 8, timeBudgetMs: 3000 },
    });
    const run2 = await optimizeTeamArtifacts({
      team: teamInput,
      rawArtifacts: contestedArtifacts,
      config: { objective: 'balanced', maxCandidatesPerSlot: 8, timeBudgetMs: 3000 },
    });
    expect(run1.searchMetadata.mode).toBe('beam_coordinate');
    expect(run1.recommended.evaluation.practicalDps).toBeGreaterThan(run1.baseline.practicalDps);

    // Zero duplicate instanceIds invariant across all 4 characters
    const usedIds = new Set<string>();
    for (const alloc of Object.values(run1.recommended.allocations)) {
      for (const piece of Object.values(alloc.slots)) {
        if (!piece) continue;
        expect(usedIds.has(piece.instanceId)).toBe(false);
        usedIds.add(piece.instanceId);
      }
    }

    // Carry (Xiangling) must NOT be starved of contested ER/Emblem upgrade pieces despite being listed last
    const xlSlots = run1.recommended.allocations.Xiangling.slots;
    const carryGotContestedPiece =
      xlSlots.sands?.instanceId === 'contested_er_sands' ||
      xlSlots.circlet?.instanceId === 'contested_cr_circlet';
    expect(carryGotContestedPiece).toBe(true);

    // Exact determinism across repeated runs
    expect(run2.recommended.evaluation.practicalDps).toBe(run1.recommended.evaluation.practicalDps);
    expect(
      Object.fromEntries(
        Object.entries(run2.recommended.allocations).map(([cid, alloc]) => [
          cid,
          Object.fromEntries(Object.entries(alloc.slots).map(([s, p]) => [s, p?.instanceId ?? null])),
        ]),
      ),
    ).toEqual(
      Object.fromEntries(
        Object.entries(run1.recommended.allocations).map(([cid, alloc]) => [
          cid,
          Object.fromEntries(Object.entries(alloc.slots).map(([s, p]) => [s, p?.instanceId ?? null])),
        ]),
      ),
    );
  });
});
