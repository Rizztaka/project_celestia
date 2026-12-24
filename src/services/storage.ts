import type { OwnedCharacterProfile, OwnedWeapon, PullBudgetState, SavedTeamPreset } from '../types/genshin';
import type { AbyssCycleConfig } from '../data/abyss-schedules';
import {
  createDefaultCustomSandboxCycle,
  DEFAULT_ACTIVE_ABYSS_CYCLE_ID,
} from '../data/abyss-cycle-ids';
import {
  migrateStorageIfNeeded,
  getStorageSchemaVersion,
  createSafetySnapshot,
  rollbackToBackup,
  sanitizePullBudget,
  DEFAULT_PULL_BUDGET_VALUES,
  CURRENT_SCHEMA_VERSION,
  SCHEMA_VERSION_KEY,
  type MigrationResult,
} from './storage-migration';
import {
  inspectJsonStorageKey,
  validateAbyssCycleIdValue,
  validateArtifactsArray,
  validateCustomAbyssRecord,
  validateProfilesMap,
  validatePullBudgetRecord,
  validateRosterArray,
  validateSavedTeamsArray,
  validateWeaponsArray,
  type StorageReadResult,
} from './storage-schemas';

export {
  migrateStorageIfNeeded,
  getStorageSchemaVersion,
  createSafetySnapshot,
  rollbackToBackup,
  sanitizePullBudget,
  CURRENT_SCHEMA_VERSION,
  SCHEMA_VERSION_KEY,
};
export type { StorageReadResult, MigrationResult };

const ROSTER_KEY = 'celestia_v2_owned_roster';
const PROFILES_KEY = 'celestia_v2_roster_profiles';
const ARTIFACTS_KEY = 'celestia_v2_raw_artifacts';
const WEAPONS_KEY = 'celestia_v2_raw_weapons';
const UID_KEY = 'celestia_v2_active_uid';
const PULL_BUDGET_KEY = 'celestia_v2_pull_budget';
const ABYSS_CYCLE_ID_KEY = 'celestia_v2_abyss_cycle_id';
const CUSTOM_ABYSS_KEY = 'celestia_v2_custom_abyss';
const SAVED_TEAMS_KEY = 'celestia_v2_saved_teams';
const DEMO_MODE_KEY = 'celestia_v2_demo_mode';

// Dedicated namespace keys for Demo Mode (complete isolation across all 9 account domains)
const DEMO_ROSTER_KEY = 'celestia_v2_demo_roster';
const DEMO_PROFILES_KEY = 'celestia_v2_demo_profiles';
const DEMO_WEAPONS_KEY = 'celestia_v2_demo_weapons';
const DEMO_ARTIFACTS_KEY = 'celestia_v2_demo_artifacts';
const DEMO_UID_KEY = 'celestia_v2_demo_uid';
const DEMO_PULL_BUDGET_KEY = 'celestia_v2_demo_pull_budget';
const DEMO_ABYSS_CYCLE_ID_KEY = 'celestia_v2_demo_abyss_cycle_id';
const DEMO_CUSTOM_ABYSS_KEY = 'celestia_v2_demo_custom_abyss';
const DEMO_SAVED_TEAMS_KEY = 'celestia_v2_demo_saved_teams';

export type StorageErrorCode =
  | 'STORAGE_UNAVAILABLE'
  | 'QUOTA_EXCEEDED'
  | 'MALFORMED_JSON'
  | 'UNKNOWN';

export interface StorageErrorInfo {
  code: StorageErrorCode;
  operation: 'read' | 'write' | 'remove' | 'probe';
  key?: string;
  message: string;
  timestamp: string;
}

export interface StorageWriteResult {
  ok: boolean;
  error?: StorageErrorInfo;
}

let lastStorageError: string | null = null;
let lastStorageErrorInfo: StorageErrorInfo | null = null;
let storageRevision = 0;

interface CachedStorageEntry<T> {
  raw: string;
  status: StorageReadResult<T>['status'];
  data: T;
  corruptMessage?: string;
}

const rawStringReadCache = new Map<string, CachedStorageEntry<unknown>>();

export function getStorageRevision(): number {
  return storageRevision;
}

export function clearStorageReadCache(): void {
  rawStringReadCache.clear();
  storageRevision += 1;
}

function clonePlainFallback<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => clonePlainFallback(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = clonePlainFallback(v);
    }
    return out as T;
  }
  return value;
}

function cloneCachedValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      return clonePlainFallback(value);
    }
  }
  return clonePlainFallback(value);
}

