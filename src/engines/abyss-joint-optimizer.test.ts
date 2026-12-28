import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { ArtifactPiece, OwnedCharacterProfile, OwnedWeapon } from '../types/genshin';
import {
  applyTeamOptimizerAllocationsTransaction,
  computeApplyAllocationDiff,
  findDuplicateAllocationInstanceIds,
  OPTIMIZER_APPLY_BACKUP_KEY,
  rollbackLastTeamOptimizerApply,
} from '../services/team-optimizer-client';
import { getSavedArtifacts, saveArtifacts } from '../services/storage';
import { optimizeAbyssDualArtifacts } from './abyss-joint-optimizer';
import { indexArtifactInventory } from './artifact-inventory';

const FIXED_CTX = { evaluatedAt: '2026-12-25' };

function make5Star(
  id: string,
  slotKey: ArtifactPiece['slotKey'],
  setKey: string,
  mainStatKey: string,
  location: string,
  tier: 'god' | 'good' | 'ok' = 'good',
): ArtifactPiece {
  // Canonical unambiguous +20 5-star roll budgets (strictly 8 or 9 rolls per artifact-validator.ts)
  const subs =
    tier === 'god'
      ? // Strictly 9 rolls: 3×CR(10.5)/ATK(15.8) + 3×CD(21.0)/EM(63) + 2×ER(11.0)/EM(42) + 1×HP%(5.3)
        [
          { key: mainStatKey === 'critRate_' ? 'atk_' : 'critRate_', value: mainStatKey === 'critRate_' ? 15.8 : 10.5 },
          { key: mainStatKey === 'critDMG_' ? 'eleMas' : 'critDMG_', value: mainStatKey === 'critDMG_' ? 63 : 21.0 },
          { key: mainStatKey === 'enerRech_' ? 'eleMas' : 'enerRech_', value: mainStatKey === 'enerRech_' ? 42 : 11.0 },
          { key: mainStatKey === 'hp_' ? 'atk_' : 'hp_', value: 5.3 },
        ]
      : tier === 'good'
        ? // Strictly 8 rolls: 2×CR(7.0)/ATK(10.5) + 3×CD(21.0)/EM(63) + 2×ER(11.0)/EM(42) + 1×HP%(5.3)
          [
            { key: mainStatKey === 'critRate_' ? 'atk_' : 'critRate_', value: mainStatKey === 'critRate_' ? 10.5 : 7.0 },
            { key: mainStatKey === 'critDMG_' ? 'eleMas' : 'critDMG_', value: mainStatKey === 'critDMG_' ? 63 : 21.0 },
            { key: mainStatKey === 'enerRech_' ? 'eleMas' : 'enerRech_', value: mainStatKey === 'enerRech_' ? 42 : 11.0 },
            { key: mainStatKey === 'hp_' ? 'atk_' : 'hp_', value: 5.3 },
          ]
        : // Strictly 8 rolls (valid copium piece)
          [
            { key: mainStatKey === 'enerRech_' ? 'eleMas' : 'enerRech_', value: mainStatKey === 'enerRech_' ? 42 : 10.4 },
            { key: mainStatKey === 'atk_' ? 'eleMas' : 'atk_', value: mainStatKey === 'atk_' ? 40 : 9.9 },
            { key: mainStatKey === 'def_' ? 'hp' : 'def_', value: mainStatKey === 'def_' ? 508 : 12.4 },
            { key: mainStatKey === 'hp_' ? 'def' : 'hp_', value: mainStatKey === 'hp_' ? 42 : 9.9 },
          ];
  return {
    id,
    slotKey,
    setKey,
    rarity: 5,
    level: 20,
    mainStatKey: mainStatKey as ArtifactPiece['mainStatKey'],
    substats: subs as ArtifactPiece['substats'],
    location,
  };
}

