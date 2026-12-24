# Project Celestia — M13 Mechanical Coverage Matrix

- **Date:** 2026-12-23 (counts verified directly against registry AST/source)
- **Source SSOT:** [src/data/mechanical-effects.ts](../../src/data/mechanical-effects.ts) · [src/data/talent-action-map.ts](../../src/data/talent-action-map.ts)

---

## 1. Coverage Tiers & Honesty Guarantee

M13 strictly enforces prose-vs-mechanics separation ([ADR-012](../decisions/0012-m13-team-optimizer-architecture.md)): raw game text descriptions are never fed directly into damage or buff calculations. Unmapped kits, weapons, or conditional mechanics remain visible to users in `unsupportedMechanics` and M9 reliability metadata (`status: 'qualified'`, `isActionable: false`).

Total entries in `MECHANICAL_EFFECTS_REGISTRY`: **81** (`6` resonance + `26` artifact set + `18` weapon + `21` character passive + `10` character constellation).

| Category | Confidence Rating | Coverage Depth | Disclosure & Fallback Behavior |
| :--- | :--- | :--- | :--- |
| **Character & Weapon Base / Substats (Lv.1–90)** | `verified_data` | 128 Characters + 256 Weapons | Exact Lv.90 SSOT + calibrated ascension curves (`src/data/stat-curves.ts`) |
| **Artifact Main Stats, Substats & 2pc Bonuses** | `verified_data` | 37 Combat Sets / 64 Master Sets | Exact `(mainStatKey, rarity, level)` curves (`src/data/artifact-main-stats.ts`), slot roll-tier validation (`artifact-validator.ts`), and 2pc scaling |
| **Elemental Resonances** | `verified_data` | 5 Unique Elements / 6 Effects (Pyro, Hydro, Geo DMG + Geo Shred, Dendro, Cryo) | Shield & element-count gated dynamically |
| **Conditional 4pc Artifact Sets** | `verified_data` / `community_reference` | 20 Unique Sets / 26 Effects (Noblesse Oblige, Tenacity of the Millelith, Instructor, Viridescent Venerer element-scoped PECH, Deepwood Memories, Scroll of the Hero of Cinder City, Emblem of Severed Fate, Marechaussee Hunter, Obsidian Codex, Golden Troupe, Gilded Dreams, Blizzard Strayer, Crimson Witch of Flames, Fragment of Harmonic Whimsy, Husk of Opulent Dreams, Gladiator's Finale, Shimenawa's Reminiscence NA/CA/Plunge, Wanderer's Troupe, Night of the Sky's Unveiling, Silken Moon's Serenade) | Deduplicated by `stackKey`; unmodeled 4pc sets report approximation notice |
| **Weapon Passives (R1–R5)** | `verified_data` | 10 Unique Weapons / 18 Effects (TTDS, Elegy for the End, Freedom-Sworn NA/CA/Plunge, Staff of Homa, "The Catch", Aqua Simulacra, Mistsplitter Reforged, Splendor of Tranquil Waters, Reliquary of Truth, Key of Khaj-Nisut) | Unmapped weapons preserve exact Base ATK + Substat and log explicit passive omission warning |
| **Character Passives & Constellations** | `verified_data` / `community_reference` | 18 Unique Characters / 31 Effects (`21` passive effects across `16` chars + `10` constellation effects across `9` chars: Alhaitham, Bennett, Chevreuse, Citlali, Faruzan, Furina, Hu Tao, Kaedehara Kazuha, Mavuika, Nahida, Raiden Shogun, Sangonomiya Kokomi, Sucrose, Xiangling, Xilonen, Xingqiu, Yelan, Zhongli) | Unmapped kits flagged cleanly in `unsupportedMechanics` |
| **Talent Action Multipliers & Snapshot Rules** | `verified_data` | 13 Curated Characters / 20 Hit Specs (`CURATED_CHARACTER_HITS`: Xiangling, Bennett, Xingqiu, Yelan, Furina, Hu Tao, Neuvillette, Nahida, Raiden Shogun, Mavuika, Nefer, Kaedehara Kazuha, Fischl) mapped to lazy `src/data/talent-scaling/` JSON parameters | Unmapped kits fall back to role-calibrated approximations marked `confidence: 'approximation'`; snapshotting hits (`Pyronado`, `Guoba`, `Oz`) lock in cast-time stat-sheet buffs while non-snapshottable effects stay dynamic |
