import type { ArtifactPiece, ArtifactSlot, SavedTeamPreset } from '../types/genshin';
import type {
  CharacterArtifactAllocation,
  TeamBuildEvaluationResponse,
  TeamOptimizationRequest,
  TeamOptimizationResponse,
} from '../types/team-optimizer';
import type { JointOptimizationProgress } from '../engines/joint-artifact-optimizer';
import type {
  WeaponCoOptimizationProgress,
  WeaponCoOptimizationRequest,
  WeaponCoOptimizationResponse,
} from '../engines/weapon-co-optimizer';
import type { UnifiedProgressionRoiResponse } from '../engines/unified-progression-roi';
import {
  computeInventoryInstanceIds,
  normalizeArtifactSetKey,
  normalizeCharacterLocation,
} from '../engines/artifact-inventory';
import {
  dispatchCoOptimizeWeapons,
  dispatchEvaluateProgressionRoi,
  dispatchEvaluateTeamBuild,
  dispatchOptimizeTeamArtifacts,
  type SolverDispatchOptions,
} from './solver-dispatcher';
import {
  createSafetySnapshot,
  getSavedArtifacts,
  getSavedProfiles,
  getSavedTeams,
  getSavedWeapons,
  rollbackToBackup,
  saveArtifacts,
  saveTeams,
} from './storage';

export const OPTIMIZER_APPLY_BACKUP_KEY = 'celestia_backup_pre_optimizer_apply';

export interface OptimizerApplyDiffItem {
  instanceId: string;
  setKey: string;
  slotKey: ArtifactSlot;
  mainStatKey: string;
  previousLocation: string;
  newLocation: string;
}

export interface OptimizerApplyTransactionResult {
  ok: boolean;
  movedCount: number;
  rolledBack: boolean;
  error?: string;
}

export function buildOptimizerRequestFromAccount(
  team: TeamOptimizationRequest['team'],
  options?: {
    scenario?: TeamOptimizationRequest['scenario'];
    config?: TeamOptimizationRequest['config'];
  },
): TeamOptimizationRequest {
  return {
    team,
    rawArtifacts: getSavedArtifacts(),
    profiles: getSavedProfiles(),
    ownedWeapons: getSavedWeapons(),
    scenario: options?.scenario,
    config: options?.config,
  };
}

export async function runTeamEvaluationClient(
  request: TeamOptimizationRequest,
  options?: SolverDispatchOptions,
): Promise<TeamBuildEvaluationResponse> {
  return dispatchEvaluateTeamBuild(request, options);
}

export async function runTeamOptimizationClient(
  request: TeamOptimizationRequest,
  options?: SolverDispatchOptions<JointOptimizationProgress>,
): Promise<TeamOptimizationResponse> {
  return dispatchOptimizeTeamArtifacts(request, options);
}

export async function runWeaponCoOptimizationClient(
  request: WeaponCoOptimizationRequest,
  options?: SolverDispatchOptions<WeaponCoOptimizationProgress>,
): Promise<WeaponCoOptimizationResponse> {
  return dispatchCoOptimizeWeapons(request, options);
}

export async function runUnifiedProgressionRoiClient(
  request: TeamOptimizationRequest,
  roiOptions?: {
    dailyResin?: number;
    includeStrongboxRecycling?: boolean;
    stygianOutbreakActive?: boolean;
    includePullWhatIfs?: boolean;
  },
  options?: SolverDispatchOptions,
): Promise<UnifiedProgressionRoiResponse> {
  return dispatchEvaluateProgressionRoi(request, roiOptions, options);
}

export function findDuplicateAllocationInstanceIds(
  allocations: Record<string, CharacterArtifactAllocation>,
): string[] {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const alloc of Object.values(allocations)) {
    for (const slot of ['flower', 'plume', 'sands', 'goblet', 'circlet'] as ArtifactSlot[]) {
      const p = alloc.slots[slot];
      if (!p) continue;
      if (seen.has(p.instanceId)) {
        if (!duplicates.includes(p.instanceId)) {
          duplicates.push(p.instanceId);
        }
      } else {
        seen.add(p.instanceId);
      }
    }
  }
  return duplicates;
}

/**
 * Computes exact artifact location changes before committing an optimizer recommendation.
 */