function readCachedJsonKey<T>(
  key: string,
  createFallback: () => T,
  validator: (parsed: unknown) => { valid: boolean; value: T; quarantinedCount: number; issues: string[] },
  feature: string,
  corruptMessage: string,
): { status: StorageReadResult<T>['status']; data: T } {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch (e) {
    recordStorageError('read', key, e, `Failed to read "${key}" from localStorage`);
    return { status: 'unavailable', data: createFallback() };
  }

  if (raw === null) {
    rawStringReadCache.delete(key);
    return { status: 'empty', data: createFallback() };
  }

  const cached = rawStringReadCache.get(key) as CachedStorageEntry<T> | undefined;
  if (cached && cached.raw === raw) {
    if (cached.status === 'corrupt') {
      recordStorageError('read', key, null, corruptMessage, 'MALFORMED_JSON');
      return { status: 'corrupt', data: createFallback() };
    }
    return { status: cached.status, data: cloneCachedValue(cached.data) };
  }

  const inspected = inspectJsonStorageKey(key, createFallback(), validator, feature);
  if (inspected.status === 'corrupt') {
    recordStorageError('read', key, null, corruptMessage, 'MALFORMED_JSON');
    rawStringReadCache.set(key, {
      raw,
      status: 'corrupt',
      data: createFallback(),
      corruptMessage,
    });
    return { status: 'corrupt', data: createFallback() };
  }

  if (inspected.status === 'valid' || inspected.status === 'partial_quarantined') {
    rawStringReadCache.set(key, {
      raw,
      status: inspected.status,
      data: cloneCachedValue(inspected.data),
    });
  }
  return { status: inspected.status, data: cloneCachedValue(inspected.data) };
}

export function classifyStorageError(err: unknown): StorageErrorCode {
  if (!err || typeof err !== 'object') return 'UNKNOWN';
  const e = err as { name?: string; code?: number; message?: string };
  const name = e.name || '';
  const msg = (e.message || '').toLowerCase();

  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    msg.includes('quota')
  ) {
    return 'QUOTA_EXCEEDED';
  }
  if (name === 'SecurityError' || msg.includes('security') || msg.includes('denied') || msg.includes('unavailable')) {
    return 'STORAGE_UNAVAILABLE';
  }
  if (name === 'SyntaxError' || msg.includes('json') || msg.includes('syntax')) {
    return 'MALFORMED_JSON';
  }
  return 'UNKNOWN';
}

export function recordStorageError(
  operation: StorageErrorInfo['operation'],
  key: string | undefined,
  err: unknown,
  fallbackMessage: string,
  overrideCode?: StorageErrorCode,
): StorageErrorInfo {
  const code = overrideCode ?? classifyStorageError(err);
  const rawMessage =
    err instanceof Error && err.message
      ? err.message
      : fallbackMessage;
  const info: StorageErrorInfo = {
    code,
    operation,
    key,
    message: rawMessage,
    timestamp: new Date().toISOString(),
  };
  lastStorageError = rawMessage;
  lastStorageErrorInfo = info;
  return info;
}

export function clearLastStorageError(): void {
  lastStorageError = null;
  lastStorageErrorInfo = null;
}

export function getLastStorageError(): string | null {
  return lastStorageError;
}

export function getLastStorageErrorInfo(): StorageErrorInfo | null {
  return lastStorageErrorInfo;
}

export function isStorageAvailable(): boolean {
  try {
    if (typeof localStorage === 'undefined') {
      recordStorageError('probe', undefined, null, 'Browser localStorage is unavailable', 'STORAGE_UNAVAILABLE');
      return false;
    }
    const testKey = '__celestia_probe__';
    localStorage.setItem(testKey, '1');
    const readBack = localStorage.getItem(testKey);
    localStorage.removeItem(testKey);
    return readBack === '1';
  } catch (e) {
    recordStorageError('probe', '__celestia_probe__', e, 'Browser storage is unavailable or blocked');
    return false;
  }
}

function activeKey(realKey: string, demoKey: string): string {
  return isDemoModeEnabled() ? demoKey : realKey;
}

export const DEFAULT_PULL_BUDGET: PullBudgetState = { ...DEFAULT_PULL_BUDGET_VALUES };

// Calibrated demo starter roster for testing and exploration
export const DEMO_ROSTER = [
  'Nefer',
  'Xilonen',
  'Mavuika',
  'Furina',
  'Bennett',
  'Xiangling',
  'Xingqiu',
  'Fischl',
  'Sucrose',
  'KukiShinobu',
  'Diona',
];

