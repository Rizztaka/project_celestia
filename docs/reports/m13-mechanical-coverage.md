# Project Celestia — M13 Mechanical Coverage Matrix

- **Date:** 2027-01-01 (Phase 11 counts verified directly against registry source)
- **Source SSOT:** [src/data/mechanical-effects.ts](../../src/data/mechanical-effects.ts) · [src/data/talent-action-map.ts](../../src/data/talent-action-map.ts) · [src/engines/team-energy-evaluator.ts](../../src/engines/team-energy-evaluator.ts) · [src/services/gcsim-adapter.ts](../../src/services/gcsim-adapter.ts)

---

## 1. Coverage Tiers & Honesty Guarantee

M13 strictly enforces prose-vs-mechanics separation ([ADR-012](../decisions/0012-m13-team-optimizer-architecture.md)): raw game text descriptions are never fed directly into damage or buff calculations. Unmapped kits, weapons, or conditional Stellar/Moonsign/Hexerei sub-mechanics remain visible to users in `unsupportedMechanics` and M9 reliability metadata (`status: 'qualified'`, `isActionable: false`).

Total entries in `MECHANICAL_EFFECTS_REGISTRY`: **212** (up from **171** in Phase 7–10, **144** in Phase 3 Wave 2, and **81** in Phase 1; **`166`** `verified_data` + **`46`** `community_reference`; `6` resonance, `43` artifact set, `54` weapon, `82` character passive, `27` character constellation).

| Category | Confidence Rating | Before (Phase 9/10) | After (Phase 11) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Character & Weapon Base / Substats (Lv.1–90)** | `verified_data` | 131 Chars + 259 Weapons | **131 Chars + 259 Weapons** | Exact Lv.90 SSOT + calibrated ascension curves (`src/data/stat-curves.ts`), including `Anastasya`, `Danica`, and `TravelerCryo` |
| **Artifact Main Stats, Substats & 2pc Bonuses** | `verified_data` | 41 Combat / 66 Master Sets | **41 Combat / 66 Master Sets** | `51` `ARTIFACT_SET_EFFECTS` entries locked to `ARTIFACTS_MASTER` (incl. `Celestial Gift` ESR entry) |
| **Elemental Resonances** | `verified_data` | 5 Elements / 6 Effects | **5 Elements / 6 Effects** | Shield & element-count gated dynamically (Pyro, Hydro, Geo DMG + Geo Shred, Dendro, Cryo) |
| **Conditional 4pc Artifact Sets** | `verified_data` / `community_reference` | 32 Sets / 43 Effects | **32 Sets / 43 Effects** | Includes `Epochal Advent`, `Empyrean Sojourn`, `Disenchantment in Deep Shadow`, and `Heart of the Furnace` |
| **Weapon Passives (R1–R5)** | `verified_data` / `community_reference` | 28 Weapons / 54 Effects | **28 Weapons / 54 Effects** | Includes `Silverdawn`, `Torrents of Spring`, `Blazing Lionfang`, and Traveler-gated `Exaiphanes Blade` |
| **Character Passives & Constellations** | `verified_data` / `community_reference` | 35 Chars / 68 Effects (`48` P / `20` C) | **58 Chars / 109 Effects (`82` P / `27` C)** | Added **23** new chars (+`Zhongli` A4 Burst): `Skirk`, `Nicole`, `Varka`, `Sandrone`, `Durin`, `Aino`, `YaeMiko`, `Beidou`, `KamisatoAyato`, `Yoimiya`, `Tighnari`, `Cyno`, `Keqing`, `Shenhe`, `Emilie`, `Escoffier`, `Chiori`, `Albedo`, `Xianyun`, `Venti`, `Diluc`, `Eula`, `Mona`; fixed `flatDamageAdd` element filtering (`Shenhe` Icy Quills) |
| **Talent Action Multipliers & Snapshot Rules** | `verified_data` / `community_reference` | 35 Chars / 99 Hit Specs | **60 Chars / 205 Hit Specs** | Added **25** Wave 3 chars (`+106` direct hit specs incl. `Tartaglia`, `Zhongli`, `Eula` Physical Lightfall, `Chiori` dual ATK+DEF); `0` mismatched `paramKey`s locked by `talent-action-map.test.ts` |
| **Energy Kit Profiles (`ENERGY_KIT_PROFILES`)** | `verified_formula` / `community_reference` | 20 Chars | **68 Chars** | Verified against `genshinsim/gcsim` `skill.go` + KQM/Wiki; CRIT-weighted Favonius, R1–R5 multi-hit Sacrificial, C1 extra E particles, Venti A4 PECH refund, flat Energy refunds (`Durin` E, `Danica` C1, `YaeMiko` C1, etc.), strict 0-Energy Shimenawa immunity for `Mavuika` & `Skirk` |
| **Transformative Reactions** | `verified_formula` | All 7 Core Reactions + Double-Swirl | **All 7 Core Reactions + Double-Swirl** | Added `set_disenchantment_4pc_sc` (`+80%` Superconduct scope); Stellar-Conduct / Stellar Swirl reaction formulas intentionally NOT fabricated |
| **`CHAR_ID_TO_GCSIM` Export Mapping** | `verified_data` | 38 Characters | **61 Characters** | Added **23** verified slugs against `genshinsim/gcsim` `pkg/shortcut/character.dm.go` (`Skirk`, `Nicole`, `Varka`, `Sandrone`, `Durin`, `Aino`, `Beidou`, `Tartaglia`, `KamisatoAyato`, `Yoimiya`, `Tighnari`, `Cyno`, `Keqing`, `Shenhe`, `Emilie`, `Escoffier`, `Chiori`, `Albedo`, `Xianyun`, `Venti`, `Diluc`, `Eula`, `Mona`) |

