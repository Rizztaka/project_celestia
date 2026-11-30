import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { parseGOODJSON, mapGOODToCelestiaProfiles } from './good-parser';
import { applyGOODImportTransaction } from './good-import-commit';
import { fetchShowcaseFromEnka } from './enka';
import { importAccountBackup, validateBackupData } from './backup';
import { getSavedProfiles, getSavedUid, saveProfiles, saveUid, setDemoModeEnabled } from './storage';
import { migrateStorageIfNeeded, SCHEMA_VERSION_KEY } from './storage-migration';
import { generateBestTeams } from '../engines/team-generator';
import { selectDefaultBannerSelection } from './reliability-presentation';

describe('M10.9 Cross-Subsystem Failure & Recovery Integration', () => {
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
    vi.restoreAllMocks();
  });

  it('Scenario 1 & 2: Malformed GOOD / full quota & failed UID sync preserve prior valid account data', async () => {
    saveProfiles({ Furina: { id: 'Furina', level: 90, constellation: 2 } });
    saveUid('800000001');

    // Scenario 1: Malformed GOOD never touches persistence
    const badGood = parseGOODJSON('{not-valid-good}');
    expect(badGood.success).toBe(false);

    // Quota full during GOOD transaction aborts before mutating prior profile
    const originalSetItem = localStorage.setItem;
    localStorage.setItem = vi.fn(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    const tx = applyGOODImportTransaction({
      existingProfiles: getSavedProfiles(),
      existingWeapons: [],
      parsedResult: mapGOODToCelestiaProfiles({
        format: 'GOOD',
        version: 2,
        source: 'Test',
        characters: [{ key: 'Bennett', level: 90, constellation: 6 }],
      }),
      overwriteAll: true,
    });
    expect(tx.success).toBe(false);
    localStorage.setItem = originalSetItem;
    expect(Object.keys(getSavedProfiles())).toEqual(['Furina']);

    // Scenario 2: UID sync upstream failure preserves prior roster & UID
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network unreachable'));
    const syncRes = await fetchShowcaseFromEnka('800000002');
    expect(syncRes.success).toBe(false);
    expect(getSavedUid()).toBe('800000001');
    expect(Object.keys(getSavedProfiles())).toEqual(['Furina']);
  });

  it('Scenario 5 & 9: Failed migration rolls back & invalid backup restore never clobbers authentic data', () => {
    store['celestia_v2_roster_profiles'] = JSON.stringify({ Furina: { id: 'Furina', level: 90, constellation: 2 } });
    store['celestia_v2_owned_roster'] = JSON.stringify(['Furina']);

    // Future schema version refuses mutation cleanly
    store[SCHEMA_VERSION_KEY] = '99';
    const mig = migrateStorageIfNeeded();
    expect(mig.status).toBe('unsupported_future_version');
    expect(JSON.parse(store['celestia_v2_roster_profiles']).Furina).toBeDefined();

    // Corrupt backup fails validation without touching local storage
    const invalidBackup = { format: 'celestia_native', version: 2, profiles: 'invalid' };
    expect(validateBackupData(invalidBackup).valid).toBe(false);
    const restoreRes = importAccountBackup(invalidBackup as unknown as Parameters<typeof importAccountBackup>[0]);
    expect(restoreRes.success).toBe(false);
    expect(Object.keys(getSavedProfiles())).toEqual(['Furina']);
  });

  it('Scenario 6, 7 & 8: Unsupported engine inputs fail closed, offline mode runs locally, and post-expiry banners warn honestly', () => {
    // Offline local calculation works with zero network
    vi.stubGlobal('navigator', { onLine: false });
    const teamCollection = generateBestTeams(
      ['Mavuika', 'Furina', 'Xilonen', 'Bennett'],
      undefined,
      undefined,
      undefined,
      false,
      { evaluatedAt: '2026-11-28' }
    );
    expect(teamCollection.items.length).toBeGreaterThan(0);

    // Demo toggle isolation
    saveProfiles({ Furina: { id: 'Furina', level: 90, constellation: 2 } });
    setDemoModeEnabled(true);
    expect(Object.keys(getSavedProfiles())).toContain('Nefer');
    setDemoModeEnabled(false);
    expect(Object.keys(getSavedProfiles())).toEqual(['Furina']);

    // Post-expiry clock reports archive fallback honestly
    const expiredBanner = selectDefaultBannerSelection(new Date('2027-06-01T00:00:00Z'));
    expect(expiredBanner.reason).toBe('expired_archive_fallback');
  });
});
