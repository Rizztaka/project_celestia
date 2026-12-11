# Project Celestia — M13 Mechanical Coverage Matrix

- **Date:** 2026-12-09
- **Source SSOT:** [src/data/mechanical-effects.ts](../../src/data/mechanical-effects.ts) · [src/data/talent-action-map.ts](../../src/data/talent-action-map.ts)

---

## 1. Coverage Tiers & Honesty Guarantee

M13 strictly enforces prose-vs-mechanics separation ([ADR-012](../decisions/0012-m13-team-optimizer-architecture.md)): raw game text descriptions are never fed directly into damage or buff calculations. Unmapped kits, weapons, or conditional mechanics remain visible to users in `unsupportedMechanics` and M9 reliability metadata (`status: 'qualified'`, `isActionable: false`).

| Category | Confidence Rating | Coverage Depth | Disclosure & Fallback Behavior |
| :--- | :--- | :--- | :--- |
| **Character & Weapon Base / Substats (Lv.1–90)** | `verified_data` | 128 Characters + 256 Weapons | Exact Lv.90 SSOT + calibrated ascension curves (`src/data/stat-curves.ts`) |
| **Artifact Main Stats, Substats & 2pc Bonuses** | `verified_data` | 37 Combat Sets / 64 Master Sets | Exact slot roll-tier validation (`artifact-validator.ts`) and 2pc scaling |
| **Elemental Resonances** | `verified_data` | 6 Resonances (Pyro, Hydro, Geo DMG/Shred, Dendro, Cryo) | Shield & element-count gated dynamically |
| **Conditional 4pc Artifact Sets** | `verified_data` / `community_reference` | 18 Core Meta Sets (Noblesse, VV element-scoped PECH, Deepwood, Cinder City, Emblem, MH, Obsidian, GT, Gilded, Blizzard, Whimsy, Husk, Shimenawa NA/CA/Plunge, etc.) | Deduplicated by `stackKey`; unmodeled 4pc sets report approximation notice |
| **Weapon Passives (R1–R5)** | `verified_data` | 10 Priority Signatures & Staples (including Freedom-Sworn NA/CA/Plunge) | Unmapped weapons preserve exact Base ATK + Substat and log explicit passive omission warning |
| **Character Passives & Constellations** | `verified_data` / `community_reference` | 15 Priority Meta Carries & Buffers (Bennett, Furina, Kazuha, Nahida, Xilonen, Zhongli, Chevreuse, Raiden, Yelan, Mavuika, Citlali Pyro/Hydro shred, Sucrose, Hu Tao, Alhaitham A4 Skill/Burst, Faruzan, Xingqiu, Xiangling, Kokomi `-100%` CRIT / `+25%` Heal) | Unmapped kits flagged cleanly in `unsupportedMechanics` |
| **Talent Action Multipliers & Snapshot Rules** | `verified_data` | 13 Curated Characters (`CURATED_CHARACTER_HITS`) mapped to lazy `src/data/talent-scaling/` JSON parameters | Unmapped kits fall back to role-calibrated approximations marked `confidence: 'approximation'` |
