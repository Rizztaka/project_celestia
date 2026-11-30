import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getSavedProfiles,
  getSavedPullBudget,
  getSavedUid,
  isDemoModeEnabled,
  resetAccountData,
  saveProfiles,
  savePullBudget,
  saveUid,
  setDemoModeEnabled,
} from './storage';
import { detectAccountConflict, type CelestiaBackupData } from './backup';

describe('M10.4 Account Isolation & Scoped Reset Boundaries', () => {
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
      get length() {
        return Object.keys(store).length;
      },
      key: vi.fn((i: number) => Object.keys(store)[i] ?? null),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('prevents Demo backup conflict checks from colliding against authentic UID identity', () => {
    setDemoModeEnabled(false);
    saveUid('800111222');
    saveProfiles({ Furina: { id: 'Furina', level: 90, constellation: 2 } });

    setDemoModeEnabled(true);
    saveUid('700555666');

    const incomingDemoBackup: CelestiaBackupData = {
      format: 'celestia_native',
      version: 2,
      gameVersion: '7.2',
      exportedAt: '2026-11-29T10:00:00.000Z',
      uid: '700555666',
      roster: ['Nefer'],
      profiles: { Nefer: { id: 'Nefer', level: 90, constellation: 0 } },
      rawWeapons: [],
      rawArtifacts: [],
      pullBudget: getSavedPullBudget(),
      demoMode: true,
    };

    // Same demo UID -> no false conflict against authentic 800111222
    expect(detectAccountConflict(incomingDemoBackup).hasConflict).toBe(false);

    // Different demo UID -> detects UID mismatch inside demo namespace
    expect(
      detectAccountConflict({ ...incomingDemoBackup, uid: '700999000' }).reason
    ).toBe('uid_mismatch');
  });

  it('detects overwriting a UID-bound authentic account with an unassigned-UID backup', () => {
    setDemoModeEnabled(false);
    saveUid('800111222');
    saveProfiles({ Furina: { id: 'Furina', level: 90, constellation: 0 } });

    const unassignedBackup: CelestiaBackupData = {
      format: 'celestia_native',
      version: 2,
      gameVersion: '7.2',
      exportedAt: '2026-11-29T10:00:00.000Z',
      uid: '',
      roster: ['Bennett'],
      profiles: { Bennett: { id: 'Bennett', level: 90, constellation: 6 } },
      rawWeapons: [],
      rawArtifacts: [],
      pullBudget: getSavedPullBudget(),
      demoMode: false,
    };

    const conflict = detectAccountConflict(unassignedBackup);
    expect(conflict.hasConflict).toBe(true);
    expect(conflict.reason).toBe('existing_account_overwrite');
  });

  it('supports scoped deletions without wiping unrelated domains or demo namespace', () => {
    setDemoModeEnabled(false);
    saveUid('800111222');
    saveProfiles({ Furina: { id: 'Furina', level: 90, constellation: 2 } });
    savePullBudget({ ...getSavedPullBudget(), primogems: 14400 });

    setDemoModeEnabled(true);
    saveProfiles({ Nefer: { id: 'Nefer', level: 90, constellation: 0 } });

    setDemoModeEnabled(false);

    // 1. Scoped UID clear preserves roster & pull budget
    expect(resetAccountData('cached_uid_metadata')).toBe(true);
    expect(getSavedUid()).toBe('');
    expect(Object.keys(getSavedProfiles())).toEqual(['Furina']);
    expect(getSavedPullBudget().primogems).toBe(14400);

    // 2. Scoped preferences reset preserves roster
    expect(resetAccountData('preferences')).toBe(true);
    expect(getSavedPullBudget().primogems).toBe(0);
    expect(Object.keys(getSavedProfiles())).toEqual(['Furina']);

    // 3. Scoped active_profile_all leaves Demo Mode keys intact
    store['celestia_last_backup_meta'] = '{"exportedAt":"now"}';
    expect(resetAccountData('active_profile_all')).toBe(true);
    expect(getSavedProfiles()).toEqual({});
    expect(store['celestia_last_backup_meta']).toBeUndefined();

    setDemoModeEnabled(true);
    expect(isDemoModeEnabled()).toBe(true);
    expect(Object.keys(getSavedProfiles())).toContain('Nefer');
  });
});
