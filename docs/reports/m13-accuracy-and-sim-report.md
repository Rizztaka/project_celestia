# Project Celestia — M13 Accuracy & Simulation Alignment Report

- **Date:** 2026-12-09
- **Milestone:** **M13 — Team-Aware Artifact Optimizer (`M13.10`)**
- **Active Version Baseline:** `7.2`

---

## 1. Formula & Reference Verification

All deterministic damage, reaction, defense, resistance, and stat curve formulas were cross-checked directly in automated Vitest verification suites:

| Domain | Verification File | Checked Baseline Criteria | Outcome |
| :--- | :--- | :--- | :--- |
| **Lv.1–90 Character & Weapon Curves** | [src/data/stat-curves.test.ts](../../src/data/stat-curves.test.ts) | Cross-checked against `genshin-db` across Lv.70/A4, Lv.80/A5, Lv.80/A6, Lv.90 (< 1.5% curve tolerance; exact Lv.90 SSOT) | Passed (4/4) |
| **DEF / RES / CRIT / EM Reaction Math** | [src/data/combat-formulas.test.ts](../../src/data/combat-formulas.test.ts) | Lv.90 vs Lv.100 DEF (`190/390`), Nahida C2 + Raiden C2 DEF shred/ignore stacking (`190/246`), piecewise RES (`combat-mechanics.ts`), CR `[0,1]` clamp, Amplifying/Additive/Transformative EM curves | Passed (4/4) |
| **Particle-Flow Energy Math** | [src/engines/team-energy-evaluator.test.ts](../../src/engines/team-energy-evaluator.test.ts) | Same-element (`3.0/1.8`), clear (`2.0/1.2`), off-element (`1.0/0.6`), Favonius white particles, Raiden Q flat refund, Shimenawa `+15` drain | Passed (2/2) |
| **Effect Deduplication & Gates** | [src/engines/mechanical-effects-resolver.test.ts](../../src/engines/mechanical-effects-resolver.test.ts) | Non-stacking `noblesse_4pc_atk` deduplication, additive TTDS + Noblesse, Chevreuse Pyro/Electro exclusivity, element-scoped RES shreds, unmapped v7.2 kit warning disclosure | Passed (3/3) |
| **14 Controlled Team Scenarios** | [src/engines/team-optimizer-golden.test.ts](../../src/engines/team-optimizer-golden.test.ts) | 1. Raiden National; 2. Hu Tao Furina MH; 3. Alhaitham Quickbloom + Nahida; 4. Mavuika Cinder City Melt; 5. Chevreuse Overload Pure vs Broken; 6. Kokomi `-100%` CRIT + 0 CRIT target; 7. Arlecchino Whimsy + Zhongli; 8. Nefer + Nod-Krai Uncertainty; 9. TTDS R5 Swap; 10. Mono Geo Husk + Zhongli; 11. Inventory Conflict & Lock; 12. Duplicate Traveler Rejection; 13. Faruzan C6; 14. 4pc + 1 Off-Piece Selection | Passed (6 suites, all 14 scenarios asserted) |

---

## 2. GCSim Compatibility & Boundary Handling

Because `gcsim.wasm` is not bundled in Project Celestia's browser runtime ([ADR-012](../decisions/0012-m13-team-optimizer-architecture.md)), M13 executes a deterministic TypeScript combat evaluator (`src/engines/team-combat-evaluator.ts`) paired with `exportTeamToGCSimConfig()` (`src/services/gcsim-adapter.ts`):
- Standard meta archetypes (e.g., Raiden National, Kazuha National, Hu Tao Double Hydro) export directly into runnable `gcsim` scripts (`unmappableEntities: []`) reflecting the active selected recommendation's artifacts and live configured `CombatScenarioConfig`.
- Unmapped Version 7.2 / Nod-Krai kits (`Odette`, `Prune`, custom weapons) are explicitly reported in both `unmappableEntities` (in `gcsim-adapter.ts`) and `unsupportedMechanics` / `ReliabilityStatus: 'qualified'` (M9 boundary guard via `evaluateEngineBoundaryReliability`).
