# Project Celestia — M13 Mechanical Coverage Matrix

- **Date:** 2026-12-30 (Phase 9 counts verified directly against registry AST/source)
- **Source SSOT:** [src/data/mechanical-effects.ts](../../src/data/mechanical-effects.ts) · [src/data/talent-action-map.ts](../../src/data/talent-action-map.ts) · [src/services/gcsim-adapter.ts](../../src/services/gcsim-adapter.ts)

---

## 1. Coverage Tiers & Honesty Guarantee

M13 strictly enforces prose-vs-mechanics separation ([ADR-012](../decisions/0012-m13-team-optimizer-architecture.md)): raw game text descriptions are never fed directly into damage or buff calculations. Unmapped kits, weapons, or conditional Stellar/Moonsign sub-mechanics remain visible to users in `unsupportedMechanics` and M9 reliability metadata (`status: 'qualified'`, `isActionable: false`).

Total entries in `MECHANICAL_EFFECTS_REGISTRY`: **171** (up from **144** in Phase 3 Wave 2 and **81** in Phase 1; `139` `verified_data` + `32` `community_reference`; `+6` resonance, `+43` artifact set, `+54` weapon, `+48` character passive, `+20` character constellation).

| Category | Confidence Rating | Before (Phase 3 Wave 2) | After (Phase 7) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Character & Weapon Base / Substats (Lv.1–90)** | `verified_data` | 128 Chars + 256 Weapons | **131 Chars + 259 Weapons** | Exact Lv.90 SSOT + calibrated ascension curves (`src/data/stat-curves.ts`), including `Anastasya`, `Danica`, and `TravelerCryo` |
| **Artifact Main Stats, Substats & 2pc Bonuses** | `verified_data` | 37 Combat / 64 Master Sets | **41 Combat / 66 Master Sets** | Added `Epochal Advent` (`ATK +18%`) & `Empyrean Sojourn` (`ER +20%`) to `artifact-set-effects.ts`; corrected `Disenchantment in Deep Shadow` (`CR +8%` → `ATK +18%`) & `Heart of the Furnace` (`HP +20%` → `ATK +18%`) |
| **Elemental Resonances** | `verified_data` | 5 Elements / 6 Effects | 5 Elements / 6 Effects | Shield & element-count gated dynamically (Pyro, Hydro, Geo DMG + Geo Shred, Dendro, Cryo) |
| **Conditional 4pc Artifact Sets** | `verified_data` / `community_reference` | 28 Sets / 37 Effects | **32 Sets / 43 Effects** | Added `Epochal Advent` (`+20%` Cryo CR), `Empyrean Sojourn` (`+25%` Skill/Burst), `Disenchantment in Deep Shadow` (`+80%` Superconduct, `+16%` CR), `Heart of the Furnace` (`+12%` self ATK gated on Stellar enabler) |
| **Weapon Passives (R1–R5)** | `verified_data` / `community_reference` | 24 Weapons / 48 Effects | **28 Weapons / 54 Effects** | Added `Silverdawn`, `Torrents of Spring` (enabler-gated extra ATK%), `Blazing Lionfang`, and Traveler-only `Exaiphanes Blade` (`16/20/24/32/40%` ATK, R2+ `42%` CD assuming 7 elements, `[3,3,5,5,5]` flat Energy in `team-energy-evaluator.ts`) |
| **Character Passives & Constellations** | `verified_data` / `community_reference` | 32 Chars / 53 Effects (`40` P / `13` C) | **35 Chars / 68 Effects (`48` P / `20` C)** | Added `Anastasya` (A1/C1/C4 element-scoped Accolades), `Danica` (A1 shreds, A4 ATK, Q/C1 Royal Guard ATK, Shielder tag), `TravelerCryo` (A1 flat Cryo bonus, A4 EM, C2 base `+60` EM) |
| **Talent Action Multipliers & Snapshot Rules** | `verified_data` / `community_reference` | 32 Chars / 85 Hit Specs | **35 Chars / 99 Hit Specs** | Phase 7 added 11 direct-element hit specs (`Anastasya` 3, `Danica` 5, `TravelerCryo` 3); Phase 9 replaced `Nefer`'s `normal.param5` Slither CA with 4 direct ATK+EM *Phantasm Performance* rows (`skill.param5–param8`, `0` mismatched paramKeys) while excluding Shades Lunar-Bloom rows (`skill.param9–param11`) |
| **Transformative Reactions** | `verified_formula` | All 7 Core Reactions + Double-Swirl | All 7 Core Reactions + Double-Swirl | Added `set_disenchantment_4pc_sc` (`+80%` Superconduct scope); Stellar-Conduct / Stellar Swirl reaction formulas intentionally NOT fabricated |
| **`CHAR_ID_TO_GCSIM` Export Mapping** | `verified_data` | 38 Characters | 38 Characters | Untouched (`Anastasya`, `Danica`, and `TravelerCryo` not yet in `docs.gcsim.app`) |

## 2. Verified Modeled vs Excluded Stellar / Snezhnaya Sub-Mechanics