// Truthful accounts: first-time users start with an authentic empty roster (0 characters)
export const DEFAULT_ROSTER: string[] = [];

export function isDemoModeEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(DEMO_MODE_KEY) === 'true';
  } catch (e) {
    recordStorageError('read', DEMO_MODE_KEY, e, 'Failed to read demo mode state');
    return false;
  }
}

export function setDemoModeEnabled(enabled: boolean): boolean {
  try {
    if (typeof localStorage === 'undefined') {
      recordStorageError('write', DEMO_MODE_KEY, null, 'localStorage is unavailable', 'STORAGE_UNAVAILABLE');
      return false;
    }
    localStorage.setItem(DEMO_MODE_KEY, enabled ? 'true' : 'false');
    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', DEMO_MODE_KEY, e, 'Failed to save demo mode state');
    console.error('Failed to save demo mode state:', e);
    return false;
  }
}

export function getDemoProfiles(): Record<string, OwnedCharacterProfile> {
  const baseline: Record<string, OwnedCharacterProfile> = {};
  for (const id of DEMO_ROSTER) {
    baseline[id] = {
      id,
      level: 90,
      constellation: 0,
    };
  }
  return baseline;
}

/**
 * Reads authentic (non-demo) account identity metadata regardless of whether Demo Mode is currently active.
 * Used by backup conflict detection to prevent one user's backup from overwriting another's local profile.
 */
export function getAuthenticAccountSummary(): {
  uid: string;
  rosterIds: string[];
  characterCount: number;
} {
  try {
    if (typeof localStorage === 'undefined') {
      return { uid: '', rosterIds: [], characterCount: 0 };
    }
    const uid = (localStorage.getItem(UID_KEY) || '').trim();
    const rosterRaw = localStorage.getItem(ROSTER_KEY);
    const profilesRaw = localStorage.getItem(PROFILES_KEY);

    const idSet = new Set<string>();
    if (rosterRaw) {
      try {
        const parsedRoster = JSON.parse(rosterRaw);
        if (Array.isArray(parsedRoster)) {
          for (const id of parsedRoster) {
            if (typeof id === 'string' && id.trim()) idSet.add(id);
          }
        }
      } catch {
        // ignore parse error in summary
      }
    }
    if (profilesRaw) {
      try {
        const parsedProfiles = JSON.parse(profilesRaw);
        if (parsedProfiles && typeof parsedProfiles === 'object' && !Array.isArray(parsedProfiles)) {
          for (const id of Object.keys(parsedProfiles)) {
            if (id !== '__proto__' && id !== 'constructor' && id !== 'prototype') {
              idSet.add(id);
            }
          }
        }
      } catch {
        // ignore parse error in summary
      }
    }

    const rosterIds = Array.from(idSet);
    return {
      uid,
      rosterIds,
      characterCount: rosterIds.length,
    };
  } catch {
    return { uid: '', rosterIds: [], characterCount: 0 };
  }
}

export type ResetScope =
  | 'cached_uid_metadata'
  | 'selected_profile_roster'
  | 'preferences'
  | 'active_profile_all'
  | 'all_namespaces';

