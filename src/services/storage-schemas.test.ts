import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  KNOWN_STORAGE_KEYS,
} from './storage-migration';
import {
  STORAGE_SCHEMA_CATALOG,
  inspectJsonStorageKey,
  validateProfilesMap,
  validateRosterArray,
  validateWeaponsArray,
  validateArtifactsArray,
} from './storage-schemas';
import {
  getSavedProfiles,
  saveProfiles,
  saveProfilesResult,
  readProfilesResult,
  readArtifactsResult,
  readWeaponsResult,
} from './storage';

describe('M10.2 Storage Schema Validation, Quarantine & Atomic Writes', () => {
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

  it('documents every KNOWN_STORAGE_KEYS entry inside STORAGE_SCHEMA_CATALOG', () => {
    const documented = new Set(STORAGE_SCHEMA_CATALOG.map((spec) => spec.key));
    for (const key of KNOWN_STORAGE_KEYS) {
      expect(documented.has(key)).toBe(true);
    }
  });

  it('quarantines unknown character IDs, prototype keys, and duplicates cleanly', () => {
    const validIds = new Set(['Furina', 'Bennett']);
    const rosterCheck = validateRosterArray(['Furina', 'BogusHero', 'Furina', '__proto__', 123], validIds);
    expect(rosterCheck.valid).toBe(true);
    expect(rosterCheck.value).toEqual(['Furina']);
    expect(rosterCheck.quarantinedCount).toBe(4);

    const parsedUnsafe = JSON.parse(
      '{"Furina":{"id":"Furina","level":95,"constellation":9,"talents":{"auto":18,"skill":10,"burst":10}},"UnknownHero":{"id":"UnknownHero","level":90,"constellation":0},"__proto__":{"polluted":true}}'
    );
    const profCheck = validateProfilesMap(parsedUnsafe, validIds);
    expect(profCheck.valid).toBe(true);
    expect(Object.keys(profCheck.value)).toEqual(['Furina']);
    expect(profCheck.value.Furina.level).toBe(90);
    expect(profCheck.value.Furina.constellation).toBe(6);
    expect(profCheck.value.Furina.talents?.auto).toBe(15);
    expect(profCheck.quarantinedCount).toBe(2);
  });

  it('validates weapons and artifacts, quarantining missing fields, duplicates, and NaN substats', () => {
    const weaponRes = validateWeaponsArray([
      { id: 'w1', key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 5, rarity: 4 },
      { id: 'w1', key: 'FavoniusSword', name: 'Duplicate', level: 90, refinement: 1, rarity: 4 },
      { id: 'w2', level: 90 }, // missing key
    ]);
    expect(weaponRes.value).toHaveLength(1);
    expect(weaponRes.quarantinedCount).toBe(2);

    const artifactRes = validateArtifactsArray([
      {
        id: 'a1',
        setKey: 'GoldenTroupe',
        slotKey: 'flower',
        mainStatKey: 'hp',
        rarity: 5,
        level: 25,
        substats: [
          { key: 'critRate_', value: 7.4 },
          { key: 'critDMG_', value: Number.NaN },
        ],
      },
      { setKey: '', slotKey: 'plume', mainStatKey: 'atk' }, // missing setKey
    ]);
    expect(artifactRes.value).toHaveLength(1);
    expect(artifactRes.value[0].level).toBe(20);
    expect(artifactRes.value[0].substats).toEqual([{ key: 'critRate_', value: 7.4 }]);
    expect(artifactRes.quarantinedCount).toBe(1);
  });

  it('preserves raw malformed localStorage key instead of silently deleting it on corrupt read', () => {
    store['celestia_v2_roster_profiles'] = '{corrupt-json';
    store['celestia_v2_raw_artifacts'] = '{"not":"an-array"}';
    store['celestia_v2_raw_weapons'] = '12345';

    const profInspect = readProfilesResult();
    expect(profInspect.status).toBe('corrupt');
    expect(profInspect.error?.code).toBe('ERR_STORAGE_CORRUPT');
    expect(store['celestia_v2_roster_profiles']).toBe('{corrupt-json');

    const artInspect = readArtifactsResult();
    expect(artInspect.status).toBe('corrupt');
    expect(store['celestia_v2_raw_artifacts']).toBe('{"not":"an-array"}');

    const wepInspect = readWeaponsResult();
    expect(wepInspect.status).toBe('corrupt');
    expect(getSavedProfiles()).toEqual({});
  });

  it('rolls back profiles key if syncing roster key throws QuotaExceededError', () => {
    const initial = { Furina: { id: 'Furina', level: 90, constellation: 0 } };
    expect(saveProfiles(initial)).toBe(true);
    const initialSerialized = store['celestia_v2_roster_profiles'];

    const originalSetItem = localStorage.setItem;
    vi.stubGlobal('localStorage', {
      ...localStorage,
      setItem: vi.fn((k: string, v: string) => {
        if (k === 'celestia_v2_owned_roster') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return (originalSetItem as (k: string, v: string) => void)(k, v);
      }),
    });

    const next = {
      ...initial,
      Bennett: { id: 'Bennett', level: 90, constellation: 6 },
    };
    const res = saveProfilesResult(next);
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe('QUOTA_EXCEEDED');
    // Atomic rollback: celestia_v2_roster_profiles stays matched to prior saved state
    expect(store['celestia_v2_roster_profiles']).toBe(initialSerialized);
  });

  it('reports unavailable storage cleanly when localStorage is absent', () => {
    vi.stubGlobal('localStorage', undefined);
    const inspected = inspectJsonStorageKey(
      'celestia_v2_roster_profiles',
      {},
      (p) => validateProfilesMap(p),
      'test'
    );
    expect(inspected.status).toBe('unavailable');
    expect(inspected.error?.code).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});
