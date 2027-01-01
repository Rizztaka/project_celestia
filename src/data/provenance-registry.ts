import type { DataProvenance } from '../types/genshin';
import { CURRENT_GAME_VERSION } from './game-version';

/**
 * Central Data Provenance Registry for Project Celestia.
 *
 * Enforces evidence-backed verification (method, verified fields, and specific
 * patch/in-game verification notes) rather than relying solely on generic news-index URLs.
 * Schedule start/end dates live exclusively in canonical schedule entities.
 */
export const DATA_PROVENANCE_REGISTRY: Record<string, DataProvenance> = {
  // ── Banner Phases (Active & Historical) ─────────────────────────────────────
  banner_7_3_phase_1: {
    datasetId: 'banner_7_3_phase_1',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/168308',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'featured4StarIds', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Version 7.3 Phase 1 Event Wishes Notice (#168308): Anastasya & Danica; 4★ Alyosha, Layla, Sucrose; Silverdawn & Torrents of Spring.',
    status: 'verified',
  },
  banner_7_3_phase_2: {
    datasetId: 'banner_7_3_phase_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-31',
    sourceUrl: 'https://www.hoyolab.com/article/48001187',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'featured4StarIds', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Version 7.3 Phase II Event Wishes Notice (HoYoLAB Official #48001187, 2026-12-31): Nicole & Varka; 4★ Prune, Thoma, Noelle; Angelos\' Heptades & Gest of the Mighty Wolf (4★ weapons: The Alley Flash, Wine and Song, Alley Hunter, Favonius Greatsword, Dragon\'s Bane).',
    status: 'verified',
  },
  banner_7_2_phase_1: {
    datasetId: 'banner_7_2_phase_1',
    version: '7.2',
    verifiedAt: '2026-11-16',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/167139',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'featured4StarIds', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 7.2 Phase 1 Event Wish notice (#167139, 2026-11-04 to 2026-11-24): 5★ Mitya & Furina; 4★ Valeriy, Charlotte, Rosaria; Epitome Invocation Starsealed Edict & Splendor of Tranquil Waters.',
    status: 'stale',
  },
  banner_7_2_phase_2: {
    datasetId: 'banner_7_2_phase_2',
    version: '7.2',
    verifiedAt: '2026-11-16',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/167370',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 7.2 Phase 2 Event Wish notice (#167370, 2026-11-24 to 2026-12-15): 5★ Zibai & Linnea; Epitome Invocation Light of Foliar Incision & Aqua Simulacra.',
    status: 'stale',
  },
  banner_7_2_natlan_chronicled: {
    datasetId: 'banner_7_2_natlan_chronicled',
    version: '7.2',
    verifiedAt: '2026-11-16',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/167370',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 7.2 Natlan Chronicled Wish notice (2026-11-24 to 2026-12-15): Xilonen, Chasca, Kinich, Mualani, Varesa and their 5 signature weapons.',
    status: 'stale',
  },

  // ── Gacha System & Mathematical Engine Rules ────────────────────────────────
  gacha_rules_character_7_2: {
    datasetId: 'gacha_rules_character_7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-20',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/125274',
    verificationMethod: 'official_notice',
    verifiedFields: ['baseRate', 'softPityStart', 'hardPity', 'radianceStreakRates', 'consolidatedWinRate'],
    evidence:
      'HoYoverse Event Wish disclosure (#125274): 0.600% base rate, pull 74 soft pity (+6%/pull), pull 90 hard pity, 4-state Capturing Radiance Markov model ([0.50, 0.50, 8/11, 1.00]) converging to 55.000% consolidated win rate.',
    status: 'verified',
  },
  gacha_rules_weapon_7_2: {
    datasetId: 'gacha_rules_weapon_7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-20',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/125274',
    verificationMethod: 'official_notice',
    verifiedFields: ['baseRate', 'softPityStart', 'hardPity', 'fatePointCeiling', 'guaranteeCarriesOver'],
    evidence:
      'HoYoverse Epitome Invocation disclosure (#125274): 0.700% base rate, pull 63 soft pity (+7%/pull), pull 80 hard pity, 1 Fate Point ceiling, and 75/25 off-banner guarantee carryover.',
    status: 'verified',
  },
  gacha_rules_chronicled_7_2: {
    datasetId: 'gacha_rules_chronicled_7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-20',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/120786',
    verificationMethod: 'official_notice',
    verifiedFields: ['baseRate', 'softPityStart', 'hardPity', 'fatePointCeiling', 'pityCarriesOver'],
    evidence:
      'HoYoverse Chronicled Wish disclosure (#120786): 0.600% base rate, pull 74 soft pity, pull 90 hard pity, 50% featured rate, 1 Fate Point ceiling (resets per period; pity carries over).',
    status: 'verified',
  },
  gacha_rules_4star_7_2: {
    datasetId: 'gacha_rules_4star_7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-20',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/125274',
    verificationMethod: 'official_notice',
    verifiedFields: [
      'characterBaseRate',
      'weaponBaseRate',
      'softPityStart',
      'weaponSoftPityStart',
      'hardPity',
      'featuredPoolCount',
      'weaponFeaturedPoolCount',
    ],
    evidence:
      'HoYoverse Event Wish 4★ disclosure: Character Wish 5.100% base (pull 9 soft 56.1%, pull 10 hard 100%, 50% rate-up across 3 featured); Weapon Wish 6.000% base (pull 8 soft 66%, pull 9 96%, pull 10 hard 100%, 75% rate-up across 5 featured); no Fate Point ceiling.',
    status: 'verified',
  },
  gacha_rules_starglitter_7_2: {
    datasetId: 'gacha_rules_starglitter_7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-20',
    sourceUrl: 'https://keqingmains.com/',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['cashbackRate', 'starglitterPerFate'],
    evidence:
      'Masterless Starglitter exchange rate (5 Starglitter = 1 Intertwined Fate) yields ~8.0% effective pull refund across mature rosters from duplicate 4★ (+2/+5) and 5★ (+10/+25) drops.',
    status: 'verified',
  },

  // ── Historical Banner Archive (Explicitly Stale) ────────────────────────────
  banner_5_4_phase_1: {
    datasetId: 'banner_5_4_phase_1',
    version: '5.4',
    verifiedAt: '2025-02-12',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 5.4 Phase 1 (2025-02-12 to 2025-03-04): Nefer & Furina with Reliquary of Truth & Splendor of Tranquil Waters.',
    status: 'stale',
  },
  banner_5_3_phase_1: {
    datasetId: 'banner_5_3_phase_1',
    version: '5.3',
    verifiedAt: '2025-01-01',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 5.3 Phase 1 (2025-01-01 to 2025-01-21): Mavuika & Citlali with A Thousand Blazing Suns & Starcaller\'s Watch.',
    status: 'stale',
  },
  banner_5_3_phase_2: {
    datasetId: 'banner_5_3_phase_2',
    version: '5.3',
    verifiedAt: '2025-01-21',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 5.3 Phase 2 (2025-01-21 to 2025-02-11): Arlecchino & Clorinde with Crimson Moon\'s Semblance & Absolution.',
    status: 'stale',
  },
  banner_5_2_phase_1: {
    datasetId: 'banner_5_2_phase_1',
    version: '5.2',
    verifiedAt: '2024-11-20',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 5.2 Phase 1 (2024-11-20 to 2024-12-10): Chasca & Lyney with Astral Vulture\'s Crimson Plumage & The First Great Magic.',
    status: 'stale',
  },
  banner_5_2_phase_2: {
    datasetId: 'banner_5_2_phase_2',
    version: '5.2',
    verifiedAt: '2024-12-10',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 5.2 Phase 2 (2024-12-10 to 2024-12-31): Neuvillette & Zhongli with Tome of the Eternal Flow & Vortex Vanquisher.',
    status: 'stale',
  },
  banner_5_1_phase_1: {
    datasetId: 'banner_5_1_phase_1',
    version: '5.1',
    verifiedAt: '2024-10-09',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 5.1 Phase 1 (2024-10-09 to 2024-10-29): Xilonen & Chiori with Peak Patrol Song & Uraku Misugiri.',
    status: 'stale',
  },
  banner_5_1_phase_2: {
    datasetId: 'banner_5_1_phase_2',
    version: '5.1',
    verifiedAt: '2024-10-29',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['characterBanners', 'weaponBanner', 'startDate', 'endDate'],
    evidence:
      'Historical Archive · Version 5.1 Phase 2 (2024-10-29 to 2024-11-19): Nahida & Hu Tao with A Thousand Floating Dreams & Staff of Homa.',
    status: 'stale',
  },

  // ── Spiral Abyss (Active & Historical) ──────────────────────────────────────
  'cycle-7-3': {
    datasetId: 'cycle-7-3',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/167187',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['chambers', 'enemies', 'hp', 'baseRes', 'shields', 'buffDescription'],
    evidence:
      'Provisional F12 (#167187 Ley Line, Wiki lineup, GenshinLab/yatta HPs, gcsim Volkodlak RES). Next update 2027-01-16.',
    status: 'provisional',
  },
  'cycle-7-2': {
    datasetId: 'cycle-7-2',
    version: '7.2',
    verifiedAt: '2026-11-16',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/167187',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['chambers', 'enemies', 'hp', 'baseRes', 'shields', 'buffDescription'],
    evidence:
      'Historical Archive · Version 7.2 Spiral Abyss Phase 1 (2026-11-16 to 2026-12-16): Stellar Fracture - Polestar Domain. Superseded by cycle-7-3 (Glistening Moon).',
    status: 'stale',
  },
  'cycle-7-1': {
    datasetId: 'cycle-7-1',
    version: '7.1',
    verifiedAt: '2026-10-16',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['chambers', 'enemies', 'hp', 'baseRes', 'shields'],
    evidence:
      'Historical Archive · Version 7.1 Spiral Abyss Phase 2 (Lunar Gleam - Ascendant Radiance). Superseded by Version 7.2.',
    status: 'stale',
  },
  'cycle-5-3': {
    datasetId: 'cycle-5-3',
    version: '5.3',
    verifiedAt: '2025-01-01',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['chambers', 'enemies', 'hp', 'baseRes', 'shields'],
    evidence:
      'Historical Archive · Version 5.3 Spiral Abyss Floor 12 (Blazing Nightspirit: Tenebrous Papilla & Secret Source Automaton).',
    status: 'stale',
  },
  'cycle-5-2': {
    datasetId: 'cycle-5-2',
    version: '5.2',
    verifiedAt: '2024-11-20',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['chambers', 'enemies', 'hp', 'baseRes', 'shields'],
    evidence:
      'Historical Archive · Version 5.2 Spiral Abyss Floor 12 (Soaring Gales: Emperor of Fire and Iron & Golden Wolflord).',
    status: 'stale',
  },
  'cycle-5-1': {
    datasetId: 'cycle-5-1',
    version: '5.1',
    verifiedAt: '2024-10-09',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['chambers', 'enemies', 'hp', 'baseRes', 'shields'],
    evidence:
      'Historical Archive · Version 5.1 Spiral Abyss Floor 12 (Resonant Crystals: Setekh Wenut & Mountain Matus).',
    status: 'stale',
  },
  'custom-sandbox': {
    datasetId: 'custom-sandbox',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-16',
    verifiedFields: ['chambers'],
    evidence:
      'User-customized Spiral Abyss Floor 12 sandbox simulation evaluated against active combat mechanics.',
    status: 'provisional',
  },

  // ── Imaginarium Theater (Active & Historical) ───────────────────────────────
  'season-7-2-hydro-electro-geo': {
    datasetId: 'season-7-2-hydro-electro-geo',
    version: '7.2',
    verifiedAt: '2026-11-16',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses', 'dates'],
    evidence:
      'Historical Archive · Version 7.2 Imaginarium Theater November 2026 season (2026-11-01 to 2026-12-01): Hydro/Electro/Geo restrictions, 6 Opening Cast, 4 off-element Special Guests.',
    status: 'stale',
  },
  'season-7-2-dec-pyro-hydro-geo': {
    datasetId: 'season-7-2-dec-pyro-hydro-geo',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'official_notice',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses', 'dates'],
    evidence:
      'Active Imaginarium Theater December 2026 schedule (2026-12-01 to 2027-01-01, half-open; remains live through Dec 31 across v7.3 launch): Pyro/Hydro/Geo restrictions. Jan 1 reset registered as season-7-3-jan-electro-cryo-anemo (verified 2027-01-01).',
    status: 'verified',
  },
  'season-7-3-jan-electro-cryo-anemo': {
    datasetId: 'season-7-3-jan-electro-cryo-anemo',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2027-01-01',
    sourceUrl: 'https://genshin-impact.fandom.com/wiki/Imaginarium_Theater/Seasons/2027-01-01',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses', 'dates'],
    evidence:
      'Live-verified 2027-01-01 (Season 31, half-open [2027-01-01, 2027-02-01)): elements, 6 Opening Cast, 4 Special Guests & dates via HoYoverse #168359 / HoYoLAB Official #47807626; Act 3/6/8/10 bosses (Jadeplume Terrorshroom Lv.90, Chimeric Winged Lion Lv.92, Wavebinder Lv.95, Perpetual Mechanical Array Lv.100) confirmed live across Genshin Impact Wiki (rev 2027-01-01T02:41:59Z), allthings.how, insider-gaming.com, bittopup.com & genshin-build.com; Brilliant Blessings pairings (Superconduct/Stormgale/Frostsquall, incl. Stellar reactions) cross-checked across Wiki, allthings.how & HoYoLAB #48016946 (multipliers omitted until Wiki Events reconciles Stellar wording).',
    status: 'verified',
  },
  'season-7-snezhnaya-cryo-hydro-electro': {
    datasetId: 'season-7-snezhnaya-cryo-hydro-electro',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-16',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses'],
    evidence:
      'Provisional Version 7.2 Snezhnaya Cryo/Hydro/Electro planning preset (unscheduled in-game; verify opening cast when live).',
    status: 'provisional',
  },
  'season-7-nod-krai-anemo-pyro-geo': {
    datasetId: 'season-7-nod-krai-anemo-pyro-geo',
    version: '7.1',
    verifiedAt: '2026-10-01',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses'],
    evidence:
      'Historical Archive · Version 7.1 Imaginarium Theater October 2026 season (Anemo/Pyro/Geo).',
    status: 'stale',
  },
  'season-natlan-pyro-hydro-anemo': {
    datasetId: 'season-natlan-pyro-hydro-anemo',
    version: '5.2',
    verifiedAt: '2024-11-01',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses'],
    evidence:
      'Historical Archive · Version 5.2 Imaginarium Theater Season 1 (Pyro/Hydro/Anemo opening cast & boss lineup).',
    status: 'stale',
  },
  'season-bloom-hydro-electro-dendro': {
    datasetId: 'season-bloom-hydro-electro-dendro',
    version: '5.0',
    verifiedAt: '2024-09-01',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses'],
    evidence:
      'Historical Archive · Version 5.0 Imaginarium Theater Season 2 (Hydro/Electro/Dendro opening cast & boss lineup).',
    status: 'stale',
  },
  'custom-theater-sandbox': {
    datasetId: 'custom-theater-sandbox',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-11-16',
    verifiedFields: ['elements', 'openingCastIds', 'specialGuestIds', 'bosses'],
    evidence:
      'User-configured Imaginarium Theater custom element cycle sandbox evaluated against local Theater rules.',
    status: 'provisional',
  },

  // ── Core Game Datasets (Characters, Weapons, Artifacts, Rotations, Enka) ────
  characters_v7_3_new: {
    datasetId: 'characters_v7_3_new',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://github.com/theBowja/genshin-db',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['id', 'element', 'weapon', 'rarity', 'stats', 'talents', 'constellations', 'build'],
    evidence:
      'v7.3 Anastasya (10000149, +38.4% CD) & Danica (10000147, +28.8% ATK) via genshin-db, yatta.moe, #168359, Enka UI.',
    status: 'verified',
  },
  weapons_v7_3_new: {
    datasetId: 'weapons_v7_3_new',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://github.com/theBowja/genshin-db',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['key', 'weaponType', 'rarity', 'baseAtk', 'subStat', 'passiveDesc', 'refinements'],
    evidence:
      'v7.3 Silverdawn (15517), Torrents of Spring (12517), Blazing Lionfang (12438) via genshin-db, yatta.moe, #168359.',
    status: 'verified',
  },
  artifacts_v7_3_new: {
    datasetId: 'artifacts_v7_3_new',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/168359',
    verificationMethod: 'official_notice',
    verifiedFields: ['id', 'name', 'maxRarity', 'effect2Pc', 'effect4Pc', 'pieces'],
    evidence:
      'v7.3 Epochal Advent (15049) & Empyrean Sojourn (15050) verified via #168359, genshin-db, yatta.moe.',
    status: 'verified',
  },
  enka_id_map_v7_3: {
    datasetId: 'enka_id_map_v7_3',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2027-01-01',
    sourceUrl: 'https://github.com/EnkaNetwork/API-docs/blob/master/store/gi/avatars.json',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['ENKA_ID_MAP', 'avatarIds'],
    evidence:
      'Confirmed in EnkaNetwork/API-docs store/gi/avatars.json (commit 6e70e46, 2026-12-16, "GI 7.3"): 10000147 (Danica, Electric/Claymore, SkillOrder [11471,11472,11475]) & 10000149 (Anastasya, Ice/Bow, SkillOrder [11491,11492,11495]). Legacy store/characters.json frozen at v6.2 (a620e45).',
    status: 'verified',
  },
  characters_v7_2_batch7: {
    datasetId: 'characters_v7_2_batch7',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/168359',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['id', 'element', 'weapon', 'rarity', 'stats', 'talents', 'constellations', 'build'],
    evidence:
      'Version 7.3 Character Archive audit covering all 131 playable characters (128 v7.2 baseline + Anastasya, Danica & Cryo Traveler).',
    status: 'verified',
  },
  weapons_v7_2_signatures: {
    datasetId: 'weapons_v7_2_signatures',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/168359',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['key', 'weaponType', 'rarity', 'baseAtk', 'subStat', 'passiveDesc', 'refinements'],
    evidence:
      'Version 7.3 Weapon Archive audit across all 259 weapons (256 v7.2 baseline + Silverdawn, Torrents of Spring, Blazing Lionfang).',
    status: 'verified',
  },
  artifacts_v7_2_master: {
    datasetId: 'artifacts_v7_2_master',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://genshin.hoyoverse.com/en/news/detail/168359',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['id', 'name', 'maxRarity', 'effect2Pc', 'effect4Pc', 'pieces'],
    evidence:
      'Version 7.3 Reliquary & Artifact Domain audit covering all 66 master artifact sets (64 v7.2 baseline + Epochal Advent, Empyrean Sojourn) and 41 combat sets.',
    status: 'verified',
  },
  artifact_weights_v7_2: {
    datasetId: 'artifact_weights_v7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://keqingmains.com/',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['statWeights', 'substatRollValues', 'mainStatTargets', 'setEffects'],
    evidence:
      'Version 7.3 substat roll tiers, marginal roll value weights, and 2pc/4pc combat set effect modifiers validated against theorycrafting standards.',
    status: 'verified',
  },
  talent_scaling_v7_2_curves: {
    datasetId: 'talent_scaling_v7_2_curves',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://github.com/theBowja/genshin-db',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['normal', 'skill', 'burst', 'level1To15Multipliers'],
    evidence:
      'Version 7.3 Level 1–15 talent scaling JSON curves verified across all 131 playable characters (including Anastasya, Danica & Cryo Traveler).',
    status: 'verified',
  },
  rotations_v7_2_catalog: {
    datasetId: 'rotations_v7_2_catalog',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://keqingmains.com/',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['actions', 'fieldTime', 'energyRequirement', 'synergyTags'],
    evidence:
      'Version 7.3 individual character rotations, field-time windows, and energy assumptions audited across all 131 characters.',
    status: 'verified',
  },
  enka_id_map_v7_2: {
    datasetId: 'enka_id_map_v7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://enka.network/',
    verificationMethod: 'in_game_verification',
    verifiedFields: ['ENKA_ID_MAP', 'avatarIds', 'travelerIds'],
    evidence:
      'Version 7.3 Enka.Network avatarId mapping covering 124 unique characters (v7.2 Enka verified + v7.3 10000147 Danica & 10000149 Anastasya via genshin-db/yatta.moe) plus Aether (10000005) and Lumine (10000007).',
    status: 'verified',
  },
  team_archetypes_v7_2: {
    datasetId: 'team_archetypes_v7_2',
    version: CURRENT_GAME_VERSION,
    verifiedAt: '2026-12-26',
    sourceUrl: 'https://keqingmains.com/',
    verificationMethod: 'theorycraft_consensus',
    verifiedFields: ['archetypeTemplates', 'reactionSynergies', 'resonanceRules'],
    evidence:
      'Version 7.3 team archetype templates, Nightsoul/Lunar/Polestar/Stellar reaction synergies, and role-tag rules verified against active character roster.',
    status: 'verified',
  },
};

/**
 * Retrieves provenance metadata for a given dataset ID.
 */
export function getProvenance(datasetId: string): DataProvenance | undefined {
  return DATA_PROVENANCE_REGISTRY[datasetId];
}

/**
 * Returns all registered dataset provenances.
 */
export function getAllProvenances(): DataProvenance[] {
  return Object.values(DATA_PROVENANCE_REGISTRY);
}