export function resetAccountData(scope: ResetScope = 'all_namespaces'): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const isDemo = isDemoModeEnabled();

    const finalizeReset = (keys: string[]) => {
      for (const k of keys) {
        rawStringReadCache.delete(k);
      }
      storageRevision += 1;
      clearLastStorageError();
    };

    if (scope === 'cached_uid_metadata') {
      const uidKey = isDemo ? DEMO_UID_KEY : UID_KEY;
      localStorage.removeItem(uidKey);
      finalizeReset([uidKey]);
      return true;
    }

    if (scope === 'selected_profile_roster') {
      const keys = [
        isDemo ? DEMO_ROSTER_KEY : ROSTER_KEY,
        isDemo ? DEMO_PROFILES_KEY : PROFILES_KEY,
        isDemo ? DEMO_WEAPONS_KEY : WEAPONS_KEY,
        isDemo ? DEMO_ARTIFACTS_KEY : ARTIFACTS_KEY,
      ];
      for (const k of keys) {
        localStorage.removeItem(k);
      }
      finalizeReset(keys);
      return true;
    }

    if (scope === 'preferences') {
      const keys = [
        isDemo ? DEMO_PULL_BUDGET_KEY : PULL_BUDGET_KEY,
        isDemo ? DEMO_ABYSS_CYCLE_ID_KEY : ABYSS_CYCLE_ID_KEY,
      ];
      for (const k of keys) {
        localStorage.removeItem(k);
      }
      finalizeReset(keys);
      return true;
    }

    if (scope === 'active_profile_all') {
      if (isDemo) {
        localStorage.removeItem(DEMO_ROSTER_KEY);
        localStorage.removeItem(DEMO_PROFILES_KEY);
        localStorage.removeItem(DEMO_WEAPONS_KEY);
        localStorage.removeItem(DEMO_ARTIFACTS_KEY);
        localStorage.removeItem(DEMO_UID_KEY);
        localStorage.removeItem(DEMO_PULL_BUDGET_KEY);
        localStorage.removeItem(DEMO_ABYSS_CYCLE_ID_KEY);
        localStorage.removeItem(DEMO_CUSTOM_ABYSS_KEY);
        localStorage.removeItem(DEMO_SAVED_TEAMS_KEY);
        finalizeReset([
          DEMO_ROSTER_KEY,
          DEMO_PROFILES_KEY,
          DEMO_WEAPONS_KEY,
          DEMO_ARTIFACTS_KEY,
          DEMO_UID_KEY,
          DEMO_PULL_BUDGET_KEY,
          DEMO_ABYSS_CYCLE_ID_KEY,
          DEMO_CUSTOM_ABYSS_KEY,
          DEMO_SAVED_TEAMS_KEY,
        ]);
      } else {
        localStorage.removeItem(ROSTER_KEY);
        localStorage.removeItem(PROFILES_KEY);
        localStorage.removeItem(WEAPONS_KEY);
        localStorage.removeItem(ARTIFACTS_KEY);
        localStorage.removeItem(UID_KEY);
        localStorage.removeItem(PULL_BUDGET_KEY);
        localStorage.removeItem(ABYSS_CYCLE_ID_KEY);
        localStorage.removeItem(CUSTOM_ABYSS_KEY);
        localStorage.removeItem(SAVED_TEAMS_KEY);
        localStorage.removeItem('celestia_last_backup_meta');
        localStorage.removeItem('celestia_backup_pre_restore');
        localStorage.removeItem('celestia_backup_v1');
        localStorage.removeItem('celestia_backup_pre_good_import');
        localStorage.removeItem('celestia_backup_pre_enka_enrich');
        localStorage.removeItem('celestia_backup_pre_optimizer_apply');
        finalizeReset([
          ROSTER_KEY,
          PROFILES_KEY,
          WEAPONS_KEY,
          ARTIFACTS_KEY,
          UID_KEY,
          PULL_BUDGET_KEY,
          ABYSS_CYCLE_ID_KEY,
          CUSTOM_ABYSS_KEY,
          SAVED_TEAMS_KEY,
        ]);
      }
      return true;
    }

    // Default 'all_namespaces': wipe all real and demo account data + backup metadata cleanly
    localStorage.removeItem(ROSTER_KEY);
    localStorage.removeItem(PROFILES_KEY);
    localStorage.removeItem(WEAPONS_KEY);
    localStorage.removeItem(ARTIFACTS_KEY);
    localStorage.removeItem(UID_KEY);
    localStorage.removeItem(PULL_BUDGET_KEY);
    localStorage.removeItem(ABYSS_CYCLE_ID_KEY);
    localStorage.removeItem(CUSTOM_ABYSS_KEY);
    localStorage.removeItem(SAVED_TEAMS_KEY);
    localStorage.setItem(DEMO_MODE_KEY, 'false');

    // Clean up all demo namespace records & snapshot metadata
    localStorage.removeItem(DEMO_ROSTER_KEY);
    localStorage.removeItem(DEMO_PROFILES_KEY);
    localStorage.removeItem(DEMO_WEAPONS_KEY);
    localStorage.removeItem(DEMO_ARTIFACTS_KEY);
    localStorage.removeItem(DEMO_UID_KEY);
    localStorage.removeItem(DEMO_PULL_BUDGET_KEY);
    localStorage.removeItem(DEMO_ABYSS_CYCLE_ID_KEY);
    localStorage.removeItem(DEMO_CUSTOM_ABYSS_KEY);
    localStorage.removeItem(DEMO_SAVED_TEAMS_KEY);
    localStorage.removeItem('celestia_last_backup_meta');
    localStorage.removeItem('celestia_backup_pre_restore');
    localStorage.removeItem('celestia_backup_v1');
    localStorage.removeItem('celestia_backup_pre_good_import');
    localStorage.removeItem('celestia_backup_pre_enka_enrich');
    localStorage.removeItem('celestia_backup_pre_optimizer_apply');
    localStorage.removeItem('celestia_v2_onboarding_v1');
    rawStringReadCache.clear();
    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('remove', undefined, e, 'Failed to reset account data');
    console.error('Failed to reset account data:', e);
    return false;
  }
}

