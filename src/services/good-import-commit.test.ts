import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  parseGOODJSON,
  mapGOODToCelestiaProfiles,
  computeGOODImportDiff,
  MAX_GOOD_JSON_BYTES,
} from './good-parser';
import { applyGOODImportTransaction } from './good-import-commit';
import { getSavedArtifacts, getSavedProfiles, getSavedWeapons, saveArtifacts, saveProfiles, saveWeapons } from './storage';
import { parseEnkaPayload, fetchShowcaseFromEnka } from './enka';

describe('M10.3 GOOD Validation, Diff Preview, Atomic Commit & Enka Safety', () => {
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

  it('rejects oversized GOOD files > 10 MB before JSON.parse', () => {
    const oversized = 'x'.repeat(MAX_GOOD_JSON_BYTES + 100);
    const res = parseGOODJSON(oversized);
    expect(res.success).toBe(false);
    expect(res.error).toContain('10 MB');
  });

  it('preserves talents up to level 15 and rejects non-canonical character IDs', () => {
    const payload = {
      format: 'GOOD',
      version: 2,
      source: 'Test',
      characters: [
        {
          key: 'Furina',
          level: 90,
          constellation: 6,
          talent: { auto: 10, skill: 13, burst: 15 },
        },
        {
          key: 'FakeNonExistentChar',
          level: 90,
          constellation: 0,
        },
      ],
      weapons: [],
      artifacts: [],
    };
    const mapped = mapGOODToCelestiaProfiles(payload);
    expect(mapped.profiles.Furina.talents).toEqual({ auto: 10, skill: 13, burst: 15 });
    expect(mapped.profiles.FakeNonExistentChar).toBeUndefined();
    expect(mapped.rejectedCharacters).toEqual(['FakeNonExistentChar']);
  });

  it('computes accurate diff counts and preserves existing artifacts in merge mode', () => {
    const existingProfiles = {
      Bennett: { id: 'Bennett', level: 90, constellation: 6 },
    };
    const existingWeapons = [
      { id: 'w-keep', key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 5, rarity: 4 },
    ];
    const existingArtifacts = [
      {
        id: 'manual-art-1',
        setKey: 'NoblesseOblige',
        slotKey: 'flower',
        rarity: 5,
        level: 20,
        mainStatKey: 'hp',
        substats: [{ key: 'enerRech_', value: 18.1 }],
      },
    ];
    saveProfiles(existingProfiles);
    saveWeapons(existingWeapons);
    saveArtifacts(existingArtifacts);

    const parsed = mapGOODToCelestiaProfiles({
      format: 'GOOD',
      version: 2,
      source: 'Test',
      characters: [
        { key: 'Furina', level: 90, constellation: 2, talent: { auto: 6, skill: 10, burst: 10 } },
      ],
      weapons: [
        { key: 'SplendorOfTranquilWaters', level: 90, refinement: 1, location: 'Furina', lock: true },
      ],
      artifacts: [
        {
          setKey: 'GoldenTroupe',
          slotKey: 'plume',
          rarity: 5,
          level: 20,
          mainStatKey: 'atk',
          substats: [
            { key: 'critRate_', value: 7.0 },
            { key: 'critDMG_', value: 14.0 },
            { key: 'atk_', value: 9.9 },
            { key: 'enerRech_', value: 11.0 },
          ],
          location: 'Furina',
        },
      ],
    });

    const diff = computeGOODImportDiff(
      { profiles: existingProfiles, weapons: existingWeapons, artifacts: existingArtifacts },
      parsed,
      false
    );
    expect(diff.newCharacters).toBe(1);
    expect(diff.newArtifacts).toBe(1);
    expect(diff.replacedArtifacts).toBe(0);

    const tx = applyGOODImportTransaction({
      existingProfiles,
      existingWeapons,
      parsedResult: parsed,
      overwriteAll: false,
      sourceName: 'test.json',
    });
    expect(tx.success).toBe(true);
    expect(Object.keys(getSavedProfiles())).toEqual(['Bennett', 'Furina']);
    expect(getSavedArtifacts().length).toBe(2);
    expect(getSavedWeapons().length).toBe(2);
  });

  it('rolls back entire import cleanly when artifact write fails mid-transaction', () => {
    const existingProfiles = {
      Bennett: { id: 'Bennett', level: 90, constellation: 6 },
    };
    const existingWeapons = [
      { id: 'w-keep', key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 5, rarity: 4 },
    ];
    saveProfiles(existingProfiles);
    saveWeapons(existingWeapons);

    const originalSetItem = localStorage.setItem;
    let blockArtifactWrite = true;
    localStorage.setItem = vi.fn((key: string, val: string) => {
      if (blockArtifactWrite && key === 'celestia_v2_raw_artifacts') {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return (originalSetItem as (k: string, v: string) => void)(key, val);
    });

    const parsed = mapGOODToCelestiaProfiles({
      format: 'GOOD',
      version: 2,
      source: 'Test',
      characters: [{ key: 'Furina', level: 90, constellation: 2 }],
      weapons: [{ key: 'SplendorOfTranquilWaters', level: 90, refinement: 1, location: 'Furina' }],
      artifacts: [
        {
          setKey: 'GoldenTroupe',
          slotKey: 'flower',
          rarity: 5,
          level: 20,
          mainStatKey: 'hp',
          substats: [],
        },
      ],
    });

    const tx = applyGOODImportTransaction({
      existingProfiles,
      existingWeapons,
      parsedResult: parsed,
      overwriteAll: false,
    });
    blockArtifactWrite = false;

    expect(tx.success).toBe(false);
    if (!tx.success) {
      expect(tx.rolledBack).toBe(true);
      expect(tx.error.code).toBe('ERR_STORAGE_QUOTA');
    }
    // Original roster & weapons restored without partial import contamination
    expect(Object.keys(getSavedProfiles())).toEqual(['Bennett']);
    expect(getSavedWeapons().map((w) => w.id)).toEqual(['w-keep']);
  });

  it('aborts import before any mutation when snapshot creation hits quota limit', () => {
    const existingProfiles = { Bennett: { id: 'Bennett', level: 90, constellation: 6 } };
    saveProfiles(existingProfiles);

    const originalSetItem = localStorage.setItem;
    localStorage.setItem = vi.fn((key: string, val: string) => {
      if (key === 'celestia_backup_pre_good_import') {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return (originalSetItem as (k: string, v: string) => void)(key, val);
    });

    const parsed = mapGOODToCelestiaProfiles({
      format: 'GOOD',
      version: 2,
      source: 'Test',
      characters: [{ key: 'Furina', level: 90, constellation: 0 }],
    });

    const tx = applyGOODImportTransaction({
      existingProfiles,
      existingWeapons: [],
      parsedResult: parsed,
      overwriteAll: true,
    });

    expect(tx.success).toBe(false);
    if (!tx.success) {
      expect(tx.abortedOnSnapshot).toBe(true);
      expect(tx.rolledBack).toBe(false);
    }
    expect(Object.keys(getSavedProfiles())).toEqual(['Bennett']);
  });

  it('rejects non-object Enka responses as success: false and honors proxy timeouts/status', async () => {
    expect(parseEnkaPayload(null).success).toBe(false);
    expect(parseEnkaPayload([]).success).toBe(false);
    expect(parseEnkaPayload('corrupt').success).toBe(false);

    // Primary throws CORS TypeError; fallback proxy returns 502 Bad Gateway
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('allorigins.win')) {
        return {
          ok: false,
          status: 502,
          headers: new Headers(),
        } as Response;
      }
      throw new TypeError('Failed to fetch');
    });

    const res = await fetchShowcaseFromEnka('800000001');
    expect(res.success).toBe(false);
    expect(res.error).toContain('Could not connect');
  });
});
