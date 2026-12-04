import { CANONICAL_CHARACTER_IDS } from '../../src/data/character-ids';
import { WEAPONS_CORE } from '../../src/data/weapons-core';
import type {
  ArtifactPiece,
  GOODData,
  OwnedCharacterProfile,
  OwnedWeapon,
  PullBudgetState,
} from '../../src/types/genshin';

export interface AccountSnapshotSeed {
  celestia_schema_version: string;
  celestia_v2_demo_mode: string;
  celestia_v2_active_uid?: string;
  celestia_v2_owned_roster?: string;
  celestia_v2_roster_profiles?: string;
  celestia_v2_raw_weapons?: string;
  celestia_v2_raw_artifacts?: string;
  celestia_v2_pull_budget?: string;
  celestia_v2_abyss_cycle_id?: string;
  celestia_v2_custom_abyss?: string;
}

const DEFAULT_PULL_BUDGET: PullBudgetState = {
  primogems: 14400,
  fates: 10,
  characterPity: 35,
  characterGuaranteed: false,
  consecutiveLossCount: 0,
  weaponPity: 10,
  weaponGuaranteed: false,
  weaponFatePoints: 0,
  chronicledPity: 0,
  chronicledFatePoints: 0,
  includeCashback: false,
};

function makeEquippedNeferArtifacts(prefix: string): ArtifactPiece[] {
  return [
    {
      id: `${prefix}_nefer_flower`,
      slotKey: 'flower',
      setKey: "Silken Moon's Serenade",
      rarity: 5,
      level: 20,
      mainStatKey: 'hp',
      substats: [
        { key: 'eleMas', value: 58 },
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'enerRech_', value: 11.0 },
      ],
      location: 'Nefer',
    },
    {
      id: `${prefix}_nefer_plume`,
      slotKey: 'plume',
      setKey: "Silken Moon's Serenade",
      rarity: 5,
      level: 20,
      mainStatKey: 'atk',
      substats: [
        { key: 'eleMas', value: 65 },
        { key: 'critRate_', value: 6.2 },
        { key: 'critDMG_', value: 14.8 },
        { key: 'enerRech_', value: 10.4 },
      ],
      location: 'Nefer',
    },
    {
      id: `${prefix}_nefer_sands`,
      slotKey: 'sands',
      setKey: "Silken Moon's Serenade",
      rarity: 5,
      level: 20,
      mainStatKey: 'eleMas',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'atk_', value: 9.9 },
      ],
      location: 'Nefer',
    },
    {
      id: `${prefix}_nefer_goblet`,
      slotKey: 'goblet',
      setKey: "Silken Moon's Serenade",
      rarity: 5,
      level: 20,
      mainStatKey: 'dendro_dmg_',
      substats: [
        { key: 'eleMas', value: 42 },
        { key: 'critRate_', value: 6.2 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'enerRech_', value: 10.4 },
      ],
      location: 'Nefer',
    },
    {
      id: `${prefix}_nefer_circlet`,
      slotKey: 'circlet',
      setKey: 'Emblem of Severed Fate',
      rarity: 5,
      level: 20,
      mainStatKey: 'critDMG_',
      substats: [
        { key: 'critRate_', value: 10.5 },
        { key: 'eleMas', value: 44 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'atk_', value: 5.3 },
      ],
      location: 'Nefer',
    },
  ];
}

function makeUnassignedArtifacts(count: number, prefix: string): ArtifactPiece[] {
  const slots: ArtifactPiece['slotKey'][] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
  const mainStats: Record<ArtifactPiece['slotKey'], string> = {
    flower: 'hp',
    plume: 'atk',
    sands: 'atk_',
    goblet: 'pyro_dmg_',
    circlet: 'critRate_',
  };
  const setKeys = [
    'Emblem of Severed Fate',
    'Obsidian Codex',
    'Scroll of the Hero of Cinder City',
    'Golden Troupe',
    'Crimson Witch of Flames',
  ];
  const out: ArtifactPiece[] = [];
  for (let i = 0; i < count; i++) {
    const slotKey = slots[i % slots.length];
    out.push({
      id: `${prefix}_bag_${i}`,
      slotKey,
      setKey: setKeys[i % setKeys.length],
      rarity: 5,
      level: 20,
      mainStatKey: mainStats[slotKey],
      substats:
        slotKey === 'circlet'
          ? [
              { key: 'critDMG_', value: 14.0 + (i % 5) * 4.2 },
              { key: 'enerRech_', value: 5.2 + (i % 3) * 4.5 },
              { key: 'eleMas', value: 21 + (i % 3) * 19 },
              { key: 'atk_', value: 4.7 + (i % 4) * 2.3 },
            ]
          : [
              { key: 'critRate_', value: 3.5 + (i % 4) * 2.1 },
              { key: 'critDMG_', value: 7.0 + (i % 5) * 4.2 },
              { key: 'enerRech_', value: 5.2 + (i % 3) * 4.5 },
              { key: 'eleMas', value: 21 + (i % 3) * 19 },
            ],
      location: '',
    });
  }
  return out;
}