export function getSavedRoster(): string[] {
  const isDemo = isDemoModeEnabled();
  const fallback = isDemo ? DEMO_ROSTER : DEFAULT_ROSTER;
  if (typeof localStorage === 'undefined') {
    return fallback;
  }
  const key = isDemo ? DEMO_ROSTER_KEY : ROSTER_KEY;
  const inspected = inspectJsonStorageKey(key, fallback, (p) => validateRosterArray(p), 'storage-roster');
  if (inspected.status === 'corrupt') {
    recordStorageError('read', key, null, 'Malformed roster JSON in localStorage', 'MALFORMED_JSON');
    return fallback;
  }
  if (inspected.status === 'empty') {
    return fallback;
  }
  return inspected.data;
}

export function readRosterResult(): StorageReadResult<string[]> {
  const isDemo = isDemoModeEnabled();
  const key = isDemo ? DEMO_ROSTER_KEY : ROSTER_KEY;
  return inspectJsonStorageKey(
    key,
    isDemo ? DEMO_ROSTER : DEFAULT_ROSTER,
    (p) => validateRosterArray(p),
    'storage-roster'
  );
}

export function saveRoster(ids: string[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const outcome = validateRosterArray(ids);
    if (!outcome.valid) {
      recordStorageError('write', isDemoModeEnabled() ? DEMO_ROSTER_KEY : ROSTER_KEY, null, 'Invalid roster payload rejected');
      return false;
    }
    const key = isDemoModeEnabled() ? DEMO_ROSTER_KEY : ROSTER_KEY;
    localStorage.setItem(key, JSON.stringify(outcome.value));
    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', isDemoModeEnabled() ? DEMO_ROSTER_KEY : ROSTER_KEY, e, 'Failed to save roster');
    console.error('Failed to save roster to localStorage:', e);
    return false;
  }
}

export function getSavedProfiles(): Record<string, OwnedCharacterProfile> {
  const isDemo = isDemoModeEnabled();
  if (typeof localStorage === 'undefined') {
    return isDemo ? getDemoProfiles() : {};
  }
  const key = isDemo ? DEMO_PROFILES_KEY : PROFILES_KEY;
  return readCachedJsonKey(
    key,
    () => (isDemo ? getDemoProfiles() : {}),
    (p) => validateProfilesMap(p),
    'storage-profiles',
    'Malformed character profiles JSON in localStorage',
  ).data;
}

export function readProfilesResult(): StorageReadResult<Record<string, OwnedCharacterProfile>> {
  const isDemo = isDemoModeEnabled();
  const key = isDemo ? DEMO_PROFILES_KEY : PROFILES_KEY;
  return inspectJsonStorageKey(
    key,
    isDemo ? getDemoProfiles() : {},
    (p) => validateProfilesMap(p),
    'storage-profiles'
  );
}

export function saveProfiles(profiles: Record<string, OwnedCharacterProfile>): boolean {
  const isDemo = isDemoModeEnabled();
  const key = isDemo ? DEMO_PROFILES_KEY : PROFILES_KEY;
  const rosterKey = isDemo ? DEMO_ROSTER_KEY : ROSTER_KEY;

  try {
    if (typeof localStorage === 'undefined') return false;
    const outcome = validateProfilesMap(profiles);
    if (!outcome.valid) {
      recordStorageError('write', key, null, 'Invalid profiles payload rejected');
      return false;
    }

    const prevProfilesRaw = localStorage.getItem(key);
    const serialized = JSON.stringify(outcome.value);
    localStorage.setItem(key, serialized);

    // Keep owned roster in sync atomically; rollback profiles key if roster write fails
    const ids = Object.keys(outcome.value);
    try {
      localStorage.setItem(rosterKey, JSON.stringify(ids));
    } catch (rosterErr: any) {
      try {
        if (prevProfilesRaw === null) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, prevProfilesRaw);
        }
      } catch {
        // Ignore rollback write error if storage completely exhausted
      }
      recordStorageError('write', rosterKey, rosterErr, 'Failed to sync owned roster alongside profiles');
      return false;
    }

    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', key, e, 'Failed to save profiles to localStorage');
    console.error('Failed to save profiles to localStorage:', e);
    return false;
  }
}

