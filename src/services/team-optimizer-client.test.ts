import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  applyTeamOptimizerAllocationsTransaction,
  computeApplyAllocationDiff,
  deleteTeamPreset,
  loadSavedTeamPresets,
  OPTIMIZER_APPLY_BACKUP_KEY,
  rollbackLastTeamOptimizerApply,
  saveTeamPreset,
} from './team-optimizer-client';
import { getSavedArtifacts, resetAccountData, saveArtifacts } from './storage';
import { indexArtifactInventory } from '../engines/artifact-inventory';

function art(id: string, location?: string) {
  return {
    id,
    slotKey: 'flower' as const,
    setKey: 'Emblem of Severed Fate',
    rarity: 5,
    level: 20,
    mainStatKey: 'hp',
    substats: [
      { key: 'critRate_' as const, value: 7.0 },
      { key: 'critDMG_' as const, value: 14.0 },
      { key: 'enerRech_' as const, value: 11.0 },
      { key: 'atk_' as const, value: 10.5 },
    ],
    location,
  };
}

describe('M13.9 Team Optimizer Client, Atomic Apply & Saved Teams', () => {
  let store: Record<string, string> = {};

  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k: string) => store[k] ?? null),
      setItem: vi.fn((k: string, v: string) => {
        store[k] = v;
      }),
      removeItem: vi.fn((k: string) => {
        delete store[k];
      }),
      clear: vi.fn(() => {
        store = {};
      }),
      key: vi.fn((idx: number) => Object.keys(store)[idx] ?? null),
      get length() {
        return Object.keys(store).length;
      },
    });
    resetAccountData('all_namespaces');
  });

  it('persists saved team presets and computes exact pre-apply diff + rollback', () => {
    const ok = saveTeamPreset({
      id: 'national_v1',
      name: 'Raiden National',
      characterIds: ['RaidenShogun', 'Xiangling', 'Xingqiu', 'Bennett'],
      objective: 'balanced',
      updatedAt: '2026-12-06T12:00:00Z',
    });
    expect(ok).toBe(true);
    expect(loadSavedTeamPresets()).toHaveLength(1);
    expect(loadSavedTeamPresets()[0].name).toBe('Raiden National');

    const p1 = art('a1', 'Xingqiu');
    const p2 = art('a2', '');
    saveArtifacts([p1, p2]);
    const inv = indexArtifactInventory([p1, p2]);

    const allocations = {
      Xiangling: {
        characterId: 'Xiangling',
        characterName: 'Xiangling',
        slots: { flower: inv.byInstanceId.a2 },
        active2pcSets: [],
        active4pcSets: [],
        swapCountFromCurrent: 1,
        borrowedFromTeammates: [],
      },
      Xingqiu: {
        characterId: 'Xingqiu',
        characterName: 'Xingqiu',
        slots: { flower: inv.byInstanceId.a1 },
        active2pcSets: [],
        active4pcSets: [],
        swapCountFromCurrent: 0,
        borrowedFromTeammates: [],
      },
    };

    const diffs = computeApplyAllocationDiff(getSavedArtifacts(), allocations);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({ instanceId: 'a2', previousLocation: '', newLocation: 'Xiangling' });

    const applied = applyTeamOptimizerAllocationsTransaction(allocations);
    expect(applied.ok).toBe(true);
    expect(applied.movedCount).toBe(1);
    expect(localStorage.getItem(OPTIMIZER_APPLY_BACKUP_KEY)).not.toBeNull();
    expect(getSavedArtifacts().find((p) => p.id === 'a2')?.location).toBe('Xiangling');

    expect(rollbackLastTeamOptimizerApply()).toBe(true);
    expect(getSavedArtifacts().find((p) => p.id === 'a2')?.location).toBe('');

    deleteTeamPreset('national_v1');
    expect(loadSavedTeamPresets()).toHaveLength(0);
  });

  it('aborts safely without mutating artifacts if safety snapshot creation fails', () => {
    saveArtifacts([art('a1', '')]);
    const inv = indexArtifactInventory([art('a1', '')]);
    const origSet = localStorage.setItem;
    localStorage.setItem = vi.fn((k: string, v: string) => {
      if (k === OPTIMIZER_APPLY_BACKUP_KEY) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return (origSet as (k: string, v: string) => void)(k, v);
    });
    const res = applyTeamOptimizerAllocationsTransaction({
      Xiangling: {
        characterId: 'Xiangling',
        characterName: 'Xiangling',
        slots: { flower: inv.byInstanceId.a1 },
        active2pcSets: [],
        active4pcSets: [],
        swapCountFromCurrent: 1,
        borrowedFromTeammates: [],
      },
    });
    expect(res.ok).toBe(false);
    expect(getSavedArtifacts()[0].location).toBe('');
  });

  it('rejects duplicate instanceId allocations before mutating storage or snapshots', () => {
    const p1 = art('dup1', '');
    saveArtifacts([p1]);
    const inv = indexArtifactInventory([p1]);
    const res = applyTeamOptimizerAllocationsTransaction({
      Xiangling: {
        characterId: 'Xiangling',
        characterName: 'Xiangling',
        slots: { flower: inv.byInstanceId.dup1 },
        active2pcSets: [],
        active4pcSets: [],
        swapCountFromCurrent: 1,
        borrowedFromTeammates: [],
      },
      Xingqiu: {
        characterId: 'Xingqiu',
        characterName: 'Xingqiu',
        slots: { flower: inv.byInstanceId.dup1 },
        active2pcSets: [],
        active4pcSets: [],
        swapCountFromCurrent: 1,
        borrowedFromTeammates: [],
      },
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Duplicate artifact instanceId');
    expect(localStorage.getItem(OPTIMIZER_APPLY_BACKUP_KEY)).toBeNull();
  });

  it('rolls back automatically if saveArtifacts fails mid-transaction and handles missing/corrupt backups', () => {
    expect(rollbackLastTeamOptimizerApply()).toBe(false);

    const a1 = art('rb_1', 'Xiangling');
    const a2 = art('rb_2', '');
    saveArtifacts([a1, a2]);
    const inv = indexArtifactInventory([a1, a2]);

    const origSet = localStorage.setItem;
    localStorage.setItem = vi.fn((k: string, v: string) => {
      if (k === 'celestia_v2_raw_artifacts') {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return (origSet as (k: string, v: string) => void)(k, v);
    });

    const failedTx = applyTeamOptimizerAllocationsTransaction({
      Xiangling: {
        characterId: 'Xiangling',
        characterName: 'Xiangling',
        slots: { flower: inv.byInstanceId.rb_2 },
        active2pcSets: [],
        active4pcSets: [],
        swapCountFromCurrent: 1,
        borrowedFromTeammates: [],
      },
    });
    localStorage.setItem = origSet;
    expect(failedTx.ok).toBe(false);
    expect(failedTx.rolledBack).toBe(true);
    expect(getSavedArtifacts().find((p) => p.id === 'rb_1')?.location).toBe('Xiangling');

    localStorage.setItem(OPTIMIZER_APPLY_BACKUP_KEY, '{not-valid-json');
    expect(rollbackLastTeamOptimizerApply()).toBe(false);
  });

  it('normalizes alias locations, unequips emptied slots, and assigns matching hash IDs when piece.id is absent', () => {
    const noIdPiece = {
      slotKey: 'flower' as const,
      setKey: 'EmblemOfSeveredFate',
      rarity: 5,
      level: 20,
      mainStatKey: 'hp',
      substats: [
        { key: 'critRate_' as const, value: 7.0 },
        { key: 'critDMG_' as const, value: 14.0 },
        { key: 'enerRech_' as const, value: 11.0 },
        { key: 'atk_' as const, value: 10.5 },
      ],
      location: 'Kokomi',
    };
    saveArtifacts([noIdPiece]);
    const diffsEmpty = computeApplyAllocationDiff(getSavedArtifacts(), {
      SangonomiyaKokomi: {
        characterId: 'SangonomiyaKokomi',
        characterName: 'Sangonomiya Kokomi',
        slots: {},
        active2pcSets: [],
        active4pcSets: [],
        swapCountFromCurrent: 1,
        borrowedFromTeammates: [],
      },
    });
    expect(diffsEmpty).toHaveLength(1);
    expect(diffsEmpty[0].previousLocation).toBe('Kokomi');
    expect(diffsEmpty[0].newLocation).toBe('');
  });
});
