# Implementation Plan: M13 — Team-Aware Artifact Optimizer (M13.0 – M13.11)

> Prior milestone plans (`M10`, `M11`, `M12`) completed and archived in [docs/reports/m10-completion-report.md](../docs/reports/m10-completion-report.md), [docs/reports/m11-completion-report.md](../docs/reports/m11-completion-report.md), and [docs/reports/m12-completion-report.md](../docs/reports/m12-completion-report.md).
> Full bite-sized implementation plan: [docs/superpowers/plans/2026-12-05-m13-team-aware-artifact-optimizer.md](../docs/superpowers/plans/2026-12-05-m13-team-aware-artifact-optimizer.md).
> M13.0 Readiness Audit: [docs/reports/m13-readiness-report.md](../docs/reports/m13-readiness-report.md).

## Overview
Build Project Celestia's modular, provenance-aware **Team-Aware Artifact Optimizer** (`M13.1`–`M13.11`) evaluating and jointly optimizing artifacts across four-character teams with **Balanced** ($S_B = 0.55D + 0.25R + 0.15B + 0.05A$ gated by hard energy/rotation/mechanical feasibility) as the default objective, dynamic team-dependent stat targets, particle-flow ER evaluation, resin-ROI stop-farming advice, and safe advisory-first UX while preserving M9 reliability (`recommendation-reliability.ts`), M10 atomic rollback & worker recovery, M11 bundle/worker budgets, and M12 E2E guarantees.

## Architecture Decisions
- **Reuse M5/M7/M9/M10/M11 Foundations**: Reuse `artifact-validator.ts`, extracted pure PMF/Strongbox/Elixir/Dust math (`artifact-drop-math.ts` shared with `artifact-probability.ts`), `combat-mechanics.ts` (`calculateEffectiveResMultiplier`), `team-rules.ts`, `rotation-synthesizer.ts`, `engine-reliability.ts`, `solver-worker.ts`, and `solver-dispatcher.ts` without breaking existing M5/M7 views.
- **Strict Prose vs. Structured Mechanics Separation**: Build a typed `MechanicalEffect` registry (`M13.3`) and Lv.1–90 stat curves (`M13.2`); never fabricate numerical values from talent/weapon prose; surface unsupported mechanics and incomplete Enka/profile builds (`dataCompleteness`) as `qualified` / non-actionable via M9 contracts (`unattestedLocalDependencies`).
- **Decoupled GCSim Validation Adapter**: Because `gcsim.wasm` is not in the codebase, run fast deterministic TS combat evaluation in `solver-worker.ts` and provide `gcsim-adapter.ts` for config export and golden-scenario validation (`M13.4` + `M13.10`).
- **M11 Budget & Async Worker Protection**: Lazy-load `TeamOptimizerView` inside `ArtifactStopView` (keeping `TeamGeneratorView.tsx` untouched), load M13 engines in `solver-worker.ts` exclusively via dynamic `await import(...)` + `vite.config.ts` manual chunks (preserving the `<= 480 KB` static worker transitive graph), and support async `CANCEL` + `PROGRESS` streaming across `EVALUATE_TEAM_BUILD` and `OPTIMIZE_TEAM_ARTIFACTS`.
- **Atomic Persistence & Backup Parity**: Register `celestia_v2_saved_teams`, `celestia_v2_demo_teams`, and `celestia_backup_pre_optimizer_apply` across `storage-schemas.ts`, `storage.ts`, `storage-migration.ts`, and `backup.ts`.

## Checkpoints
- [x] M13.0: Readiness Audit, Gap Analysis & Initial Risk Register (`docs/reports/m13-readiness-report.md`)
- [x] M13.1: Optimization Domain Model, I/O Contracts & `ADR-012` (**Mandatory Approval Gate before M13.2**)
- [x] M13.2: Lv.1–90 Stat Curves, Deterministic Artifact Indexing & Four-Character Build Resolver
- [x] M13.3: Structured Mechanical Effects Registry, Stacking Rules & Talent-Action Mapper
- [x] M13.4: Verified Combat Formulas, Particle-Flow Energy Evaluator, Timeline Evaluator & GCSim Adapter
- [x] M13.5: Team-Optimized Dynamic Stat Targets (`Min` / `Optimal` / `Diminishing Return`)
- [x] M13.6 – M13.7: Pareto Candidate Generator, 4 Objectives (`Balanced` Default) & Joint Worker Optimizer
- [x] M13.8: Team-Wide Resin ROI, Shared Domain Efficiency & Stop-Farming Advisor
- [x] M13.9: Saved Team Presets, Stage Cache, Safe Review/Apply Modal & Accessible Optimizer UI
- [x] M13.10: Golden Scenarios, Simulation Comparison, Large-Inventory Benchmarks & E2E Journey `28`
- [x] M13.11: Defect Closure, Independent Review, `verify:all` Gate & M13 Closure Report
- [x] M14.0 – M14.9, M14.12: Product Polish, Design System, Onboarding, Progressive Explanations, Privacy/Feedback & Controlled Beta Readiness (`docs/reports/m14-completion-report.md`) — *Live M14.10 deployment & M14.11 external tester cohort pending user authorization.*

## Risks & Mitigations
See [docs/reports/m13-readiness-report.md](../docs/reports/m13-readiness-report.md) Section 8 (`R-01`–`R-10`) and [docs/superpowers/plans/2026-12-05-m13-team-aware-artifact-optimizer.md](../docs/superpowers/plans/2026-12-05-m13-team-aware-artifact-optimizer.md) `Review Focus`.