export function saveProfilesResult(profiles: Record<string, OwnedCharacterProfile>): StorageWriteResult {
  const ok = saveProfiles(profiles);
  return ok ? { ok: true } : { ok: false, error: getLastStorageErrorInfo() ?? undefined };
}

export function getSavedArtifacts(): any[] {
  if (typeof localStorage === 'undefined') {
    return [];
  }
  const isDemo = isDemoModeEnabled();
  const key = isDemo ? DEMO_ARTIFACTS_KEY : ARTIFACTS_KEY;
  return readCachedJsonKey(
    key,
    () => [],
    (p) => validateArtifactsArray(p),
    'storage-artifacts',
    'Malformed artifacts JSON in localStorage',
  ).data;
}

export function readArtifactsResult(): StorageReadResult<Record<string, unknown>[]> {
  const isDemo = isDemoModeEnabled();
  const key = isDemo ? DEMO_ARTIFACTS_KEY : ARTIFACTS_KEY;
  return inspectJsonStorageKey(key, [], (p) => validateArtifactsArray(p), 'storage-artifacts');
}

export async function seedDemoArtifacts(): Promise<boolean> {
  if (typeof localStorage === 'undefined') return false;
  try {
    const { DEFAULT_DEMO_ARTIFACTS } = await import('../data/demo-artifacts');
    localStorage.setItem(DEMO_ARTIFACTS_KEY, JSON.stringify(DEFAULT_DEMO_ARTIFACTS));
    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e) {
    recordStorageError('write', DEMO_ARTIFACTS_KEY, e, 'Failed to seed demo artifacts');
    return false;
  }
}

export function saveArtifacts(artifacts: any[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const outcome = validateArtifactsArray(artifacts);
    if (!outcome.valid) {
      recordStorageError('write', isDemoModeEnabled() ? DEMO_ARTIFACTS_KEY : ARTIFACTS_KEY, null, 'Invalid artifacts payload rejected');
      return false;
    }
    const isDemo = isDemoModeEnabled();
    const key = isDemo ? DEMO_ARTIFACTS_KEY : ARTIFACTS_KEY;
    localStorage.setItem(key, JSON.stringify(outcome.value));
    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', isDemoModeEnabled() ? DEMO_ARTIFACTS_KEY : ARTIFACTS_KEY, e, 'Failed to save artifacts (quota exceeded)');
    console.warn('Failed to save artifacts to localStorage (quota exceeded):', e);
    return false;
  }
}

export function saveArtifactsResult(artifacts: any[]): StorageWriteResult {
  const ok = saveArtifacts(artifacts);
  return ok ? { ok: true } : { ok: false, error: getLastStorageErrorInfo() ?? undefined };
}

export const DEMO_WEAPONS: OwnedWeapon[] = [
  {
    id: 'starter_prototype_rancour',
    key: 'PrototypeRancour',
    name: 'Prototype Rancour',
    level: 90,
    refinement: 1,
    rarity: 4,
    location: '',
  },
  {
    id: 'starter_favonius_sword',
    key: 'FavoniusSword',
    name: 'Favonius Sword',
    level: 90,
    refinement: 3,
    rarity: 4,
    location: '',
  },
  {
    id: 'starter_favonius_warbow',
    key: 'FavoniusWarbow',
    name: 'Favonius Warbow',
    level: 90,
    refinement: 1,
    rarity: 4,
    location: '',
  },
  {
    id: 'starter_the_catch',
    key: 'TheCatch',
    name: '"The Catch"',
    level: 90,
    refinement: 5,
    rarity: 4,
    location: '',
  },
  {
    id: 'starter_dragons_bane',
    key: 'DragonsBane',
    name: "Dragon's Bane",
    level: 90,
    refinement: 3,
    rarity: 4,
    location: '',
  },
  {
    id: 'starter_favonius_lance',
    key: 'FavoniusLance',
    name: 'Favonius Lance',
    level: 90,
    refinement: 3,
    rarity: 4,
    location: '',
  },
  {
    id: 'starter_thrilling_tales',
    key: 'ThrillingTalesOfDragonSlayers',
    name: 'Thrilling Tales of Dragon Slayers',
    level: 90,
    refinement: 5,
    rarity: 3,
    location: '',
  },
  {
    id: 'starter_sacrificial_fragments',
    key: 'SacrificialFragments',
    name: 'Sacrificial Fragments',
    level: 90,
    refinement: 3,
    rarity: 4,
    location: '',
  },
];

export const DEFAULT_WEAPONS: OwnedWeapon[] = [];

