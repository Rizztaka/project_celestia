# Project Celestia — M13 Mechanical Coverage Matrix

- **Date:** 2026-12-24 (Phase 3 Wave 2 counts verified directly against registry AST/source)
- **Source SSOT:** [src/data/mechanical-effects.ts](../../src/data/mechanical-effects.ts) · [src/data/talent-action-map.ts](../../src/data/talent-action-map.ts) · [src/services/gcsim-adapter.ts](../../src/services/gcsim-adapter.ts)

---

## 1. Coverage Tiers & Honesty Guarantee

M13 strictly enforces prose-vs-mechanics separation ([ADR-012](../decisions/0012-m13-team-optimizer-architecture.md)): raw game text descriptions are never fed directly into damage or buff calculations. Unmapped kits, weapons, or conditional mechanics remain visible to users in `unsupportedMechanics` and M9 reliability metadata (`status: 'qualified'`, `isActionable: false`).

Total entries in `MECHANICAL_EFFECTS_REGISTRY`: **144** (up from **81**; `+6` resonance, `+37` artifact set, `+48` weapon, `+40` character passive, `+13` character constellation).

| Category | Confidence Rating | Before (Phase 1) | After (Phase 3 Wave 2) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Character & Weapon Base / Substats (Lv.1–90)** | `verified_data` | 128 Chars + 256 Weapons | 128 Chars + 256 Weapons | Exact Lv.90 SSOT + calibrated ascension curves (`src/data/stat-curves.ts`) |
| **Artifact Main Stats, Substats & 2pc Bonuses** | `verified_data` | 37 Combat / 64 Master Sets | 37 Combat / 64 Master Sets | Exact `(mainStatKey, rarity, level)` curves (`src/data/artifact-main-stats.ts`) |
| **Elemental Resonances** | `verified_data` | 5 Elements / 6 Effects | 5 Elements / 6 Effects | Shield & element-count gated dynamically (Pyro, Hydro, Geo DMG + Geo Shred, Dendro, Cryo) |
| **Conditional 4pc Artifact Sets** | `verified_data` / `community_reference` | 20 Sets / 26 Effects | **28 Sets / 37 Effects** | Added Crimson Witch `+40%` transformative scope, Flower of Paradise Lost, Thundering Fury, Archaic Petra, Song of Days Past, Echoes of an Offering, Unfinished Reverie, Finale of the Deep Galleries, Long Night's Oath |
| **Weapon Passives (R1–R5)** | `verified_data` / `community_reference` | 10 Weapons / 18 Effects | **24 Weapons / 48 Effects** | Added Absolution, Crimson Moon's Semblance, A Thousand Blazing Suns, Starcaller's Watch, Peak Patrol Song, Fang of the Mountain King, Surf's Up, Cashflow Supervision, Tome of the Eternal Flow, Uraku Misugiri, Light of Foliar Incision, Kagura's Verity, Engulfing Lightning, Calamity Queller |
| **Character Passives & Constellations** | `verified_data` / `community_reference` | 18 Chars / 31 Effects | **32 Chars / 53 Effects** | `40` passive effects (`29` chars) + `13` constellation effects (`12` chars); added Arlecchino, Clorinde, Kuki Shinobu, Kamisato Ayaka, Navia, Kinich C2, Wriothesley, Xiao, Wanderer, Arataki Itto, Ganyu, Lyney, Varesa, Nilou |
| **Talent Action Multipliers & Snapshot Rules** | `verified_data` / `community_reference` | 13 Chars / 20 Hit Specs | **32 Chars / 85 Hit Specs** | Verified against `src/data/talent-scaling/data/*.json` labels (`0` mismatched paramKeys); fixed 4 Wave 1 paramKey errors (`Furina` `skill.param2` Duration `30s` → `param3/4/5` Salon hits, `HuTao` `normal.param7` → `param8` CA, `RaidenShogun` `burst.param4` Resolve → `param5/11/12`, `Mavuika` `burst.param3` → `skill.param10/11`) plus added `Nahida` Tri-Karma EM (`skill.param4`) |
| **Transformative Reactions** | `verified_formula` | Hyperbloom + Single-PECH Swirl | **All 7 Core Reactions + Multi-PECH Double-Swirl** | Scoped `reactionBonusPct` (FoPL, CW +40%, TF +40%/+20%, VV +60%, Nilou A4), Overload, Electro-Charged, Bloom/Nilou Bountiful Core, Burgeon, Superconduct (`-40%` Phys RES shred), Hyperbloom (strictly ×1 ST), AoE cap disclosures |
| **`CHAR_ID_TO_GCSIM` Export Mapping** | `verified_data` | 25 Characters | **38 Characters** | Added 13 `docs.gcsim.app`-verified units (`Navia`, `Kinich`, `Mualani`, `Chasca`, `Wriothesley`, `Xiao`, `Wanderer`, `AratakiItto` → `itto`, `Ganyu`, `Lyney`, `Varesa`, `Nilou`, `Thoma`) |

### Intentionally Skipped / Approximated
- **`Nilou`** omitted from `CURATED_CHARACTER_HITS` (personal Hydro ticks are negligible relative to Bountiful Cores; A4 Golden Chalice scaling IS modeled).
- **Custom / v7.x Nod-Krai kits** (beyond `Nefer` curated hit curve) remain unmapped in `unsupportedMechanics` and keep M9 fail-closed `status: 'qualified'`, `isActionable: false`.
- **`Favonius` weapons** remain modeled via energy evaluation (`totalFavoniusProcsPerRotation`) rather than stat-sheet passive entries.
