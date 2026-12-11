# Project Celestia — Current Handoff (Post-M13 Closure)

- **Date:** 2026-12-09
- **Active Branch:** `master`
- **Active Game Version Baseline:** `7.2` (`src/data/game-version.ts`)
- **Completed Milestones:** M0 – M13 (`M13.0 – M13.11`)
- **Next Milestone:** **M14 — Product Polish and Controlled Beta**

---

## 1. What M13 Completed (Keeping M9, M10, M11 & M12 Guarantees Intact)

1. **Architecture & Build Resolution (`M13.1`, `M13.2`)**:
   - Authored [ADR-012](../decisions/0012-m13-team-optimizer-architecture.md) and [src/types/team-optimizer.ts](../../src/types/team-optimizer.ts) plus `SavedTeamPreset` ([src/types/genshin.ts](../../src/types/genshin.ts)).
   - Implemented Lv.1–90 character & weapon stat curves ([src/data/stat-curves.ts](../../src/data/stat-curves.ts)), deterministic FNV-1a + occurrence artifact indexing (`instanceId`, $O(1)$ set key normalization, validator quarantine) ([src/engines/artifact-inventory.ts](../../src/engines/artifact-inventory.ts)), and 4-character build snapshot resolver ([src/engines/character-build-resolver.ts](../../src/engines/character-build-resolver.ts)).
2. **Mechanical Effects, Combat Formulas, Energy & GCSim Adapter (`M13.3`, `M13.4`)**:
   - Built structured `MECHANICAL_EFFECTS_REGISTRY` and `MECHANICAL_COVERAGE_MATRIX` ([src/data/mechanical-effects.ts](../../src/data/mechanical-effects.ts)), lazy talent multiplier extractor ([src/data/talent-action-map.ts](../../src/data/talent-action-map.ts)), and deduplicating effect resolver ([src/engines/mechanical-effects-resolver.ts](../../src/engines/mechanical-effects-resolver.ts)) enforcing Chevreuse exclusivity, Nightsoul/Moonsign gates, constellations, and honest reporting of unmodeled kits.
   - Built exact DEF/RES/CRIT/EM/reaction math ([src/data/combat-formulas.ts](../../src/data/combat-formulas.ts)), particle-flow ER evaluator ([src/engines/team-energy-evaluator.ts](../../src/engines/team-energy-evaluator.ts)), fast compiled combat evaluator ([src/engines/team-combat-evaluator.ts](../../src/engines/team-combat-evaluator.ts)), and GCSim export adapter ([src/services/gcsim-adapter.ts](../../src/services/gcsim-adapter.ts)).
3. **Dynamic Stat Targets, Joint Search, Multi-Objective Scoring & Resin ROI (`M13.5`–`M13.8`)**:
   - Implemented dynamic team stat targets distinguishing sheet vs. combat-buffed states (`Minimum`, `Optimal`, `Diminishing Return`) ([src/engines/team-stat-targets.ts](../../src/engines/team-stat-targets.ts)).
   - Implemented multi-objective Pareto slot pruning ([src/engines/artifact-candidate-generator.ts](../../src/engines/artifact-candidate-generator.ts)), **Balanced** default scoring ($S_B = 0.55D + 0.25R + 0.15B + 0.05A$) + 3 additional modes with hard ER/uniqueness gates ([src/engines/optimization-objectives.ts](../../src/engines/optimization-objectives.ts)), and async joint search (`exhaustive` / `beam_coordinate`) ([src/engines/joint-artifact-optimizer.ts](../../src/engines/joint-artifact-optimizer.ts)) offloaded dynamically in [src/workers/solver-worker.ts](../../src/workers/solver-worker.ts) & [src/services/solver-dispatcher.ts](../../src/services/solver-dispatcher.ts).
   - Implemented team-wide Resin ROI, shared domain synergies, Strongbox/Elixir/Dust guidance, and stop-farming thresholds ([src/engines/team-resin-roi.ts](../../src/engines/team-resin-roi.ts)).
4. **Persistence, Lazy UI, Verification & Independent Review (`M13.9`–`M13.11`)**:
   - Added saved teams storage (`celestia_v2_saved_teams`, `celestia_v2_demo_saved_teams`, `celestia_backup_pre_optimizer_apply`) across `storage-schemas.ts`, `storage.ts`, `storage-migration.ts`, and `backup.ts`; created atomic apply/rollback client ([src/services/team-optimizer-client.ts](../../src/services/team-optimizer-client.ts)); mounted lazy `TeamOptimizerView` inside `ArtifactStopView.tsx` preserving hook order and M11 bundle budgets.
   - Published [m13-accuracy-and-sim-report.md](../reports/m13-accuracy-and-sim-report.md), [m13-performance-report.md](../reports/m13-performance-report.md), [m13-mechanical-coverage.md](../reports/m13-mechanical-coverage.md), [m13-defect-register.md](../reports/m13-defect-register.md), [m13-test-evidence.md](../reports/m13-test-evidence.md), and [m13-completion-report.md](../reports/m13-completion-report.md).

---

## 2. Next Up: M14 — Product Polish and Controlled Beta

Proceed to **M14 — Product Polish and Controlled Beta** in [ROADMAP.md](../ROADMAP.md) while keeping `pnpm run verify:all` (`lint`, `typecheck`, `test`, `audit:data`, `verify:ssot`, `build`, `check:budget`, `test:e2e`) green.