export function getSavedWeapons(): OwnedWeapon[] {
  const isDemo = isDemoModeEnabled();
  if (typeof localStorage !== 'undefined') {
    const key = isDemo ? DEMO_WEAPONS_KEY : WEAPONS_KEY;
    const cached = readCachedJsonKey(
      key,
      () => [] as OwnedWeapon[],
      (p) => validateWeaponsArray(p),
      'storage-weapons',
      'Malformed weapons JSON in localStorage',
    );
    if (cached.status === 'valid' || cached.status === 'partial_quarantined') {
      return cached.data;
    }
  }

  // Fallback 1: Extract equipped weapons from saved profiles in the active namespace
  const profiles = getSavedProfiles();
  const extractedWeapons: OwnedWeapon[] = [];
  let index = 0;
  for (const prof of Object.values(profiles)) {
    if (prof.weapon && prof.weapon.key) {
      index++;
      extractedWeapons.push({
        id: `${prof.weapon.key}_${prof.id}_${index}`,
        key: prof.weapon.key,
        name: prof.weapon.name || prof.weapon.key,
        level: prof.weapon.level,
        refinement: prof.weapon.refinement,
        rarity: prof.weapon.rarity || 4,
        ascension: prof.weapon.ascension,
        location: prof.id,
        lock: true,
      });
    }
  }

  if (extractedWeapons.length > 0) {
    return extractedWeapons;
  }

  // Fallback 2: If Demo Mode is enabled, return starter weapons
  if (isDemo) {
    return DEMO_WEAPONS;
  }

  // Otherwise return authentic empty armory
  return DEFAULT_WEAPONS;
}

export function readWeaponsResult(): StorageReadResult<OwnedWeapon[]> {
  const isDemo = isDemoModeEnabled();
  const key = isDemo ? DEMO_WEAPONS_KEY : WEAPONS_KEY;
  return inspectJsonStorageKey(key, isDemo ? DEMO_WEAPONS : DEFAULT_WEAPONS, (p) => validateWeaponsArray(p), 'storage-weapons');
}

export function saveWeapons(weapons: OwnedWeapon[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const outcome = validateWeaponsArray(weapons);
    if (!outcome.valid) {
      recordStorageError('write', isDemoModeEnabled() ? DEMO_WEAPONS_KEY : WEAPONS_KEY, null, 'Invalid weapons payload rejected');
      return false;
    }
    const isDemo = isDemoModeEnabled();
    const key = isDemo ? DEMO_WEAPONS_KEY : WEAPONS_KEY;
    localStorage.setItem(key, JSON.stringify(outcome.value));
    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', isDemoModeEnabled() ? DEMO_WEAPONS_KEY : WEAPONS_KEY, e, 'Failed to save weapons (quota exceeded)');
    console.warn('Failed to save weapons to localStorage:', e);
    return false;
  }
}

export function saveWeaponsResult(weapons: OwnedWeapon[]): StorageWriteResult {
  const ok = saveWeapons(weapons);
  return ok ? { ok: true } : { ok: false, error: getLastStorageErrorInfo() ?? undefined };
}

export function getSavedUid(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    const key = activeKey(UID_KEY, DEMO_UID_KEY);
    return localStorage.getItem(key) || '';
  } catch (e) {
    recordStorageError('read', activeKey(UID_KEY, DEMO_UID_KEY), e, 'Failed to read UID from storage');
    return '';
  }
}

export function saveUid(uid: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const key = activeKey(UID_KEY, DEMO_UID_KEY);
    localStorage.setItem(key, uid);
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', activeKey(UID_KEY, DEMO_UID_KEY), e, 'Failed to save UID');
    console.error('Failed to save uid to localStorage:', e);
    return false;
  }
}

export function getSavedPullBudget(): PullBudgetState {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_PULL_BUDGET };
  const key = activeKey(PULL_BUDGET_KEY, DEMO_PULL_BUDGET_KEY);
  const inspected = inspectJsonStorageKey(
    key,
    { ...DEFAULT_PULL_BUDGET },
    (p) => validatePullBudgetRecord(p),
    'storage-pull-budget'
  );
  if (inspected.status === 'corrupt') {
    recordStorageError('read', key, null, 'Malformed pull budget JSON in localStorage', 'MALFORMED_JSON');
  }
  return inspected.data;
}