export function computeApplyAllocationDiff(
  rawArtifacts: readonly ArtifactPiece[],
  allocations: Record<string, CharacterArtifactAllocation>,
): OptimizerApplyDiffItem[] {
  const targetOwnerByInstance = new Map<string, string>();
  const targetTeamIds = new Set<string>();
  const targetSlotOwnerKey = new Map<string, string>();

  for (const [charId, alloc] of Object.entries(allocations)) {
    const canonicalCharId = normalizeCharacterLocation(charId) ?? charId;
    targetTeamIds.add(canonicalCharId);
    for (const slot of ['flower', 'plume', 'sands', 'goblet', 'circlet'] as ArtifactSlot[]) {
      const p = alloc.slots[slot];
      if (!p) continue;
      if (!targetOwnerByInstance.has(p.instanceId)) {
        targetOwnerByInstance.set(p.instanceId, canonicalCharId);
      }
      targetSlotOwnerKey.set(`${canonicalCharId}::${slot}`, p.instanceId);
    }
  }

  const instanceIds = computeInventoryInstanceIds(rawArtifacts);
  const diffs: OptimizerApplyDiffItem[] = [];

  for (let i = 0; i < rawArtifacts.length; i++) {
    const piece = rawArtifacts[i];
    const id = instanceIds[i];
    if (!id) continue;

    const prevRawLoc = piece.location ?? '';
    const prevNormLoc = normalizeCharacterLocation(prevRawLoc) ?? '';
    let nextLoc = prevRawLoc;

    if (targetOwnerByInstance.has(id)) {
      const targetOwner = targetOwnerByInstance.get(id)!;
      if (prevNormLoc !== targetOwner) {
        nextLoc = targetOwner;
      }
    } else if (prevNormLoc && targetTeamIds.has(prevNormLoc)) {
      // Piece was previously equipped on one of the optimized team slots — unequip if replaced or cleared
      const keptId = targetSlotOwnerKey.get(`${prevNormLoc}::${piece.slotKey}`);
      if (keptId !== id) {
        nextLoc = '';
      }
    }

    if (nextLoc !== prevRawLoc) {
      diffs.push({
        instanceId: id,
        setKey: normalizeArtifactSetKey(piece.setKey) || piece.setKey || 'Unknown',
        slotKey: piece.slotKey,
        mainStatKey: piece.mainStatKey,
        previousLocation: prevRawLoc,
        newLocation: nextLoc,
      });
    }
  }

  return diffs;
}

/**
 * Atomically snapshots `celestia_backup_pre_optimizer_apply`, applies artifact
 * ownership updates across saved GOOD inventory, and rolls back automatically on failure.
 */
export function applyTeamOptimizerAllocationsTransaction(
  allocations: Record<string, CharacterArtifactAllocation>,
): OptimizerApplyTransactionResult {
  const duplicates = findDuplicateAllocationInstanceIds(allocations);
  if (duplicates.length > 0) {
    return {
      ok: false,
      movedCount: 0,
      rolledBack: false,
      error: `Duplicate artifact instanceId detected across team allocations: ${duplicates.join(', ')}`,
    };
  }

  const currentArtifacts = getSavedArtifacts();
  const diffs = computeApplyAllocationDiff(currentArtifacts, allocations);

  if (diffs.length === 0) {
    return { ok: true, movedCount: 0, rolledBack: false };
  }

  const snapshotOk = createSafetySnapshot(OPTIMIZER_APPLY_BACKUP_KEY);
  if (!snapshotOk) {
    return {
      ok: false,
      movedCount: 0,
      rolledBack: false,
      error: 'Unable to create pre-apply safety snapshot (storage quota exceeded or unavailable).',
    };
  }

  const diffByInstance = new Map(diffs.map((d) => [d.instanceId, d]));
  const instanceIds = computeInventoryInstanceIds(currentArtifacts);
  const updatedArtifacts = currentArtifacts.map((piece, idx) => {
    const id = instanceIds[idx];
    if (!id) return piece;
    const diff = diffByInstance.get(id);
    if (!diff) return piece;
    return {
      ...piece,
      location: diff.newLocation,
    };
  });

  const saved = saveArtifacts(updatedArtifacts);
  if (!saved) {
    const rolledBack = rollbackToBackup(OPTIMIZER_APPLY_BACKUP_KEY);
    return {
      ok: false,
      movedCount: 0,
      rolledBack,
      error: 'Failed to persist updated artifact locations; restored pre-apply backup.',
    };
  }

  return {
    ok: true,
    movedCount: diffs.length,
    rolledBack: false,
  };
}

export function rollbackLastTeamOptimizerApply(): boolean {
  const ok = rollbackToBackup(OPTIMIZER_APPLY_BACKUP_KEY);
  if (ok) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(OPTIMIZER_APPLY_BACKUP_KEY);
      }
    } catch {
      // ignore storage cleanup errors
    }
  }
  return ok;
}

export function loadSavedTeamPresets(): SavedTeamPreset[] {
  return getSavedTeams();
}

export function saveTeamPreset(preset: SavedTeamPreset): boolean {
  const current = getSavedTeams().filter((p) => p.id !== preset.id);
  return saveTeams([preset, ...current].slice(0, 20));
}

export function deleteTeamPreset(id: string): boolean {
  const next = getSavedTeams().filter((p) => p.id !== id);
  return saveTeams(next);
}
