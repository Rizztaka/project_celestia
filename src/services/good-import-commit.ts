import type { OwnedCharacterProfile, OwnedWeapon } from '../types/genshin';
import type { AppError } from '../types/errors';
import { createAppError, mapStorageErrorToAppError } from './error-service';
import { recordDiagnostic } from './diagnostics';
import {
  mergeArtifacts,
  mergeRosterProfiles,
  mergeWeapons,
  type GOODMapResult,
} from './good-parser';
import {
  createSafetySnapshot,
  getLastStorageErrorInfo,
  getSavedArtifacts,
  getSavedProfiles,
  getSavedWeapons,
  rollbackToBackup,
  saveArtifactsResult,
  saveProfilesResult,
  saveWeaponsResult,
} from './storage';

export const PRE_GOOD_IMPORT_SNAPSHOT_KEY = 'celestia_backup_pre_good_import';

export interface GOODImportTransactionInput {
  existingProfiles: Record<string, OwnedCharacterProfile>;
  existingWeapons: OwnedWeapon[];
  parsedResult: GOODMapResult;
  overwriteAll: boolean;
  sourceName?: string;
  /** Optional custom pre-commit snapshot key (defaults to `PRE_GOOD_IMPORT_SNAPSHOT_KEY`). */
  snapshotKey?: string;
}

export type GOODImportTransactionResult =
  | {
      success: true;
      mergedProfiles: Record<string, OwnedCharacterProfile>;
      resolvedWeapons?: OwnedWeapon[];
      resolvedArtifacts: any[];
      message: string;
    }
  | {
      success: false;
      rolledBack: boolean;
      abortedOnSnapshot?: boolean;
      error: AppError;
    };

/**
 * Executes an atomic, rollback-safe GOOD JSON import across profiles, weapons, and artifacts.
 * Aborts before mutating live keys if pre-import snapshot creation fails (e.g. quota exceeded).
 */
export function applyGOODImportTransaction(
  input: GOODImportTransactionInput
): GOODImportTransactionResult {
  const {
    existingProfiles,
    existingWeapons,
    parsedResult,
    overwriteAll,
    sourceName,
    snapshotKey = PRE_GOOD_IMPORT_SNAPSHOT_KEY,
  } = input;
  const importedCount = Object.keys(parsedResult.profiles || {}).length;

  if (importedCount === 0) {
    const validationErr = createAppError('ERR_VALIDATION_INPUT', 'good-import', {
      userMessage: 'No valid canonical characters exist in this GOOD payload to import.',
    });
    recordDiagnostic(validationErr, 'import');
    return { success: false, rolledBack: false, error: validationErr };
  }

  // Create immutable safety snapshot before touching any live keys.
  const snapshotOk = createSafetySnapshot(snapshotKey);
  if (!snapshotOk) {
    const quotaErr = createAppError('ERR_STORAGE_QUOTA', 'good-import', {
      userMessage:
        'Could not create a pre-import safety snapshot because browser storage is full or restricted. No existing data was changed.',
      recoveryHint: 'Export your current backup first, free browser space, and retry.',
    });
    recordDiagnostic(quotaErr, 'storage');
    return {
      success: false,
      rolledBack: false,
      abortedOnSnapshot: true,
      error: quotaErr,
    };
  }

  const mergedProfiles = mergeRosterProfiles(
    existingProfiles,
    parsedResult.profiles,
    overwriteAll
  );

  let resolvedWeapons: OwnedWeapon[] | undefined = undefined;
  if (parsedResult.rawWeapons && parsedResult.rawWeapons.length > 0) {
    resolvedWeapons = mergeWeapons(existingWeapons, parsedResult.rawWeapons, overwriteAll);
  } else if (overwriteAll) {
    resolvedWeapons = [];
  }

  const existingArtifacts = getSavedArtifacts();
  const hasIncomingArtifacts = parsedResult.rawArtifacts && parsedResult.rawArtifacts.length > 0;
  const resolvedArtifacts =
    hasIncomingArtifacts || overwriteAll
      ? mergeArtifacts(existingArtifacts, parsedResult.rawArtifacts || [], overwriteAll)
      : existingArtifacts;

  // Persist profiles + roster atomically
  const profWrite = saveProfilesResult(mergedProfiles);
  if (!profWrite.ok) {
    rollbackToBackup(snapshotKey);
    const err = profWrite.error
      ? mapStorageErrorToAppError(profWrite.error, 'good-import')
      : createAppError('ERR_STORAGE_WRITE_FAILED', 'good-import');
    recordDiagnostic(err, 'storage');
    return { success: false, rolledBack: true, error: err };
  }

  if (resolvedWeapons !== undefined) {
    const wepWrite = saveWeaponsResult(resolvedWeapons);
    if (!wepWrite.ok) {
      rollbackToBackup(snapshotKey);
      const err = wepWrite.error
        ? mapStorageErrorToAppError(wepWrite.error, 'good-import')
        : createAppError('ERR_STORAGE_WRITE_FAILED', 'good-import');
      recordDiagnostic(err, 'storage');
      return { success: false, rolledBack: true, error: err };
    }
  }

  if (hasIncomingArtifacts || overwriteAll) {
    const artWrite = saveArtifactsResult(resolvedArtifacts);
    if (!artWrite.ok) {
      rollbackToBackup(snapshotKey);
      const storageErr = artWrite.error ?? getLastStorageErrorInfo() ?? undefined;
      const err = storageErr
        ? mapStorageErrorToAppError(storageErr, 'good-import')
        : createAppError('ERR_STORAGE_QUOTA', 'good-import', {
            userMessage:
              'Artifact inventory exceeded browser storage limits. All import changes were rolled back so existing data stayed intact.',
          });
      recordDiagnostic(err, 'storage');
      return { success: false, rolledBack: true, error: err };
    }
  }

  // Post-write verification
  const storedProfiles = getSavedProfiles();
  const allWritten = Object.keys(mergedProfiles).every((id) => storedProfiles[id] !== undefined);
  if (!allWritten) {
    rollbackToBackup(snapshotKey);
    const verifyErr = createAppError('ERR_STORAGE_WRITE_FAILED', 'good-import', {
      userMessage: 'Post-import verification failed. Rolled back cleanly to pre-import snapshot.',
    });
    recordDiagnostic(verifyErr, 'storage');
    return { success: false, rolledBack: true, error: verifyErr };
  }

  if (resolvedWeapons !== undefined && getSavedWeapons().length !== resolvedWeapons.length) {
    rollbackToBackup(snapshotKey);
    const verifyErr = createAppError('ERR_STORAGE_WRITE_FAILED', 'good-import', {
      userMessage: 'Post-import weapon count verification failed. Rolled back cleanly to pre-import snapshot.',
    });
    recordDiagnostic(verifyErr, 'storage');
    return { success: false, rolledBack: true, error: verifyErr };
  }

  const weaponCount = parsedResult.rawWeapons?.length ?? parsedResult.summary.importedWeapons;
  const artifactCount = parsedResult.rawArtifacts?.length ?? 0;
  const details = [
    `${importedCount} characters`,
    ...(weaponCount > 0 ? [`${weaponCount} weapons`] : []),
    ...(artifactCount > 0 ? [`${artifactCount} artifacts`] : []),
  ].join(', ');

  return {
    success: true,
    mergedProfiles,
    resolvedWeapons,
    resolvedArtifacts,
    message: `Imported ${details} (${overwriteAll ? 'replace mode' : 'merge mode'}) from ${sourceName || 'GOOD JSON'}.`,
  };
}