export function savePullBudget(budget: PullBudgetState, demoNamespaceOverride?: boolean): boolean {
  const resolveKey = () =>
    demoNamespaceOverride !== undefined
      ? demoNamespaceOverride
        ? DEMO_PULL_BUDGET_KEY
        : PULL_BUDGET_KEY
      : activeKey(PULL_BUDGET_KEY, DEMO_PULL_BUDGET_KEY);
  try {
    if (typeof localStorage === 'undefined') return false;
    const key = resolveKey();
    const sanitized = sanitizePullBudget(budget);
    localStorage.setItem(key, JSON.stringify(sanitized));
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', resolveKey(), e, 'Failed to save pull budget');
    console.error('Failed to save pull budget to localStorage:', e);
    return false;
  }
}

export function getSavedAbyssCycleId(): string {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_ACTIVE_ABYSS_CYCLE_ID;
    const key = activeKey(ABYSS_CYCLE_ID_KEY, DEMO_ABYSS_CYCLE_ID_KEY);
    const saved = localStorage.getItem(key);
    return validateAbyssCycleIdValue(saved).value;
  } catch (e) {
    recordStorageError('read', activeKey(ABYSS_CYCLE_ID_KEY, DEMO_ABYSS_CYCLE_ID_KEY), e, 'Failed to read abyss cycle id');
    return DEFAULT_ACTIVE_ABYSS_CYCLE_ID;
  }
}

export function saveAbyssCycleId(id: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const key = activeKey(ABYSS_CYCLE_ID_KEY, DEMO_ABYSS_CYCLE_ID_KEY);
    const validated = validateAbyssCycleIdValue(id);
    if (!validated.valid) {
      recordStorageError('write', key, null, `Unsupported abyss cycle id rejected: ${id}`);
      return false;
    }
    localStorage.setItem(key, validated.value);
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', activeKey(ABYSS_CYCLE_ID_KEY, DEMO_ABYSS_CYCLE_ID_KEY), e, 'Failed to save abyss cycle id');
    console.error('Failed to save abyss cycle id to localStorage:', e);
    return false;
  }
}

export function getSavedCustomAbyss(): AbyssCycleConfig {
  if (typeof localStorage === 'undefined') return createDefaultCustomSandboxCycle();
  const key = activeKey(CUSTOM_ABYSS_KEY, DEMO_CUSTOM_ABYSS_KEY);
  const inspected = inspectJsonStorageKey(
    key,
    createDefaultCustomSandboxCycle(),
    (p) => validateCustomAbyssRecord(p),
    'storage-custom-abyss'
  );
  if (inspected.status === 'corrupt') {
    recordStorageError('read', key, null, 'Malformed custom abyss JSON in localStorage', 'MALFORMED_JSON');
  }
  return inspected.data;
}

export function saveCustomAbyss(cycle: AbyssCycleConfig): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const key = activeKey(CUSTOM_ABYSS_KEY, DEMO_CUSTOM_ABYSS_KEY);
    const validated = validateCustomAbyssRecord(cycle);
    if (!validated.valid) {
      recordStorageError('write', key, null, 'Invalid custom abyss payload rejected');
      return false;
    }
    localStorage.setItem(key, JSON.stringify(validated.value));
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', activeKey(CUSTOM_ABYSS_KEY, DEMO_CUSTOM_ABYSS_KEY), e, 'Failed to save custom abyss');
    console.error('Failed to save custom abyss to localStorage:', e);
    return false;
  }
}

export function getSavedTeams(): SavedTeamPreset[] {
  if (typeof localStorage === 'undefined') return [];
  const key = activeKey(SAVED_TEAMS_KEY, DEMO_SAVED_TEAMS_KEY);
  return readCachedJsonKey<SavedTeamPreset[]>(
    key,
    () => [],
    (p) => validateSavedTeamsArray(p),
    'storage-saved-teams',
    'Malformed saved teams JSON in localStorage',
  ).data;
}

export function saveTeams(teams: SavedTeamPreset[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const key = activeKey(SAVED_TEAMS_KEY, DEMO_SAVED_TEAMS_KEY);
    const validated = validateSavedTeamsArray(teams);
    if (!validated.valid) {
      recordStorageError('write', key, null, 'Invalid saved teams payload rejected');
      return false;
    }
    localStorage.setItem(key, JSON.stringify(validated.value));
    rawStringReadCache.delete(key);
    storageRevision += 1;
    clearLastStorageError();
    return true;
  } catch (e: any) {
    recordStorageError('write', activeKey(SAVED_TEAMS_KEY, DEMO_SAVED_TEAMS_KEY), e, 'Failed to save teams');
    return false;
  }
}

const initialMigrationResult = migrateStorageIfNeeded();

export function getInitialMigrationResult(): MigrationResult {
  return initialMigrationResult;
}