function buildContestedAccount() {
  const half1Ids: [string, string, string, string] = [
    'Xiangling',
    'Bennett',
    'KaedeharaKazuha',
    'Tartaglia',
  ];
  const half2Ids: [string, string, string, string] = [
    'Xingqiu',
    'Yelan',
    'RaidenShogun',
    'Zhongli',
  ];

  // Single god-roll Emblem ER Sands & god-roll Emblem Crit Circlet contested between Half 1 (Xiangling) and Half 2 (Raiden/Xingqiu/Yelan)
  const artifacts: ArtifactPiece[] = [
    // Shared contested god pieces (unequipped in bag so both halves want them equally!)
    make5Star('contested_emblem_sands', 'sands', 'Emblem of Severed Fate', 'enerRech_', '', 'god'),
    make5Star('contested_emblem_circlet', 'circlet', 'Emblem of Severed Fate', 'critRate_', '', 'god'),
    make5Star('contested_pyro_goblet', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', '', 'god'),

    // Xiangling (Half 1) baseline Emblem pieces (weaker sands/circlet)
    make5Star('xl_f', 'flower', 'Emblem of Severed Fate', 'hp', 'Xiangling', 'good'),
    make5Star('xl_p', 'plume', 'Emblem of Severed Fate', 'atk', 'Xiangling', 'good'),
    make5Star('xl_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'Xiangling', 'ok'),
    make5Star('xl_g', 'goblet', 'Emblem of Severed Fate', 'pyro_dmg_', 'Xiangling', 'ok'),
    make5Star('xl_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'Xiangling', 'ok'),

    // Bennett (Half 1)
    make5Star('bn_f', 'flower', 'Noblesse Oblige', 'hp', 'Bennett', 'ok'),
    make5Star('bn_p', 'plume', 'Noblesse Oblige', 'atk', 'Bennett', 'ok'),
    make5Star('bn_s', 'sands', 'Noblesse Oblige', 'enerRech_', 'Bennett', 'good'),
    make5Star('bn_g', 'goblet', 'Noblesse Oblige', 'hp_', 'Bennett', 'ok'),
    make5Star('bn_c', 'circlet', 'Noblesse Oblige', 'heal_', 'Bennett', 'ok'),

    // Kazuha (Half 1)
    make5Star('kz_f', 'flower', 'Viridescent Venerer', 'hp', 'KaedeharaKazuha', 'ok'),
    make5Star('kz_p', 'plume', 'Viridescent Venerer', 'atk', 'KaedeharaKazuha', 'ok'),
    make5Star('kz_s', 'sands', 'Viridescent Venerer', 'eleMas', 'KaedeharaKazuha', 'good'),
    make5Star('kz_g', 'goblet', 'Viridescent Venerer', 'eleMas', 'KaedeharaKazuha', 'good'),
    make5Star('kz_c', 'circlet', 'Viridescent Venerer', 'eleMas', 'KaedeharaKazuha', 'good'),

    // Tartaglia (Half 1)
    make5Star('ch_f', 'flower', "Gladiator's Finale", 'hp', 'Tartaglia', 'good'),
    make5Star('ch_p', 'plume', "Gladiator's Finale", 'atk', 'Tartaglia', 'good'),
    make5Star('ch_s', 'sands', "Gladiator's Finale", 'atk_', 'Tartaglia', 'good'),
    make5Star('ch_g', 'goblet', "Gladiator's Finale", 'hydro_dmg_', 'Tartaglia', 'good'),
    make5Star('ch_c', 'circlet', "Gladiator's Finale", 'critDMG_', 'Tartaglia', 'good'),

    // Raiden (Half 2) baseline Emblem pieces (weaker sands/circlet)
    make5Star('rd_f', 'flower', 'Emblem of Severed Fate', 'hp', 'RaidenShogun', 'good'),
    make5Star('rd_p', 'plume', 'Emblem of Severed Fate', 'atk', 'RaidenShogun', 'good'),
    make5Star('rd_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'RaidenShogun', 'ok'),
    make5Star('rd_g', 'goblet', 'Emblem of Severed Fate', 'electro_dmg_', 'RaidenShogun', 'good'),
    make5Star('rd_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'RaidenShogun', 'ok'),

    // Xingqiu (Half 2)
    make5Star('xq_f', 'flower', 'Emblem of Severed Fate', 'hp', 'Xingqiu', 'good'),
    make5Star('xq_p', 'plume', 'Emblem of Severed Fate', 'atk', 'Xingqiu', 'good'),
    make5Star('xq_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'Xingqiu', 'ok'),
    make5Star('xq_g', 'goblet', 'Emblem of Severed Fate', 'hydro_dmg_', 'Xingqiu', 'good'),
    make5Star('xq_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'Xingqiu', 'ok'),

    // Yelan (Half 2)
    make5Star('yl_f', 'flower', 'Emblem of Severed Fate', 'hp', 'Yelan', 'good'),
    make5Star('yl_p', 'plume', 'Emblem of Severed Fate', 'atk', 'Yelan', 'good'),
    make5Star('yl_s', 'sands', 'Emblem of Severed Fate', 'enerRech_', 'Yelan', 'ok'),
    make5Star('yl_g', 'goblet', 'Emblem of Severed Fate', 'hydro_dmg_', 'Yelan', 'good'),
    make5Star('yl_c', 'circlet', 'Emblem of Severed Fate', 'critRate_', 'Yelan', 'ok'),

    // Zhongli (Half 2)
    make5Star('zl_f', 'flower', 'Tenacity of the Millelith', 'hp', 'Zhongli', 'ok'),
    make5Star('zl_p', 'plume', 'Tenacity of the Millelith', 'atk', 'Zhongli', 'ok'),
    make5Star('zl_s', 'sands', 'Tenacity of the Millelith', 'hp_', 'Zhongli', 'ok'),
    make5Star('zl_g', 'goblet', 'Tenacity of the Millelith', 'hp_', 'Zhongli', 'ok'),
    make5Star('zl_c', 'circlet', 'Tenacity of the Millelith', 'hp_', 'Zhongli', 'ok'),
  ];

  const profiles: Record<string, OwnedCharacterProfile> = {
    Xiangling: {
      id: 'Xiangling',
      level: 90,
      constellation: 4,
      weapon: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 },
    },
    Bennett: {
      id: 'Bennett',
      level: 90,
      constellation: 1,
      weapon: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 },
    },
    KaedeharaKazuha: {
      id: 'KaedeharaKazuha',
      level: 90,
      constellation: 0,
      weapon: { key: 'IronSting', name: 'Iron Sting', level: 90, refinement: 1 },
    },
    Tartaglia: {
      id: 'Tartaglia',
      level: 90,
      constellation: 0,
      weapon: { key: 'PolarStar', name: 'Polar Star', level: 90, refinement: 1 },
    },
    Xingqiu: {
      id: 'Xingqiu',
      level: 90,
      constellation: 6,
      weapon: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 },
    },
    Yelan: {
      id: 'Yelan',
      level: 90,
      constellation: 0,
      weapon: { key: 'FavoniusWarbow', name: 'Favonius Warbow', level: 90, refinement: 5 },
    },
    RaidenShogun: {
      id: 'RaidenShogun',
      level: 90,
      constellation: 2,
      weapon: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 },
    },
    Zhongli: {
      id: 'Zhongli',
      level: 90,
      constellation: 0,
      weapon: { key: 'BlackTassel', name: 'Black Tassel', level: 90, refinement: 5 },
    },
  };

  // Single copy of TheCatch (shared by Xiangling & Raiden via profile -> conflict!) + free unmodeled Polearm
  const ownedWeapons: OwnedWeapon[] = [
    { id: 'w_catch_1', key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5, rarity: 4, location: 'Xiangling' },
    { id: 'w_halberd_free', key: 'Halberd', name: 'Halberd', level: 90, refinement: 5, rarity: 3, location: '' },
  ];

  return { half1Ids, half2Ids, artifacts, profiles, ownedWeapons };
}

describe('Phase 4B Abyss Floor 12 8-Character Joint Optimizer', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    const storageMock: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key: string) => store.get(key) ?? null,
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      removeItem: (key: string) => {
        store.delete(key);
      },
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
    };
    vi.stubGlobal('localStorage', storageMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves contested Emblem Sands & Circlet with zero duplicate instanceIds across 40 slots and exact contested cost delta', async () => {
    const acc = buildContestedAccount();
    const invCheck = indexArtifactInventory(acc.artifacts);
    expect(invCheck.issues).toEqual([]);
    const res = await optimizeAbyssDualArtifacts({
      half1Ids: acc.half1Ids,
      half2Ids: acc.half2Ids,
      rawArtifacts: acc.artifacts,
      profiles: acc.profiles,
      ownedWeapons: acc.ownedWeapons,
      priority: 'balanced',
      executionContext: FIXED_CTX,
    });

    expect(res.hasBlockingErrors).toBe(false);
    expect(res.blockingErrors).toEqual([]);
    expect(res.proposalStatus).toBe('simulated_proposal');
    expect(res.reliability.status).toBe('qualified');
    expect(res.reliability.isActionable).toBe(false);
    expect(res.allPlans.map((p) => p.id).sort()).toEqual([
      'order_a_h1_first',
      'order_b_h2_first',
      'order_c_carry_first',
    ]);

    // Hard invariant: zero duplicates across all 8 chars (40 slots)
    expect(res.duplicateInstanceIds).toEqual([]);
    expect(findDuplicateAllocationInstanceIds(res.combinedAllocations)).toEqual([]);
    expect(Object.keys(res.combinedAllocations)).toHaveLength(8);

    for (const plan of res.allPlans) {
      expect(
        findDuplicateAllocationInstanceIds({
          ...plan.half1Response.recommended.allocations,
          ...plan.half2Response.recommended.allocations,
        }),
      ).toEqual([]);
      expect(plan.combinedContestedCostDps).toBe(
        Math.round(plan.combinedPracticalDps - res.independentIdeal.combinedPracticalDps),
      );
    }

    expect(res.recommended!.contestedPieces.length).toBeGreaterThanOrEqual(1);
    const contestedIds = res.recommended!.contestedPieces.map((c) => c.instanceId);
    expect(
      contestedIds.includes('contested_emblem_sands') ||
        contestedIds.includes('contested_emblem_circlet'),
    ).toBe(true);
  });

  it('respects priority ordering across half1_first, half2_first, and balanced', async () => {
    const acc = buildContestedAccount();
    const [h1First, h2First, balanced] = await Promise.all([
      optimizeAbyssDualArtifacts({
        half1Ids: acc.half1Ids,
        half2Ids: acc.half2Ids,
        rawArtifacts: acc.artifacts,
        profiles: acc.profiles,
        ownedWeapons: acc.ownedWeapons,
        priority: 'half1_first',
        executionContext: FIXED_CTX,
      }),
      optimizeAbyssDualArtifacts({
        half1Ids: acc.half1Ids,
        half2Ids: acc.half2Ids,
        rawArtifacts: acc.artifacts,
        profiles: acc.profiles,
        ownedWeapons: acc.ownedWeapons,
        priority: 'half2_first',
        executionContext: FIXED_CTX,
      }),
      optimizeAbyssDualArtifacts({
        half1Ids: acc.half1Ids,
        half2Ids: acc.half2Ids,
        rawArtifacts: acc.artifacts,
        profiles: acc.profiles,
        ownedWeapons: acc.ownedWeapons,
        priority: 'balanced',
        executionContext: FIXED_CTX,
      }),
    ]);

    expect(h1First.recommended!.half1PracticalDps).toBeGreaterThanOrEqual(
      h2First.recommended!.half1PracticalDps,
    );
    expect(h2First.recommended!.half2PracticalDps).toBeGreaterThanOrEqual(
      h1First.recommended!.half2PracticalDps,
    );
    expect(balanced.priority).toBe('balanced');
    expect(findDuplicateAllocationInstanceIds(balanced.combinedAllocations)).toEqual([]);
  });

  it('rejects duplicate characters and dual-Traveler pairs across or within halves', async () => {
    const dupCross = await optimizeAbyssDualArtifacts({
      half1Ids: ['Xiangling', 'Bennett', 'KaedeharaKazuha', 'Tartaglia'],
      half2Ids: ['Xiangling', 'Xingqiu', 'Yelan', 'Zhongli'],
      rawArtifacts: [],
      executionContext: FIXED_CTX,
    });
    expect(dupCross.hasBlockingErrors).toBe(true);
    expect(dupCross.blockingErrors.join(' ')).toMatch(/Duplicate character.*Xiangling/i);

    const dualTravelerCross = await optimizeAbyssDualArtifacts({
      half1Ids: ['TravelerDendro', 'Nahida', 'Xingqiu', 'KukiShinobu'],
      half2Ids: ['TravelerPyro', 'Bennett', 'KaedeharaKazuha', 'Mavuika'],
      rawArtifacts: [],
      executionContext: FIXED_CTX,
    });
    expect(dualTravelerCross.hasBlockingErrors).toBe(true);
    expect(dualTravelerCross.blockingErrors.join(' ')).toMatch(/Traveler/i);

    const dualTravelerSame = await optimizeAbyssDualArtifacts({
      half1Ids: ['TravelerAnemo', 'TravelerGeo', 'Bennett', 'Xiangling'],
      half2Ids: ['Neuvillette', 'Furina', 'KaedeharaKazuha', 'Xilonen'],
      rawArtifacts: [],
      executionContext: FIXED_CTX,
    });
    expect(dualTravelerSame.hasBlockingErrors).toBe(true);
    expect(dualTravelerSame.blockingErrors.join(' ')).toMatch(/Traveler/i);

    const dualTravelerCryoCross = await optimizeAbyssDualArtifacts({
      half1Ids: ['TravelerCryo', 'Fischl', 'KaedeharaKazuha', 'Diona'],
      half2Ids: ['TravelerPyro', 'Bennett', 'Xingqiu', 'Mavuika'],
      rawArtifacts: [],
      executionContext: FIXED_CTX,
    });
    expect(dualTravelerCryoCross.hasBlockingErrors).toBe(true);
    expect(dualTravelerCryoCross.blockingErrors.join(' ')).toMatch(/TravelerCryo.*TravelerPyro/i);
  });

  it('detects cross-half weapon conflicts and suggests a free alternative flagged Base Stats Only when unmodeled', async () => {
    const acc = buildContestedAccount();
    const invCheck = indexArtifactInventory(acc.artifacts);
    expect(invCheck.issues).toEqual([]);
    const res = await optimizeAbyssDualArtifacts({
      half1Ids: acc.half1Ids,
      half2Ids: acc.half2Ids,
      rawArtifacts: acc.artifacts,
      profiles: acc.profiles,
      ownedWeapons: acc.ownedWeapons,
      priority: 'balanced',
      executionContext: FIXED_CTX,
    });

    expect(res.weaponConflicts.length).toBeGreaterThanOrEqual(1);
    const catchConflict = res.weaponConflicts.find((wc) => wc.weaponKey === 'TheCatch');
    expect(catchConflict).toBeDefined();
    expect(catchConflict!.half1CharacterId).toBe('Xiangling');
    expect(catchConflict!.half2CharacterId).toBe('RaidenShogun');
    expect(catchConflict!.suggestedAlternative).not.toBeNull();
    expect(catchConflict!.suggestedAlternative!.weaponKey).toBe('Halberd');
    expect(catchConflict!.suggestedAlternative!.passiveStatusLabel).toBe('Base Stats Only');
  });

  it('applies 8-character reassignment atomically and rolls back all 40 slots identically', async () => {
    const acc = buildContestedAccount();
    saveArtifacts(acc.artifacts);
    const beforeSnapshot = getSavedArtifacts();

    const res = await optimizeAbyssDualArtifacts({
      half1Ids: acc.half1Ids,
      half2Ids: acc.half2Ids,
      rawArtifacts: beforeSnapshot,
      profiles: acc.profiles,
      ownedWeapons: acc.ownedWeapons,
      priority: 'balanced',
      executionContext: FIXED_CTX,
    });

    const diffs = computeApplyAllocationDiff(beforeSnapshot, res.combinedAllocations);
    expect(diffs.length).toBeGreaterThan(0);

    const tx = applyTeamOptimizerAllocationsTransaction(res.combinedAllocations);
    expect(tx.ok).toBe(true);
    expect(tx.movedCount).toBe(diffs.length);
    expect(localStorage.getItem(OPTIMIZER_APPLY_BACKUP_KEY)).not.toBeNull();

    const afterApply = getSavedArtifacts();
    expect(afterApply).not.toEqual(beforeSnapshot);

    const rolledBack = rollbackLastTeamOptimizerApply();
    expect(rolledBack).toBe(true);
    expect(getSavedArtifacts()).toEqual(beforeSnapshot);
  });

  it('is strictly deterministic across repeated runs with identical inputs', async () => {
    const acc = buildContestedAccount();
    const run1 = await optimizeAbyssDualArtifacts({
      half1Ids: acc.half1Ids,
      half2Ids: acc.half2Ids,
      rawArtifacts: acc.artifacts,
      profiles: acc.profiles,
      ownedWeapons: acc.ownedWeapons,
      priority: 'balanced',
      executionContext: FIXED_CTX,
    });
    const run2 = await optimizeAbyssDualArtifacts({
      half1Ids: acc.half1Ids,
      half2Ids: acc.half2Ids,
      rawArtifacts: acc.artifacts,
      profiles: acc.profiles,
      ownedWeapons: acc.ownedWeapons,
      priority: 'balanced',
      executionContext: FIXED_CTX,
    });

    expect(run2.recommended!.id).toBe(run1.recommended!.id);
    expect(run2.recommended!.combinedPracticalDps).toBe(run1.recommended!.combinedPracticalDps);
    expect(run2.recommended!.contestedPieces).toEqual(run1.recommended!.contestedPieces);
    for (const charId of [...acc.half1Ids, ...acc.half2Ids]) {
      const s1 = Object.fromEntries(
        Object.entries(run1.combinedAllocations[charId].slots).map(([k, v]) => [k, v?.instanceId ?? null]),
      );
      const s2 = Object.fromEntries(
        Object.entries(run2.combinedAllocations[charId].slots).map(([k, v]) => [k, v?.instanceId ?? null]),
      );
      expect(s2).toEqual(s1);
    }
  });
});