| Entity | Modeled (Verified Numeric) | Explicitly Excluded / Disclosed in `unsupportedMechanics` |
| :--- | :--- | :--- |
| **Anastasya** | A1 `+12%` party CD; C1 `+15%` Cryo ATK & `+60` non-Cryo EM; C4 `+30%` Accolades scaling (`+3.6%` CD / `+4.5%` ATK / `+18` EM); direct Cryo hits (`skill.param1/3`, `burst.param1`) | A4 `+10%` Stellar Swirl mult / Vortex Lv.2; *Stellar Jubilee* base DMG scaling; C2 `+50%` Stellar CD / `130%` Honor mult / `+5%` Elevation; C6 procs & `+10%/+20%` Elevation; Sealed Accolades sharing |
| **Danica** | A1 `-15%` Electro shred (`-30%` Electro / `-30%` Cryo under Radiance); A4 `+20%` ATK; Burst/C1 Royal Guard flat ATK (`10%` / `20%`, cap `400` / `800`); Shielder role; direct Electro hits (`skill.param1/4`, `burst.param1/3/4`) | *Will to Purge* ATK SPD; *Stellar Jubilee* base DMG scaling; C1 `+20` Energy / Cleaner bonus; C2 *Raise a Chorus* quills; C4 Energy; C6 Elevation & Stellar DMG |
| **Traveler (Cryo)** | A1 `+80%` ATK flat Cryo bonus (NA/CA/Plunge under Radiance); A4 `8%` ATK → EM (cap `160`); C2 base `+60` EM; direct Cryo hits (`skill.param1/2`, `burst.param1` base 3 strikes) | *Stellar Jubilee* base DMG scaling; *Foreign Permafrost* `140%` ATK proc; C1 Energy; C2 Stellar `+120` EM upgrade; C4 duration; C6 party Stellar DMG |
| **Silverdawn** | R1–R5 `+40/52/64/76/88%` ATK (base 6s/12s window) | Stellar Glimmer `+40–88%` CD, 3s duration extensions, and `10–12` flat Energy regen |
| **Torrents of Spring** | R1–R5 `+16/20/24/28/32%` base ATK + enabler-gated `+16/20/24/28/32%` ATK | Active-member `+20–40%` (×2 = `+40–80%`) Stellar-Conduct reaction DMG bonus |
| **Blazing Lionfang** | R1–R5 `+20/25/30/35/40%` off-field Revitalizing Spark ATK% | Switch-in `280–560%` ATK AoE proc (14s CD) |
| **Exaiphanes Blade** | Traveler-only R1–R5 `+16/20/24/32/40%` ATK, R2–R5 `+42%` CD (7 resonated elements assumed), `[3,3,5,5,5]` flat Energy per 5s | Non-Traveler holders get `0` passive benefit; players with `<7` resonated elements have proportionally lower CD |
| **Epochal Advent 4pc** | 2pc `+18%` ATK; 4pc `+20%` Cryo DMG CRIT Rate | Extra `+20%` CRIT Rate for Stellar Glimmer reaction DMG |
| **Empyrean Sojourn 4pc** | 2pc `+20%` ER; 4pc `+25%` Skill DMG & `+25%` Burst DMG | Unreleased future Lantern Rite effect noted in description |
| **Disenchantment in Deep Shadow 4pc** | 2pc `+18%` ATK; 4pc `+80%` Superconduct DMG & `+16%` CRIT Rate (Cryo+Electro) | `+40%` Stellar-Conduct Reaction DMG |
| **Heart of the Furnace 4pc** | 2pc `+18%` ATK; 4pc `+12%` self ATK (Stellar enabler + matching elements) | Party-wide `+50%` Stellar Glimmer Reaction DMG |
| **Celestial Gift 4pc** *(ESR only)* | 2pc `+20%` ER; `artifact-set-effects.ts` 4pc base `+20%` party Elemental DMG (`Light's Guidance`) | `Witch's Homework`-gated & `Hexerei: Secret Rite` (`Mortal Hymn` `+40%`) element-scoped buffs omitted from `MECHANICAL_EFFECTS_REGISTRY` and disclosed in `unsupportedMechanics` |
| **Nefer** *(Phantasm Performance)* | Direct ATK+EM Charged Attack hits (`skill.param5–param8`: 1-Hit & 2-Hit dealt by Nefer, `canReact` on ATK rows only to avoid double-counting Spread) | Shades' 1/2/3-Hit Lunar-Bloom reaction DMG (`skill.param9–param11`), C1/C6 Lunar-Bloom conversions, and Veil of Falsehood Burst scaling |

### Intentionally Skipped / Approximated
- **`Nilou`** omitted from `CURATED_CHARACTER_HITS` (personal Hydro ticks are negligible relative to Bountiful Cores; A4 Golden Chalice scaling IS modeled).
- **Amber (`10000021`) Enka `SkillOrder`**: Identified non-monotonic `[10041, 10032, 10017]` in `store/gi/avatars.json` — logged as out-of-scope follow-up to keep Phase 7 bounded.
- **`Favonius` weapons** remain modeled via energy evaluation (`totalFavoniusProcsPerRotation`) rather than stat-sheet passive entries.
