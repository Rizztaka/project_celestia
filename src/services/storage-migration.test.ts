import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  SCHEMA_VERSION_KEY,
  getStorageSchemaVersion,
  migrateStorageIfNeeded,
  createSafetySnapshot,
  rollbackToBackup,
  sanitizePullBudget,
} from './storage-migration';

describe('Storage Schema Versioning & Non-Destructive Migration Engine', () => {
  let store: Record<string, string> = {};

  beforeEach(() => {
    store = {};
    const mockLocalStorage = {
      getItem: vi.fn((key: string) => store[key] ?? null),
      setItem: vi.fn((key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: vi.fn((key: string) => {
        delete store[key];
      }),
      clear: vi.fn(() => {
        store = {};
      }),
      get length() {
        return Object.keys(store).length;
      },
      key: vi.fn((idx: number) => Object.keys(store)[idx] ?? null),
    };
    vi.stubGlobal('localStorage', mockLocalStorage);
  });

  it('stamps celestia_schema_version = 2 on fresh initialization', () => {
    expect(localStorage.getItem(SCHEMA_VERSION_KEY)).toBeNull();
    const result = migrateStorageIfNeeded();

    expect(result.migrated).toBe(true);
    expect(result.fromVersion).toBe(0);
    expect(result.toVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(getStorageSchemaVersion()).toBe(2);
    expect(localStorage.getItem(SCHEMA_VERSION_KEY)).toBe('2');
  });

  it('migrates legacy unversioned v1 storage and creates celestia_backup_v1', () => {
    // Setup legacy v1 unversioned data with alias weapon key, missing consecutiveLossCount, and missing rarity
    const legacyWeapons = [
      {
        id: 'legacy_pjws',
        key: 'pjws', // alias key
        name: 'Primordial Jade Winged-Spear',
        level: 90,
        refinement: 1,
        location: 'Xiao',
      },
      {
        id: 'legacy_catch',
        key: 'TheCatch',
        name: '"The Catch"',
        level: 90,
        refinement: 5,
        rarity: 4,
        location: 'RaidenShogun',
      },
    ];

    const legacyProfiles = {
      Xiao: {
        id: 'Xiao',
        level: 90,
        constellation: 1,
        weapon: {
          key: 'pjws',
          name: 'Primordial Jade Winged-Spear',
          level: 90,
          refinement: 1,
        },
      },
    };

    const legacyPullBudget = {
      primogems: 16000,
      fates: 10,
      characterPity: 95, // out of range
      characterGuaranteed: true,
      weaponPity: 85, // out of range
      weaponFatePoints: 2, // out of range
      // consecutiveLossCount is missing
    };

    localStorage.setItem('celestia_v2_raw_weapons', JSON.stringify(legacyWeapons));
    localStorage.setItem('celestia_v2_roster_profiles', JSON.stringify(legacyProfiles));
    localStorage.setItem('celestia_v2_pull_budget', JSON.stringify(legacyPullBudget));
    localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Xiao', 'RaidenShogun']));

    // Execute migration
    const result = migrateStorageIfNeeded();

    expect(result.migrated).toBe(true);
    expect(result.fromVersion).toBe(1);
    expect(result.toVersion).toBe(2);
    expect(getStorageSchemaVersion()).toBe(2);

    // Verify safety backup was created
    const backupV1Raw = localStorage.getItem('celestia_backup_v1');
    expect(backupV1Raw).not.toBeNull();
    const backupV1 = JSON.parse(backupV1Raw!);
    expect(backupV1['celestia_v2_raw_weapons']).toContain('legacy_pjws');
    expect(backupV1['celestia_v2_roster_profiles']).toContain('Xiao');

    // Verify normalized weapons
    const upgradedWeapons = JSON.parse(localStorage.getItem('celestia_v2_raw_weapons')!);
    const upgradedPjws = upgradedWeapons.find((w: any) => w.id === 'legacy_pjws');
    expect(upgradedPjws).toBeDefined();
    expect(upgradedPjws.key).toBe('PrimordialJadeWingedSpear');
    expect(upgradedPjws.rarity).toBe(5);

    // Verify normalized profiles
    const upgradedProfiles = JSON.parse(localStorage.getItem('celestia_v2_roster_profiles')!);
    expect(upgradedProfiles.Xiao.weapon.key).toBe('PrimordialJadeWingedSpear');
    expect(upgradedProfiles.Xiao.weapon.rarity).toBe(5);

    // Verify clamped pull budget and added consecutiveLossCount
    const upgradedBudget = JSON.parse(localStorage.getItem('celestia_v2_pull_budget')!);
    expect(upgradedBudget.consecutiveLossCount).toBe(0);
    expect(upgradedBudget.characterPity).toBe(89);
    expect(upgradedBudget.weaponPity).toBe(79);
    expect(upgradedBudget.weaponFatePoints).toBe(1);
  });

  it('is strictly idempotent on subsequent invocations', () => {
    localStorage.setItem(SCHEMA_VERSION_KEY, '2');
    localStorage.setItem('celestia_v2_raw_weapons', JSON.stringify([]));

    const result = migrateStorageIfNeeded();
    expect(result.migrated).toBe(false);
    expect(result.fromVersion).toBe(2);
    expect(result.toVersion).toBe(2);

    // Does not overwrite or recreate celestia_backup_v1 if already v2
    expect(localStorage.getItem('celestia_backup_v1')).toBeNull();
  });

  it('creates and restores safety snapshots with rollbackToBackup', () => {
    localStorage.setItem('celestia_v2_active_uid', '800000001');
    localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Mavuika']));

    const snapshotOk = createSafetySnapshot('celestia_test_snapshot');
    expect(snapshotOk).toBe(true);
    expect(localStorage.getItem('celestia_test_snapshot')).not.toBeNull();

    // Mutate state and add a new key that was NOT in the snapshot
    localStorage.setItem('celestia_v2_active_uid', '999999999');
    localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Furina', 'Bennett']));
    localStorage.setItem('celestia_v2_custom_abyss', JSON.stringify({ custom: true }));

    // Rollback
    const rollbackOk = rollbackToBackup('celestia_test_snapshot');
    expect(rollbackOk).toBe(true);

    expect(localStorage.getItem('celestia_v2_active_uid')).toBe('800000001');
    expect(JSON.parse(localStorage.getItem('celestia_v2_owned_roster')!)).toEqual(['Mavuika']);
    // Newly introduced keys must be completely removed upon rollback
    expect(localStorage.getItem('celestia_v2_custom_abyss')).toBeNull();
  });

  it('rejects prototype pollution attempts during rollback', () => {
    localStorage.setItem(
      'celestia_malicious_snapshot',
      JSON.stringify({
        celestia_v2_active_uid: '123456789',
        __proto__: { polluted: true },
        constructor: { evil: true },
      }),
    );

    const rollbackOk = rollbackToBackup('celestia_malicious_snapshot');
    expect(rollbackOk).toBe(true);
    expect(localStorage.getItem('celestia_v2_active_uid')).toBe('123456789');
    expect((Object.prototype as any).polluted).toBeUndefined();
  });

  it('returns false when attempting to rollback from non-existent backup key', () => {
    const rollbackOk = rollbackToBackup('non_existent_key');
    expect(rollbackOk).toBe(false);
  });

  it('sanitizePullBudget sanitizes and clamps fields while strictly preserving M8 fields', () => {
    const fullM8Budget = {
      primogems: 32000,
      fates: 25,
      characterPity: 50,
      characterGuaranteed: true,
      consecutiveLossCount: 2,
      weaponPity: 40,
      weaponGuaranteed: true,
      weaponFatePoints: 1,
      chronicledPity: 35,
      chronicledFatePoints: 1,
      includeCashback: true,
    };

    const sanitized = sanitizePullBudget(fullM8Budget);
    expect(sanitized).toEqual(fullM8Budget);

    // Clamps invalid out-of-range values safely
    const outOfRange = {
      primogems: -500,
      fates: -10,
      characterPity: 150,
      characterGuaranteed: 'not-a-bool' as any,
      consecutiveLossCount: 99,
      weaponPity: 999,
      weaponGuaranteed: true,
      weaponFatePoints: 5,
      chronicledPity: 120,
      chronicledFatePoints: 2,
      includeCashback: true,
    };

    const clamped = sanitizePullBudget(outOfRange);
    expect(clamped.primogems).toBe(0);
    expect(clamped.fates).toBe(0);
    expect(clamped.characterPity).toBe(89);
    expect(clamped.characterGuaranteed).toBe(false);
    expect(clamped.consecutiveLossCount).toBe(5);
    expect(clamped.weaponPity).toBe(79);
    expect(clamped.weaponGuaranteed).toBe(true);
    expect(clamped.weaponFatePoints).toBe(1);
    expect(clamped.chronicledPity).toBe(89);
    expect(clamped.chronicledFatePoints).toBe(1);
    expect(clamped.includeCashback).toBe(true);
  });

  it('aborts migration without modifying data if pre-migration safety snapshot fails', () => {
    // Setup legacy data
    localStorage.setItem('celestia_v2_active_uid', '800000001');
    localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Mavuika']));

    // Simulate quota error on snapshot creation
    const originalSetItem = localStorage.setItem;
    localStorage.setItem = vi.fn((key: string, val: string) => {
      if (key === 'celestia_backup_v1') {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return originalSetItem(key, val);
    });

    const result = migrateStorageIfNeeded();
    expect(result.migrated).toBe(false);
    expect(result.status).toBe('aborted_snapshot_quota');
    expect(result.error).toContain('Unable to create pre-migration safety snapshot');

    // Storage should not have been updated to schema version 2
    expect(localStorage.getItem(SCHEMA_VERSION_KEY)).toBeNull();
    // Existing data remains untouched
    expect(localStorage.getItem('celestia_v2_active_uid')).toBe('800000001');

    localStorage.setItem = originalSetItem;
  });

  it('refuses to overwrite or downgrade unsupported future schema versions', () => {
    localStorage.setItem(SCHEMA_VERSION_KEY, '999');
    localStorage.setItem('celestia_v2_active_uid', '800000009');

    const result = migrateStorageIfNeeded();
    expect(result.migrated).toBe(false);
    expect(result.status).toBe('unsupported_future_version');
    expect(result.fromVersion).toBe(999);
    expect(localStorage.getItem(SCHEMA_VERSION_KEY)).toBe('999');
    expect(localStorage.getItem('celestia_v2_active_uid')).toBe('800000009');
  });

  it('rolls back completely when mid-migration write fails', () => {
    const originalWeapons = [{ id: 'w1', key: 'pjws', name: 'PJWS', level: 90, refinement: 1 }];
    localStorage.setItem('celestia_v2_raw_weapons', JSON.stringify(originalWeapons));
    localStorage.setItem('celestia_v2_roster_profiles', JSON.stringify({ Xiao: { id: 'Xiao', level: 90, constellation: 0 } }));

    const originalSetItem = localStorage.setItem;
    let failedOnce = false;
    localStorage.setItem = vi.fn((key: string, val: string) => {
      if (!failedOnce && key === 'celestia_v2_roster_profiles' && val.includes('Xiao')) {
        failedOnce = true;
        throw new Error('Disk failure mid-migration');
      }
      return originalSetItem(key, val);
    });

    const result = migrateStorageIfNeeded();
    expect(result.migrated).toBe(false);
    expect(result.status).toBe('rolled_back_on_error');
    expect(localStorage.getItem(SCHEMA_VERSION_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem('celestia_v2_raw_weapons')!)[0].key).toBe('pjws');

    localStorage.setItem = originalSetItem;
  });

  it('skips redundant setItem on unchanged keys and restores small roster keys before large artifact keys during rollback', () => {
    const originalSetItem = localStorage.setItem;
    const writeOrder: string[] = [];
    try {
      localStorage.setItem('celestia_v2_active_uid', '800000111');
      localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Nefer', 'Furina']));
      localStorage.setItem('celestia_v2_raw_artifacts', JSON.stringify([{ id: 'keep', padding: 'x'.repeat(200) }]));
      expect(createSafetySnapshot('celestia_backup_pre_good_import')).toBe(true);

      // Mutate small and medium keys, keep large artifact key untouched -> unchanged key should skip setItem
      localStorage.setItem('celestia_v2_active_uid', '800000999');
      localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Nefer', 'Yelan', 'Zhongli']));
      localStorage.setItem = vi.fn((key: string, val: string) => {
        writeOrder.push(key);
        if (key === 'celestia_v2_raw_artifacts') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return originalSetItem(key, val);
      });

      const ok = rollbackToBackup('celestia_backup_pre_good_import');
      expect(ok).toBe(true);
      expect(writeOrder).toEqual(['celestia_v2_active_uid', 'celestia_v2_owned_roster']);
      expect(localStorage.getItem('celestia_v2_active_uid')).toBe('800000111');
      expect(JSON.parse(localStorage.getItem('celestia_v2_owned_roster')!)).toEqual(['Nefer', 'Furina']);
    } finally {
      localStorage.setItem = originalSetItem;
    }
  });

  it('restores smaller keys in ascending byte-length order even when a mutated large key hits QuotaExceededError', () => {
    const originalSetItem = localStorage.setItem;
    const writeOrder: string[] = [];
    try {
      localStorage.setItem('celestia_v2_active_uid', '800000111');
      localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Nefer', 'Furina']));
      localStorage.setItem('celestia_v2_raw_artifacts', JSON.stringify([{ id: 'orig', padding: 'x'.repeat(300) }]));
      expect(createSafetySnapshot('celestia_backup_pre_good_import')).toBe(true);

      // Mutate all 3 keys including deleting active_uid and corrupting raw_artifacts + inject corrupt snapshot entries
      const rawSnap = JSON.parse(localStorage.getItem('celestia_backup_pre_good_import')!);
      rawSnap.nonCelestiaForeignKey = 'should-not-write';
      rawSnap.celestia_backup_nested = 'should-not-overwrite-backup';
      rawSnap.celestia_v2_corrupt_num = 12345;
      originalSetItem('celestia_backup_pre_good_import', JSON.stringify(rawSnap));

      localStorage.removeItem('celestia_v2_active_uid');
      localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Yelan']));
      localStorage.setItem('celestia_v2_raw_artifacts', JSON.stringify([{ id: 'mutated', padding: 'y'.repeat(100) }]));

      localStorage.setItem = vi.fn((key: string, val: string) => {
        writeOrder.push(key);
        if (key === 'celestia_v2_raw_artifacts') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return originalSetItem(key, val);
      });

      const ok = rollbackToBackup('celestia_backup_pre_good_import');
      expect(ok).toBe(false);
      // Smallest keys restored before celestia_v2_raw_artifacts threw; foreign/backup/non-string keys ignored
      expect(writeOrder).toEqual([
        'celestia_v2_active_uid',
        'celestia_v2_owned_roster',
        'celestia_v2_raw_artifacts',
      ]);
      expect(localStorage.getItem('celestia_v2_active_uid')).toBe('800000111');
      expect(JSON.parse(localStorage.getItem('celestia_v2_owned_roster')!)).toEqual(['Nefer', 'Furina']);
      expect(localStorage.getItem('nonCelestiaForeignKey')).toBeNull();
    } finally {
      localStorage.setItem = originalSetItem;
    }
  });
});
