import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { ArtifactPiece, OwnedCharacterProfile, OwnedWeapon } from '../types/genshin';
import {
  DEFAULT_ENKA_ENRICHMENT_OPTIONS,
  PRE_ENKA_ENRICH_SNAPSHOT_KEY,
  applyEnkaEnrichmentTransaction,
  buildEnkaEnrichmentPayload,
  parseEnkaShowcaseGear,
} from './enka-showcase-parser';
import { indexArtifactInventory } from '../engines/artifact-inventory';
import { resolveTeamBuilds } from '../engines/character-build-resolver';
import {
  clearStorageReadCache,
  getSavedArtifacts,
  getSavedProfiles,
  getSavedWeapons,
  rollbackToBackup,
  saveArtifacts,
  saveProfiles,
  saveWeapons,
} from './storage';

function makeEnkaRelic(
  equipType: 'EQUIP_BRACER' | 'EQUIP_NECKLACE' | 'EQUIP_SHOES' | 'EQUIP_RING' | 'EQUIP_DRESS',
  setId: string,
  iconSlotNum: number,
  enkaLevel: number,
  mainPropId: string,
  substats: Array<{ appendPropId: string; statValue: number }>,
  rankLevel = 5,
) {
  return {
    itemId: Number(`${setId}${iconSlotNum}`),
    reliquary: {
      level: enkaLevel, // 1-indexed in Enka: 21 = +20, 17 = +16, 1 = +0
    },
    flat: {
      equipType,
      rankLevel,
      icon: `UI_RelicIcon_${setId}_${iconSlotNum}`,
      reliquaryMainstat: {
        mainPropId,
        statValue: 0,
      },
      reliquarySubstats: substats,
    },
  };
}

function makeXianglingShowcaseEntry() {
  // Valid 8-roll +20 5★ Emblem pieces matching SUBSTAT_ROLL_TIERS
  const validSubs = (mainProp: string) => [
    {
      appendPropId: mainProp === 'FIGHT_PROP_CRITICAL' ? 'FIGHT_PROP_ATTACK_PERCENT' : 'FIGHT_PROP_CRITICAL',
      statValue: mainProp === 'FIGHT_PROP_CRITICAL' ? 10.5 : 7.0,
    },
    { appendPropId: 'FIGHT_PROP_CRITICAL_HURT', statValue: 14.0 },
    {
      appendPropId: mainProp === 'FIGHT_PROP_CHARGE_EFFICIENCY' ? 'FIGHT_PROP_ELEMENT_MASTERY' : 'FIGHT_PROP_CHARGE_EFFICIENCY',
      statValue: mainProp === 'FIGHT_PROP_CHARGE_EFFICIENCY' ? 42 : 11.0,
    },
    { appendPropId: 'FIGHT_PROP_HP_PERCENT', statValue: 10.5 },
  ];

  return {
    avatarId: 10000023, // Xiangling
    propMap: {
      '1002': { type: 1002, ival: '6', val: '6' }, // Ascension 6
      '4001': { type: 4001, ival: '90', val: '90' }, // Level 90
    },
    talentIdList: [231, 232, 233, 234, 235, 236], // C6
    skillLevelMap: {
      '10231': 6, // NA base 6
      '10232': 9, // Skill base 9 (C5 adds +3 in proudSkillExtraLevelMap)
      '10235': 10, // Burst base 10 (C3 adds +3 in proudSkillExtraLevelMap)
    },
    proudSkillExtraLevelMap: {
      '2332': 3, // C5 +3 bonus — must NOT be baked into base talents
      '2339': 3, // C3 +3 bonus — must NOT be baked into base talents
    },
    equipList: [
      {
        itemId: 13415,
        weapon: {
          level: 90,
          promoteLevel: 6,
          affixMap: { '113415': 4 }, // 0-indexed 4 => R5
        },
        flat: {
          icon: 'UI_EquipIcon_Pole_Mori', // "The Catch"
          rankLevel: 4,
        },
      },
      makeEnkaRelic('EQUIP_BRACER', '15020', 4, 21, 'FIGHT_PROP_HP', validSubs('FIGHT_PROP_HP')),
      makeEnkaRelic('EQUIP_NECKLACE', '15020', 2, 21, 'FIGHT_PROP_ATTACK', validSubs('FIGHT_PROP_ATTACK')),
      makeEnkaRelic('EQUIP_SHOES', '15020', 5, 21, 'FIGHT_PROP_CHARGE_EFFICIENCY', validSubs('FIGHT_PROP_CHARGE_EFFICIENCY')),
      makeEnkaRelic('EQUIP_RING', '15020', 1, 21, 'FIGHT_PROP_FIRE_ADD_HURT', validSubs('FIGHT_PROP_FIRE_ADD_HURT')),
      makeEnkaRelic('EQUIP_DRESS', '15020', 3, 21, 'FIGHT_PROP_CRITICAL', validSubs('FIGHT_PROP_CRITICAL')),
    ],
  };
}