const ACCOUNT_A_ROSTER = [
  'Nefer',
  'Lauma',
  'Furina',
  'Bennett',
  'Xiangling',
  'Xingqiu',
  'Mavuika',
  'Zhongli',
  'KaedeharaKazuha',
  'Xilonen',
  'Citlali',
];

const ACCOUNT_A_PROFILES: Record<string, OwnedCharacterProfile> = {
  Nefer: {
    id: 'Nefer',
    level: 90,
    constellation: 0,
    talents: { auto: 8, skill: 10, burst: 9 },
    weapon: {
      key: 'ReliquaryOfTruth',
      name: 'Reliquary of Truth',
      level: 90,
      refinement: 1,
      rarity: 5,
    },
  },
  Lauma: { id: 'Lauma', level: 90, constellation: 0, talents: { auto: 6, skill: 9, burst: 9 } },
  Furina: {
    id: 'Furina',
    level: 90,
    constellation: 1,
    talents: { auto: 6, skill: 10, burst: 10 },
    weapon: {
      key: 'SplendorOfTranquilWaters',
      name: 'Splendor of Tranquil Waters',
      level: 90,
      refinement: 1,
      rarity: 5,
    },
  },
  Bennett: {
    id: 'Bennett',
    level: 90,
    constellation: 6,
    talents: { auto: 1, skill: 8, burst: 13 },
    weapon: { key: 'FavoniusSword', name: 'Favonius Sword', level: 90, refinement: 5, rarity: 4 },
  },
  Xiangling: {
    id: 'Xiangling',
    level: 90,
    constellation: 6,
    talents: { auto: 1, skill: 9, burst: 13 },
    weapon: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5, rarity: 4 },
  },
  Xingqiu: { id: 'Xingqiu', level: 90, constellation: 6, talents: { auto: 1, skill: 9, burst: 12 } },
  Mavuika: {
    id: 'Mavuika',
    level: 90,
    constellation: 0,
    talents: { auto: 6, skill: 10, burst: 10 },
    weapon: {
      key: 'AThousandBlazingSuns',
      name: 'A Thousand Blazing Suns',
      level: 90,
      refinement: 1,
      rarity: 5,
    },
  },
  Zhongli: { id: 'Zhongli', level: 90, constellation: 0, talents: { auto: 1, skill: 10, burst: 9 } },
  KaedeharaKazuha: { id: 'KaedeharaKazuha', level: 90, constellation: 0 },
  Xilonen: { id: 'Xilonen', level: 90, constellation: 0 },
  Citlali: { id: 'Citlali', level: 90, constellation: 0 },
};

const ACCOUNT_A_WEAPONS: OwnedWeapon[] = [
  {
    id: 'acct_a_w_reliquary',
    key: 'ReliquaryOfTruth',
    name: 'Reliquary of Truth',
    level: 90,
    refinement: 1,
    rarity: 5,
    location: 'Nefer',
  },
  {
    id: 'acct_a_w_splendor',
    key: 'SplendorOfTranquilWaters',
    name: 'Splendor of Tranquil Waters',
    level: 90,
    refinement: 1,
    rarity: 5,
    location: 'Furina',
  },
  {
    id: 'acct_a_w_fav_sword',
    key: 'FavoniusSword',
    name: 'Favonius Sword',
    level: 90,
    refinement: 5,
    rarity: 4,
    location: 'Bennett',
  },
  {
    id: 'acct_a_w_catch',
    key: 'TheCatch',
    name: '"The Catch"',
    level: 90,
    refinement: 5,
    rarity: 4,
    location: 'Xiangling',
  },
  {
    id: 'acct_a_w_suns',
    key: 'AThousandBlazingSuns',
    name: 'A Thousand Blazing Suns',
    level: 90,
    refinement: 1,
    rarity: 5,
    location: 'Mavuika',
  },
  {
    id: 'acct_a_w_homa_bag',
    key: 'StaffOfHoma',
    name: 'Staff of Homa',
    level: 90,
    refinement: 1,
    rarity: 5,
    location: '',
  },
  {
    id: 'acct_a_w_sac_sword_bag',
    key: 'SacrificialSword',
    name: 'Sacrificial Sword',
    level: 90,
    refinement: 5,
    rarity: 4,
    location: '',
  },
  {
    id: 'acct_a_w_fav_lance_bag',
    key: 'FavoniusLance',
    name: 'Favonius Lance',
    level: 90,
    refinement: 5,
    rarity: 4,
    location: '',
  },
];