## 2. Verified Modeled vs Excluded Sub-Mechanics

| Entity | Modeled (Verified Numeric) | Explicitly Excluded / Disclosed in `unsupportedMechanics` |
| :--- | :--- | :--- |
| **Anastasya** | A1 `+12%` party CD; C1 `+15%` Cryo ATK & `+60` non-Cryo EM; C4 `+30%` Accolades scaling (`+3.6%` CD / `+4.5%` ATK / `+18` EM); direct Cryo hits (`skill.param1/3`, `burst.param1`) | A4 `+10%` Stellar Swirl mult / Vortex Lv.2; *Stellar Jubilee* base DMG scaling; C2/C6 Elevation & Sealed Accolades sharing; energy profile intentionally left on `community_reference` fallback |
| **Danica** | A1 `-15%` Electro shred (`-30%` Electro / `-30%` Cryo under Radiance); A4 `+20%` ATK; Burst/C1 Royal Guard flat ATK (`10%` / `20%`, cap `400` / `800`); C1 `+20` flat Energy; Shielder role; direct Electro hits | *Will to Purge* ATK SPD; *Stellar Jubilee* base DMG scaling; C2 *Raise a Chorus* quills; C4 energy; C6 Elevation & Stellar DMG; energy profile intentionally left on `community_reference` fallback |
| **Traveler (Cryo)** | A1 `+80%` ATK flat Cryo bonus (NA/CA/Plunge under Radiance); A4 `8%` ATK → EM (cap `160`); C2 base `+60` EM; `3.0` Cryo particles (verified gcsim); direct Cryo hits | *Stellar Jubilee* base DMG scaling; *Foreign Permafrost* `140%` ATK proc; C1 `+5` Energy on Stellar Glimmer; C2 Stellar `+120` EM upgrade; C4 duration; C6 party Stellar DMG |
| **Skirk** | Strict `0`-Energy special burst (*Serpent's Subtlety*, immune to Shimenawa drain); `4.0` Cryo particles; C2 `+70%` ATK, C4 `+10%` base ATK; 6 direct Cryo hits | *Death's Crossing* A4 independent NA/Burst multiplier (`1.1×–1.7×`) and *Serpent's Subtlety* bonus scaling |
| **Nicole** | *Grace of Kenosis* `15%` ATK (cap `600`) party flat ATK; A1/A4 `+300` flat ATK; `5.0` Pyro particles; direct Pyro hits | *Arcane Projection* (scales off teammate ATK) and Hexerei instant-upgrade clauses |
| **Varka** | A1 `10%` per `1,000` ATK (cap `+25%`) Anemo DMG%; `6.0` Anemo particles; 5 Anemo hits | Dual-element infusion conversion, A1 `1.4×/2.2×` independent skill multiplier, and A4 Swirl stacks |
| **Sandrone** | A4 `8%` ATK → EM (cap `+160`); `4.0` Cryo particles; 5 direct non-Stellar Cryo hits | Stellar-Conduct / Stellar Swirl beam/ray replacements, Decoding Power overdrive, and A1 *Refined Tactics* burst bonus |
| **Durin** | A1 White Flame `-20%` Pyro RES shred; `4.0` Pyro particles + Skill flat Energy regen (`6 + (Lv-1)*3`); 5 Pyro hits | *Denial of Darkness* form (`+40%` Vape/Melt), Hexerei bonus, and A4 stack scaling |
| **Aino** | A4 `+50%` EM flat Burst DMG (burst-scoped); C1 `+80` EM; `3.0` Hydro particles; 3 Hydro hits | *Ascendant Gleam* faster Water Ball cadence |
| **Shenhe** | *Icy Quill* `82.18%` ATK flat Cryo DMG (Cryo-only element-filtered); Burst `-15%` Cryo/Phys shred; A1 `+15%` Cryo DMG; A4 `+15%` Skill/Burst DMG; C2 `+15%` Cryo CD; C1 `+3.0` Cryo particles | 5/7 trigger quota cap approximated across full rotation Cryo hits |
| **Escoffier** | A4 `55%` Hydro/Cryo RES shred (pure 4-member Hydro/Cryo) / `10%` conservative mixed fallback; C1 `+60%` Cryo CD (pure); `4.0` Cryo particles; 3 Cryo hits | Variable 1/2/3-unit shred (`5%/10%/15%`) collapsed to `10%` base fallback |
| **Xianyun** | A4 `200%` ATK flat Plunge DMG (cap `9,000`, plunge-scoped); C1 `+5.0` Anemo particles; 3 Anemo hits | A1 Plunge CRIT Rate (`4%–10%`) and 8-hit Starwicker quota cap |
| **Eula** | Hold E `-25%` Cryo/Phys RES shred; Physical *Lightfall Sword* base + 13 stacks; `4.0` Cryo particles | C1 `+30%` Physical DMG and Grimheart DEF% stacks |
| **Venti** | A4 `+15` flat Energy to self + first PECH-priority infused allies; C2 `-12%` Anemo/Phys shred; `3.0` Anemo particles | Stormeye elemental absorption DoT ticks and C2 airborne extra `-12%` shred |
| **Nefer** *(Phantasm Performance)* | Direct ATK+EM Charged Attack hits (`skill.param5–param8`: 1-Hit & 2-Hit dealt by Nefer, `canReact` on ATK rows only) | Shades' 1/2/3-Hit Lunar-Bloom reaction DMG (`skill.param9–param11`), C1/C6 Lunar-Bloom conversions, and Veil of Falsehood Burst scaling |
| **Silverdawn / Torrents / Blazing Lionfang / Exaiphanes / v7.3 4pc Sets / Celestial Gift** | Exact Phase 7 & Phase 9 baseline preserved unchanged | Exact Phase 7 & Phase 9 exclusions preserved unchanged |

### Intentionally Skipped / Approximated
- **`Tartaglia`** added to `CURATED_CHARACTER_HITS` (6 hits) and `ENERGY_KIT_PROFILES` (`3.5` Hydro particles) and `CHAR_ID_TO_GCSIM`, intentionally omitted from `MECHANICAL_EFFECTS_REGISTRY` (no static passive stat buff to fabricate).
- **`Nilou`** omitted from `CURATED_CHARACTER_HITS` (personal Hydro ticks negligible relative to Bountiful Cores; A4 Golden Chalice scaling IS modeled).
- **`Anastasya` / `Danica`** intentionally omitted from `ENERGY_KIT_PROFILES` (not yet in `genshinsim/gcsim`) — evaluated honestly with `community_reference` confidence.
- **`Favonius` & `Sacrificial` weapons** modeled accurately inside `team-energy-evaluator.ts` (CRIT-weighted Favonius + refinement-exact multi-hit Sacrificial) rather than static buff-sheet entries.