function makeAyakaShowcaseEntry() {
  return {
    avatarId: 10000002, // Kamisato Ayaka (non-monotonic SkillOrder: [10024, 10018, 10019])
    propMap: {
      '1002': { type: 1002, ival: '5', val: '5' },
      '4001': { type: 4001, ival: '80', val: '80' },
    },
    talentIdList: [21, 22], // C2
    skillLevelMap: {
      '10018': 8, // Elemental Skill
      '10019': 10, // Elemental Burst
      '10024': 9, // Normal Attack (higher skill ID!)
    },
    equipList: [
      {
        itemId: 11509,
        weapon: {
          level: 90,
          promoteLevel: 6,
          affixMap: { '111509': 0 }, // R1
        },
        flat: {
          icon: 'UI_EquipIcon_Sword_Narukami', // Mistsplitter Reforged
          rankLevel: 5,
        },
      },
      makeEnkaRelic('EQUIP_BRACER', '14001', 4, 17, 'FIGHT_PROP_HP', [], 4), // 4* +16 (17-1)
    ],
  };
}

describe('Phase 2: Enka Showcase Gear Parser & Non-Destructive Enrichment', () => {
  let store: Record<string, string> = {};
  let failOnKey: string | null = null;

  beforeEach(() => {
    store = {};
    failOnKey = null;
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k: string) => store[k] ?? null),
      setItem: vi.fn((k: string, v: string) => {
        if (failOnKey && k === failOnKey) {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        }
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
    clearStorageReadCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    failOnKey = null;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deterministically parses weapon stems, relic set IDs, 1-indexed levels, refinement, FIGHT_PROP_*, base talents, Ayaka SkillOrder, and Traveler skillDepotId', () => {
    const parsed = parseEnkaShowcaseGear([
      makeXianglingShowcaseEntry(),
      makeAyakaShowcaseEntry(),
      {
        avatarId: 10000007, // Lumine
        skillDepotId: 703, // Hydro Traveler
        propMap: { '4001': { val: '85' }, '1002': { val: '6' } },
        talentIdList: [1, 2, 3],
        equipList: [],
      },
      {
        avatarId: 10000005, // Aether
        skillDepotId: 502, // Pyro Traveler
        propMap: { '4001': { val: '90' }, '1002': { val: '6' } },
        talentIdList: [1, 2, 3, 4, 5, 6],
        equipList: [],
      },
      {
        avatarId: 10000005, // Aether
        skillDepotId: 505, // Cryo Traveler (store/gi/avatars.json)
        propMap: { '4001': { val: '90' }, '1002': { val: '6' } },
        talentIdList: [1, 2, 3, 4],
        equipList: [],
      },
    ]);

    expect(parsed.showcaseCharactersCount).toBe(5);
    expect(parsed.unmappedWeapons).toEqual([]);
    expect(parsed.unmappedArtifacts).toEqual([]);
    expect(parsed.unmappedProps).toEqual([]);
    expect(parsed.rejectedArtifacts).toEqual([]);

    // Xiangling: C6, Lv.90 A6, base talents 6/9/10 (excluding C3/C5 +3 from proudSkillExtraLevelMap)
    const xl = parsed.goodResult.profiles.Xiangling;
    expect(xl).toBeDefined();
    expect(xl.level).toBe(90);
    expect(xl.ascension).toBe(6);
    expect(xl.constellation).toBe(6);
    expect(xl.talents).toEqual({ auto: 6, skill: 9, burst: 10 });
    expect(xl.weapon?.key).toBe('TheCatch');
    expect(xl.weapon?.refinement).toBe(5);
    expect(xl.weapon?.level).toBe(90);

    // 5 Emblem artifacts converted from 21 -> 20 with exact FIGHT_PROP_* keys
    const xlArts = parsed.goodResult.rawArtifacts.filter((a) => a.location === 'Xiangling');
    expect(xlArts).toHaveLength(5);
    expect(xlArts.every((a) => a.setKey === 'Emblem of Severed Fate' && a.level === 20)).toBe(true);
    expect(xlArts.map((a) => a.slotKey).sort()).toEqual(['circlet', 'flower', 'goblet', 'plume', 'sands']);
    expect(xlArts.find((a) => a.slotKey === 'sands')?.mainStatKey).toBe('enerRech_');
    expect(xlArts.find((a) => a.slotKey === 'goblet')?.mainStatKey).toBe('pyro_dmg_');
    expect(xlArts.find((a) => a.slotKey === 'circlet')?.mainStatKey).toBe('critRate_');

    // Kamisato Ayaka: verified non-monotonic SkillOrder [10024, 10018, 10019] -> 9/8/10
    const ayaka = parsed.goodResult.profiles.KamisatoAyaka;
    expect(ayaka.talents).toEqual({ auto: 9, skill: 8, burst: 10 });
    expect(ayaka.weapon?.key).toBe('MistsplitterReforged');
    expect(ayaka.weapon?.refinement).toBe(1);
    const ayakaFlower = parsed.goodResult.rawArtifacts.find((a) => a.location === 'KamisatoAyaka');
    expect(ayakaFlower?.setKey).toBe('Blizzard Strayer');
    expect(ayakaFlower?.rarity).toBe(4);
    expect(ayakaFlower?.level).toBe(16);

    // Traveler skillDepotId mapping
    expect(parsed.goodResult.profiles.TravelerHydro?.level).toBe(85);
    expect(parsed.goodResult.profiles.TravelerPyro?.constellation).toBe(6);
    expect(parsed.goodResult.profiles.TravelerCryo?.constellation).toBe(4);

    // Amber (10000021): non-monotonic SkillOrder [10041, 10032, 10017] in store/gi/avatars.json
    // Ascending sort would wrongly swap NA (10041) and Burst (10017); proudSkillExtraLevelMap must stay excluded.
    const parsedAmber = parseEnkaShowcaseGear([
      {
        avatarId: 10000021,
        propMap: { '4001': { val: '90' }, '1002': { val: '6' } },
        talentIdList: [211, 212, 213, 214, 215, 216], // C6
        skillLevelMap: {
          '10017': 10, // Elemental Burst (lowest numeric ID!)
          '10032': 8, // Elemental Skill
          '10041': 6, // Normal Attack (highest numeric ID!)
        },
        proudSkillExtraLevelMap: {
          '2132': 3, // C5 Skill +3 bonus — must NOT be baked in
          '2139': 3, // C3 Burst +3 bonus — must NOT be baked in
        },
        equipList: [],
      },
    ]);
    expect(parsedAmber.goodResult.profiles.Amber?.talents).toEqual({
      auto: 6,
      skill: 8,
      burst: 10,
    });
    expect(parsedAmber.warnings).toEqual([]);

    // Lumine Cryo Traveler skillDepotId (705)
    const parsedLumineCryo = parseEnkaShowcaseGear([
      {
        avatarId: 10000007, // Lumine
        skillDepotId: 705, // Cryo Traveler (store/gi/avatars.json)
        propMap: { '4001': { val: '80' }, '1002': { val: '5' } },
        talentIdList: [1, 2],
        equipList: [],
      },
    ]);
    expect(parsedLumineCryo.goodResult.profiles.TravelerCryo?.level).toBe(80);
    expect(parsedLumineCryo.goodResult.profiles.TravelerCryo?.constellation).toBe(2);

    // Dual-avatarId SkillOrder verification for ALL 7 Traveler elements × Aether (10000005) & Lumine (10000007)
    // sourced from EnkaNetwork/API-docs `store/gi/avatars.json` (NA ID > Skill/Burst IDs + C3/C5 extras present)
    const travelerSkillCases: Array<{
      avatarId: number;
      skillDepotId: number;
      expectedCharId: string;
      naId: number;
      skillId: number;
      burstId: number;
    }> = [
      { avatarId: 10000005, skillDepotId: 502, expectedCharId: 'TravelerPyro', naId: 100541, skillId: 10097, burstId: 10098 },
      { avatarId: 10000005, skillDepotId: 503, expectedCharId: 'TravelerHydro', naId: 100542, skillId: 10087, burstId: 10088 },
      { avatarId: 10000005, skillDepotId: 504, expectedCharId: 'TravelerAnemo', naId: 100543, skillId: 10067, burstId: 10068 },
      { avatarId: 10000005, skillDepotId: 505, expectedCharId: 'TravelerCryo', naId: 100544, skillId: 10127, burstId: 10128 },
      { avatarId: 10000005, skillDepotId: 506, expectedCharId: 'TravelerGeo', naId: 100545, skillId: 10077, burstId: 10078 },
      { avatarId: 10000005, skillDepotId: 507, expectedCharId: 'TravelerElectro', naId: 100546, skillId: 10602, burstId: 10605 },
      { avatarId: 10000005, skillDepotId: 508, expectedCharId: 'TravelerDendro', naId: 100547, skillId: 10117, burstId: 10118 },
      { avatarId: 10000007, skillDepotId: 702, expectedCharId: 'TravelerPyro', naId: 100551, skillId: 10097, burstId: 10098 },
      { avatarId: 10000007, skillDepotId: 703, expectedCharId: 'TravelerHydro', naId: 100552, skillId: 10087, burstId: 10088 },
      { avatarId: 10000007, skillDepotId: 704, expectedCharId: 'TravelerAnemo', naId: 100553, skillId: 10067, burstId: 10068 },
      { avatarId: 10000007, skillDepotId: 705, expectedCharId: 'TravelerCryo', naId: 100554, skillId: 10127, burstId: 10128 },
      { avatarId: 10000007, skillDepotId: 706, expectedCharId: 'TravelerGeo', naId: 100555, skillId: 10077, burstId: 10078 },
      { avatarId: 10000007, skillDepotId: 707, expectedCharId: 'TravelerElectro', naId: 100556, skillId: 10602, burstId: 10605 },
      { avatarId: 10000007, skillDepotId: 708, expectedCharId: 'TravelerDendro', naId: 100557, skillId: 10117, burstId: 10118 },
    ];

    for (const tc of travelerSkillCases) {
      const res = parseEnkaShowcaseGear([
        {
          avatarId: tc.avatarId,
          skillDepotId: tc.skillDepotId,
          propMap: { '4001': { val: '90' }, '1002': { val: '6' } },
          talentIdList: [1, 2, 3, 4, 5, 6],
          // Assign distinct base levels so any swapped NA/Skill/Burst immediately fails.
          skillLevelMap: {
            [String(tc.skillId)]: 8,
            [String(tc.burstId)]: 10,
            [String(tc.naId)]: 6, // Higher ID than Skill & Burst!
          },
          proudSkillExtraLevelMap: {
            '5032': 3, // C3/C5 bonuses must NOT be baked into base talents
            '5039': 3,
          },
          equipList: [],
        },
      ]);
      expect(res.goodResult.profiles[tc.expectedCharId]?.talents).toEqual({
        auto: 6,
        skill: 8,
        burst: 10,
      });
    }

    // Team Optimizer integration: enriched Xiangling has zero missingWeapon / missingArtifacts / talentsInferred flags
    const inv = indexArtifactInventory(parsed.goodResult.rawArtifacts);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'KamisatoAyaka' },
        { characterId: 'TravelerHydro' },
        { characterId: 'TravelerPyro' },
      ],
      {
        profiles: parsed.goodResult.profiles,
        ownedWeapons: parsed.goodResult.rawWeapons,
        inventory: inv,
      },
    );
    const resolvedXl = team.members.find((m) => m.characterId === 'Xiangling')!;
    expect(resolvedXl.dataCompleteness.missingWeapon).toBe(false);
    expect(resolvedXl.dataCompleteness.hasCompleteArtifacts).toBe(true);
    expect(resolvedXl.dataCompleteness.talentsInferred).toBe(false);
    expect(resolvedXl.dataCompleteness.isEnkaProfileIncomplete).toBe(false);
  });

  it('guarantees re-sync idempotency (zero duplicate weapons or artifacts)', () => {
    const parsed = parseEnkaShowcaseGear([makeXianglingShowcaseEntry()]);
    const first = buildEnkaEnrichmentPayload(
      { profiles: {}, weapons: [], artifacts: [] },
      parsed,
      DEFAULT_ENKA_ENRICHMENT_OPTIONS,
    );
    expect(first.preview.addedCharacters).toBe(1);
    expect(first.preview.addedWeapons).toBe(1);
    expect(first.preview.addedArtifacts).toBe(5);

    const second = buildEnkaEnrichmentPayload(
      {
        profiles: first.mergedGoodResult.profiles,
        weapons: first.mergedGoodResult.rawWeapons,
        artifacts: first.mergedGoodResult.rawArtifacts as ArtifactPiece[],
      },
      parsed,
      DEFAULT_ENKA_ENRICHMENT_OPTIONS,
    );
    expect(second.preview.addedCharacters).toBe(0);
    expect(second.preview.updatedCharacters).toBe(0);
    expect(second.preview.skippedCharacters).toBe(1);
    expect(second.preview.addedWeapons).toBe(0);
    expect(second.preview.updatedWeapons).toBe(0);
    expect(second.preview.skippedWeapons).toBe(1);
    expect(second.preview.addedArtifacts).toBe(0);
    expect(second.preview.updatedArtifacts).toBe(0);
    expect(second.preview.skippedArtifacts).toBe(5);
    expect(second.mergedGoodResult.rawWeapons).toHaveLength(1);
    expect(second.mergedGoodResult.rawArtifacts).toHaveLength(5);
  });

  it('protects richer existing GOOD profiles/gear in default merge mode and moves replaced gear to bag on opt-in overwrite', () => {
    const existingProfiles: Record<string, OwnedCharacterProfile> = {
      Xiangling: {
        id: 'Xiangling',
        level: 90,
        ascension: 6,
        constellation: 6,
        talents: { auto: 8, skill: 10, burst: 10 },
        weapon: { key: 'StaffOfHoma', name: 'Staff of Homa', level: 90, refinement: 1, rarity: 5 },
      },
    };
    const existingWeapons: OwnedWeapon[] = [
      {
        id: 'good_homa_1',
        key: 'StaffOfHoma',
        name: 'Staff of Homa',
        level: 90,
        refinement: 1,
        rarity: 5,
        location: 'Xiangling',
      },
    ];
    const existingArtifacts: ArtifactPiece[] = [
      {
        id: 'good_xl_flower',
        slotKey: 'flower',
        setKey: 'Crimson Witch of Flames',
        rarity: 5,
        level: 20,
        mainStatKey: 'hp',
        substats: [
          { key: 'critRate_', value: 7.0 },
          { key: 'critDMG_', value: 14.0 },
          { key: 'enerRech_', value: 11.0 },
          { key: 'atk_', value: 10.5 },
        ],
        location: 'Xiangling',
      },
    ];

    const parsed = parseEnkaShowcaseGear([makeXianglingShowcaseEntry()]);

    // Default non-destructive mode preserves GOOD profile/weapon/flower, fills 4 missing artifact slots
    const safeMerged = buildEnkaEnrichmentPayload(
      { profiles: existingProfiles, weapons: existingWeapons, artifacts: existingArtifacts },
      parsed,
      DEFAULT_ENKA_ENRICHMENT_OPTIONS,
    );
    expect(safeMerged.mergedGoodResult.profiles.Xiangling.talents).toEqual({ auto: 8, skill: 10, burst: 10 });
    expect(safeMerged.mergedGoodResult.profiles.Xiangling.weapon?.key).toBe('StaffOfHoma');
    expect(safeMerged.preview.skippedCharacters).toBe(1);
    expect(safeMerged.preview.skippedWeapons).toBe(1);
    expect(safeMerged.preview.skippedArtifacts).toBe(1);
    expect(safeMerged.preview.addedArtifacts).toBe(4);
    expect(safeMerged.mergedGoodResult.rawArtifacts.find((a) => a.id === 'good_xl_flower')?.location).toBe('Xiangling');

    // Opt-in overwrite replaces equipped slot & moves previous weapon/artifact safely to bag (never deleted)
    const replaced = buildEnkaEnrichmentPayload(
      { profiles: existingProfiles, weapons: existingWeapons, artifacts: existingArtifacts },
      parsed,
      { overwriteProfiles: true, overwriteWeapons: true, overwriteArtifacts: true },
    );
    expect(replaced.mergedGoodResult.profiles.Xiangling.talents).toEqual({ auto: 6, skill: 9, burst: 10 });
    expect(replaced.mergedGoodResult.profiles.Xiangling.weapon?.key).toBe('TheCatch');
    const oldHoma = replaced.mergedGoodResult.rawWeapons.find((w) => w.id === 'good_homa_1');
    expect(oldHoma).toBeDefined();
    expect(oldHoma?.location).toBeUndefined();
    const oldFlower = replaced.mergedGoodResult.rawArtifacts.find((a) => a.id === 'good_xl_flower');
    expect(oldFlower).toBeDefined();
    expect(oldFlower?.location).toBeUndefined();
  });

  it('flags unmapped weapons/sets/props, unknown Traveler depotId, malformed/NaN payloads, and blocks prototype pollution', () => {
    const pollutedSkillMap = JSON.parse('{"__proto__":{"polluted":1},"constructor":5,"10231":6,"10232":7,"10235":8,"10239":4}');
    const parsed = parseEnkaShowcaseGear([
      null,
      'bad',
      { avatarId: Number.NaN },
      { avatarId: 10000005, skillDepotId: 9999, propMap: { '4001': { val: '90' } } },
      {
        avatarId: 10000023,
        propMap: { '4001': { val: 'NaN' } },
        skillLevelMap: pollutedSkillMap,
        equipList: [
          {
            itemId: 99999,
            weapon: { level: 90, promoteLevel: 6, affixMap: { constructor: 3 } },
            flat: { icon: 'UI_EquipIcon_Unknown_FutureWeapon' },
          },
          {
            itemId: 88888,
            reliquary: { level: 21 },
            flat: {
              equipType: 'EQUIP_BRACER',
              rankLevel: 5,
              icon: 'UI_RelicIcon_99999_4',
              reliquaryMainstat: { mainPropId: 'FIGHT_PROP_HP' },
              reliquarySubstats: [],
            },
          },
          {
            itemId: 77777,
            reliquary: { level: 21 },
            flat: {
              equipType: 'EQUIP_SHOES',
              rankLevel: 5,
              icon: 'UI_RelicIcon_15020_5',
              reliquaryMainstat: { mainPropId: 'FIGHT_PROP_UNKNOWN_STAT' },
              reliquarySubstats: [],
            },
          },
        ],
      },
    ]);

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(parsed.unmappedWeapons.some((w) => w.includes('UI_EquipIcon_Unknown_FutureWeapon'))).toBe(true);
    expect(parsed.unmappedArtifacts.some((a) => a.includes('99999'))).toBe(true);
    expect(parsed.unmappedProps).toContain('FIGHT_PROP_UNKNOWN_STAT');
    expect(parsed.warnings.some((w) => w.includes('skillDepotId'))).toBe(true);
    expect(parsed.warnings.some((w) => w.includes('4 entries'))).toBe(true);
  });

  it('commits atomically with rollback snapshot and restores original state on quota/write failure', () => {
    const initialProf: Record<string, OwnedCharacterProfile> = {
      Bennett: { id: 'Bennett', level: 90, constellation: 1 },
    };
    saveProfiles(initialProf);
    saveWeapons([]);
    saveArtifacts([]);

    const parsed = parseEnkaShowcaseGear([makeXianglingShowcaseEntry()]);

    // Simulate quota error mid-transaction on artifact write
    failOnKey = 'celestia_v2_raw_artifacts';

    const failed = applyEnkaEnrichmentTransaction({
      existingProfiles: getSavedProfiles(),
      existingWeapons: getSavedWeapons(),
      existingArtifacts: getSavedArtifacts() as ArtifactPiece[],
      parsed,
      options: DEFAULT_ENKA_ENRICHMENT_OPTIONS,
      nickname: 'TestPlayer',
    });

    failOnKey = null;
    clearStorageReadCache();

    expect(failed.success).toBe(false);
    if (!failed.success) {
      expect(failed.rolledBack).toBe(true);
    }
    expect(Object.keys(getSavedProfiles())).toEqual(['Bennett']);
    expect(getSavedWeapons()).toEqual([]);
    expect(getSavedArtifacts()).toEqual([]);

    // Successful apply + manual Undo rollback via PRE_ENKA_ENRICH_SNAPSHOT_KEY
    const ok = applyEnkaEnrichmentTransaction({
      existingProfiles: getSavedProfiles(),
      existingWeapons: getSavedWeapons(),
      existingArtifacts: getSavedArtifacts() as ArtifactPiece[],
      parsed,
      options: DEFAULT_ENKA_ENRICHMENT_OPTIONS,
      nickname: 'TestPlayer',
    });
    expect(ok.success).toBe(true);
    clearStorageReadCache();
    expect(getSavedProfiles().Xiangling?.weapon?.key).toBe('TheCatch');
    expect(getSavedArtifacts()).toHaveLength(5);

    expect(rollbackToBackup(PRE_ENKA_ENRICH_SNAPSHOT_KEY)).toBe(true);
    clearStorageReadCache();
    expect(Object.keys(getSavedProfiles())).toEqual(['Bennett']);
    expect(getSavedArtifacts()).toEqual([]);
  });
});