export const FIXTURE_ACCOUNT_A: AccountSnapshotSeed = {
  celestia_schema_version: '2',
  celestia_v2_demo_mode: 'false',
  celestia_v2_active_uid: '800000111',
  celestia_v2_owned_roster: JSON.stringify(ACCOUNT_A_ROSTER),
  celestia_v2_roster_profiles: JSON.stringify(ACCOUNT_A_PROFILES),
  celestia_v2_raw_weapons: JSON.stringify(ACCOUNT_A_WEAPONS),
  celestia_v2_raw_artifacts: JSON.stringify([
    ...makeEquippedNeferArtifacts('acct_a'),
    ...makeUnassignedArtifacts(35, 'acct_a'),
  ]),
  celestia_v2_pull_budget: JSON.stringify(DEFAULT_PULL_BUDGET),
  celestia_v2_abyss_cycle_id: 'cycle-7-2',
};

const ACCOUNT_B_ROSTER = ['Arlecchino', 'Yelan', 'KukiShinobu', 'Nahida', 'Sucrose', 'Diona'];
const ACCOUNT_B_PROFILES: Record<string, OwnedCharacterProfile> = {
  Arlecchino: {
    id: 'Arlecchino',
    level: 90,
    constellation: 1,
    weapon: {
      key: 'CrimsonMoonSSemblance',
      name: "Crimson Moon's Semblance",
      level: 90,
      refinement: 1,
      rarity: 5,
    },
  },
  Yelan: { id: 'Yelan', level: 90, constellation: 0 },
  KukiShinobu: { id: 'KukiShinobu', level: 90, constellation: 6 },
  Nahida: { id: 'Nahida', level: 90, constellation: 0 },
  Sucrose: { id: 'Sucrose', level: 80, constellation: 6 },
  Diona: { id: 'Diona', level: 80, constellation: 6 },
};
const ACCOUNT_B_WEAPONS: OwnedWeapon[] = [
  {
    id: 'acct_b_w_crimson',
    key: 'CrimsonMoonSSemblance',
    name: "Crimson Moon's Semblance",
    level: 90,
    refinement: 1,
    rarity: 5,
    location: 'Arlecchino',
  },
  {
    id: 'acct_b_w_aqua',
    key: 'AquaSimulacra',
    name: 'Aqua Simulacra',
    level: 90,
    refinement: 1,
    rarity: 5,
    location: 'Yelan',
  },
];

export const FIXTURE_ACCOUNT_B: AccountSnapshotSeed = {
  celestia_schema_version: '2',
  celestia_v2_demo_mode: 'false',
  celestia_v2_active_uid: '800000222',
  celestia_v2_owned_roster: JSON.stringify(ACCOUNT_B_ROSTER),
  celestia_v2_roster_profiles: JSON.stringify(ACCOUNT_B_PROFILES),
  celestia_v2_raw_weapons: JSON.stringify(ACCOUNT_B_WEAPONS),
  celestia_v2_raw_artifacts: JSON.stringify(makeUnassignedArtifacts(15, 'acct_b')),
  celestia_v2_pull_budget: JSON.stringify({
    primogems: 3200,
    fates: 5,
    characterPity: 12,
    characterGuaranteed: true,
    consecutiveLossCount: 1,
    weaponPity: 0,
    weaponFatePoints: 0,
  }),
  celestia_v2_abyss_cycle_id: 'cycle-7-2',
};

export function createLargeAccountFixture(): AccountSnapshotSeed {
  const rosterIds = Array.from(CANONICAL_CHARACTER_IDS)
    .filter((id) => id !== 'Traveler')
    .slice(0, 128);
  const profiles: Record<string, OwnedCharacterProfile> = {};
  for (let i = 0; i < rosterIds.length; i++) {
    const id = rosterIds[i];
    profiles[id] = {
      id,
      level: i % 5 === 0 ? 80 : 90,
      constellation: i % 7,
      talents: { auto: 6, skill: 9, burst: 9 },
    };
  }
  profiles.Nefer.weapon = {
    key: 'ReliquaryOfTruth',
    name: 'Reliquary of Truth',
    level: 90,
    refinement: 1,
    rarity: 5,
  };

  const weapons: OwnedWeapon[] = WEAPONS_CORE.slice(0, 256).map((w, idx) => ({
    id: `large_w_${idx}`,
    key: w.key,
    name: w.name,
    level: 90,
    refinement: ((idx % 5) + 1) as 1 | 2 | 3 | 4 | 5,
    rarity: w.rarity,
    location: w.key === 'ReliquaryOfTruth' ? 'Nefer' : '',
  }));

  const artifacts: ArtifactPiece[] = [
    ...makeEquippedNeferArtifacts('large'),
    ...makeUnassignedArtifacts(1495, 'large'),
  ];

  return {
    celestia_schema_version: '2',
    celestia_v2_demo_mode: 'false',
    celestia_v2_active_uid: '800000888',
    celestia_v2_owned_roster: JSON.stringify(rosterIds),
    celestia_v2_roster_profiles: JSON.stringify(profiles),
    celestia_v2_raw_weapons: JSON.stringify(weapons),
    celestia_v2_raw_artifacts: JSON.stringify(artifacts),
    celestia_v2_pull_budget: JSON.stringify(DEFAULT_PULL_BUDGET),
    celestia_v2_abyss_cycle_id: 'cycle-7-2',
  };
}

export function createMalformedAccountStorage(): Record<string, string> {
  return {
    celestia_schema_version: '99',
    celestia_v2_demo_mode: 'false',
    celestia_v2_roster_profiles: '{corrupt-profiles-json',
    celestia_v2_raw_weapons: 'not-an-array',
    celestia_v2_raw_artifacts: '[{"bad": true}]',
  };
}

export function createGoodImportPayload(variant: 'valid' | 'merge' = 'valid'): GOODData {
  if (variant === 'merge') {
    return {
      format: 'GOOD',
      version: 2,
      source: 'Celestia E2E Merge Fixture',
      characters: [
        { key: 'Nefer', level: 90, constellation: 1, ascension: 6, talent: { auto: 9, skill: 10, burst: 10 } },
        { key: 'Yelan', level: 90, constellation: 0, ascension: 6, talent: { auto: 1, skill: 9, burst: 10 } },
      ],
      weapons: [
        { key: 'AquaSimulacra', level: 90, ascension: 6, refinement: 1, location: 'Yelan', lock: true },
      ],
      artifacts: [
        {
          setKey: 'Emblem of Severed Fate',
          slotKey: 'sands',
          level: 20,
          rarity: 5,
          mainStatKey: 'enerRech_',
          location: 'Yelan',
          lock: true,
          substats: [
            { key: 'critRate_', value: 10.1 },
            { key: 'critDMG_', value: 14.0 },
            { key: 'hp_', value: 9.9 },
            { key: 'eleMas', value: 23 },
          ],
        },
      ],
    };
  }

  return {
    format: 'GOOD',
    version: 2,
    source: 'Celestia E2E Fixture',
    characters: [
      { key: 'Nefer', level: 90, constellation: 2, ascension: 6, talent: { auto: 8, skill: 10, burst: 10 } },
      { key: 'Furina', level: 90, constellation: 1, ascension: 6, talent: { auto: 6, skill: 10, burst: 10 } },
      { key: 'Bennett', level: 90, constellation: 6, ascension: 6, talent: { auto: 1, skill: 8, burst: 13 } },
    ],
    weapons: [
      { key: 'ReliquaryOfTruth', level: 90, ascension: 6, refinement: 1, location: 'Nefer', lock: true },
      { key: 'FavoniusSword', level: 90, ascension: 6, refinement: 5, location: 'Bennett', lock: true },
    ],
    artifacts: makeEquippedNeferArtifacts('good').map((a) => ({
      setKey: a.setKey,
      slotKey: a.slotKey,
      level: a.level,
      rarity: a.rarity,
      mainStatKey: a.mainStatKey,
      location: a.location,
      lock: true,
      substats: a.substats,
    })),
  };
}

export function createEnkaResponsePayload(
  nickname = 'CelestiaTraveler',
  avatars: Array<{ avatarId: number; level?: number; constellation?: number }> = [
    { avatarId: 10000122, level: 90, constellation: 0 }, // Nefer
    { avatarId: 10000089, level: 90, constellation: 1 }, // Furina
  ]
) {
  return {
    playerInfo: {
      nickname,
      level: 60,
      signature: 'M12 Verification Showcase',
      finishAchievementNum: 1200,
      showAvatarInfoList: avatars.map((a) => ({
        avatarId: a.avatarId,
        level: a.level ?? 90,
      })),
    },
    avatarInfoList: avatars.map((a) => ({
      avatarId: a.avatarId,
      talentIdList: Array.from({ length: a.constellation ?? 0 }, (_, i) => i + 1),
      propMap: {
        '4001': { type: 4001, ival: String(a.level ?? 90), val: String(a.level ?? 90) },
      },
      fightPropMap: {},
      equipList: [],
    })),
  };
}
