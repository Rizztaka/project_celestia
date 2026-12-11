# Project Celestia — M13 Closure & Release Readiness Report

- **Date:** 2026-12-09
- **Milestone:** **M13 — Team-Aware Artifact Optimizer (`M13.0` – `M13.11`)**
- **Active Version Baseline:** `7.2` (`src/data/game-version.ts`)

---

## 1. Exact Final Branch, Baseline & Scope Summary

- **Branch:** `master` (base commit `6bda71cdb15c50dc79c4c0bbda82afa50cd314b4` + complete M13 working tree deliverables)
- **Implementation Scope:** Delivered all 12 M13 subphases (`M13.0` Readiness Audit through `M13.11` Closure):
  - 4-character build & inventory resolution (`src/engines/artifact-inventory.ts`, `src/engines/character-build-resolver.ts`, `src/data/stat-curves.ts`)
  - Structured mechanical effects registry & lazy talent action extractor (`src/data/mechanical-effects.ts`, `src/data/talent-action-map.ts`, `src/engines/mechanical-effects-resolver.ts`)
  - Team combat, energy-flow & GCSim export engine (`src/data/combat-formulas.ts`, `src/engines/team-energy-evaluator.ts`, `src/engines/team-combat-evaluator.ts`, `src/services/gcsim-adapter.ts`)
  - Dynamic stat targets & Pareto/beam joint artifact optimizer (`src/engines/team-stat-targets.ts`, `src/engines/artifact-candidate-generator.ts`, `src/engines/optimization-objectives.ts`, `src/engines/joint-artifact-optimizer.ts`)
  - Team-wide Resin ROI & stop-farming advisor (`src/engines/team-resin-roi.ts`)
  - Worker offloading, saved team presets, atomic pre-apply backup/rollback client & accessible UI (`src/workers/solver-worker.ts`, `src/services/solver-dispatcher.ts`, `src/services/team-optimizer-client.ts`, `src/components/TeamOptimizerView.tsx`, `src/components/optimizer/*`, integrated into `src/components/ArtifactStopView.tsx`)

---

## 2. Architecture Changes & Component Inventory

- **Architecture Decision Record:** [ADR-012](../decisions/0012-m13-team-optimizer-architecture.md)
- **Existing Components Reused Directly (No Parallel Replacements):**
  - `src/engines/artifact-validator.ts` (`validateArtifactPiece` roll decomposition & quarantine)
  - `src/engines/artifact-probability.ts` (`calculateSlotUpgradeProbability` reused by `team-resin-roi.ts`)
  - `src/engines/rotation-synthesizer.ts` & `src/engines/combat-mechanics.ts`
  - `src/engines/team-rules.ts` (`isHealerCharacter`, `isShielderCharacter`, `calculateComfortScore`, `evaluateEnergyBattery`)
  - `src/services/recommendation-reliability.ts` & `src/services/engine-reliability.ts` (`evaluateEngineBoundaryReliability` untouched M9 SSOT)
  - `src/services/storage.ts`, `src/services/storage-migration.ts` (`createSafetySnapshot`, `rollbackToBackup`), `src/services/solver-dispatcher.ts`, `src/hooks/useModalAccessibility.ts`, `src/components/RecommendationReliabilityBanner.tsx`, `src/components/ReliabilityDetailsPanel.tsx`
- **New Modules Introduced:**
  - Types: `src/types/team-optimizer.ts` (+ `SavedTeamPreset` in `src/types/genshin.ts`)
  - Data: `src/data/stat-curves.ts`, `src/data/mechanical-effects.ts`, `src/data/talent-action-map.ts`, `src/data/combat-formulas.ts`
  - Engines: `src/engines/artifact-inventory.ts`, `src/engines/character-build-resolver.ts`, `src/engines/mechanical-effects-resolver.ts`, `src/engines/team-energy-evaluator.ts`, `src/engines/team-combat-evaluator.ts`, `src/engines/team-stat-targets.ts`, `src/engines/artifact-candidate-generator.ts`, `src/engines/optimization-objectives.ts`, `src/engines/joint-artifact-optimizer.ts`, `src/engines/team-resin-roi.ts`
  - Services & UI: `src/services/gcsim-adapter.ts`, `src/services/team-optimizer-client.ts`, `src/components/TeamOptimizerView.tsx`, `src/components/optimizer/TeamOptimizerSetupPanel.tsx`, `src/components/optimizer/TeamOptimizerResultsPanel.tsx`, `src/components/optimizer/TeamOptimizerApplyModal.tsx`

---

## 3. Coverage, Accuracy, GCSim & Optimization Results

- **Mechanical Coverage:** `128` characters & `256` weapons (Lv.1–90 curves), `37` combat / `64` master artifact sets, `6` elemental resonances, `18` conditional 4pc sets, `10` priority weapons, `15` priority character passives/constellations, and `13` curated character talent-action curves (`docs/reports/m13-mechanical-coverage.md`).
- **Calculation Accuracy & Golden Library:** Core formulas cross-checked against `genshin-db` & exact Genshin mechanics (`stat-curves.test.ts` `4/4`, `combat-formulas.test.ts` `4/4`, `team-energy-evaluator.test.ts` `2/2`); `14` controlled golden scenarios verified in `team-optimizer-golden.test.ts` (`6/6`), including Kokomi `-100%` CRIT clamping, Chevreuse Pyro/Electro exclusivity, element-scoped RES shreds, and M9 `'qualified'` disclosure on unmodeled v7.2 Nod-Krai kits (`docs/reports/m13-accuracy-and-sim-report.md`).
- **GCSim Adapter:** `exportTeamToGCSimConfig` exports live scenario settings + selected recommendation slots to runnable `gcsim` scripts and discloses unmapped v7.2 entities cleanly in `unmappableEntities`.
- **Joint Optimization & 4 Objectives:** Supports `exhaustive` (up to `450` Cartesian team build combinations) and deduplicated `beam_coordinate` search (`BEAM_WIDTH = 6`), zero duplicate `instanceId` allocation, locked teammate gear (`swapCountFromCurrent === 0`), 4pc+1 off-piece construction, and 4 objectives (`balanced` default $S_B = 0.55D + 0.25R + 0.15B + 0.05A$ with monotonic non-saturating `damageD`, `max_damage`, `comfortable`, `resin_efficiency`).

---

## 4. Performance, Reliability, UI & Regression Results

- **Performance & Bundle Isolation:** Default `"/"` Landing Graph `841.31 KB raw / 196.29 KB gz` (`<= 860 KB / 220 KB`), Worker Transitive Graph `457.83 KB raw / 101.34 KB gz` (`<= 480 KB / 105 KB`); `optimizeTeamArtifacts` executes in `210.3ms`–`530.2ms` across `40`–`3,000` artifacts with zero truncation (`docs/reports/m13-performance-report.md`).
- **Worker Recovery & Atomic Apply Safety:** Dynamic `await import('../engines/joint-artifact-optimizer')` runs `EVALUATE_TEAM_BUILD` and `OPTIMIZE_TEAM_ARTIFACTS` with `PROGRESS` events, mid-flight `CANCEL`, 2-strike circuit-breaker cooldown (`'cooldown_fallback'`), and fail-closed `celestia_backup_pre_optimizer_apply` rollback (`team-optimizer-client.test.ts` `5/5`, `solver-dispatcher.test.ts` `7/7`, `solver-dispatcher-resilience.test.ts` `6/6`).
- **UI & Cross-Browser E2E:** Accessible tab inside `ArtifactStopView.tsx` (preserving hook indices), keyboard-focusable Apply diff modal (`tabIndex={0}` region), WCAG 2.2 AA Axe checks, atomic apply + rollback (`28-team-artifact-optimizer.spec.ts` `8/8` across Chromium, Firefox, Mobile Chromium, and Mobile WebKit).
- **Regression Suite:** `pnpm run lint` (`0` errors / `22` pre-existing warnings), `pnpm run typecheck` (`0` errors), `pnpm test` (`83` files / `916` tests passed), `pnpm run audit:data` (`7/7` axes), `pnpm run verify:ssot` (`passed`), plus targeted Playwright E2E follow-up passes (`docs/reports/m13-test-evidence.md`).

---

## 5. Remaining Limitations, Deferred Features & Review Decision

- **Remaining Limitations:**
  - Unmapped character passives/constellations/weapons fall back to role-calibrated multipliers with explicit `unsupportedMechanics` and M9 `status: 'qualified'`, `isActionable: false`.
  - In-browser `gcsim.wasm` execution is deferred; M13 provides runnable `.txt` script export parity instead.
  - Headless Windows `Desktop Firefox` SWGL compositor contention can exceed the `45s` test timeout during continuous 320-test single-worker runs (standalone Firefox re-runs with `90s` timeout passed cleanly; documented in `m13-defect-register.md`).
- **Deferred to M14:** Expanding curated `MECHANICAL_EFFECTS_REGISTRY` / `CURATED_CHARACTER_HITS` coverage across additional niche/new characters, full M14 UX polish/onboarding/artifact score replacement across secondary views, and controlled voluntary beta readiness (`docs/ROADMAP.md`).
- **Final Review & Deployment Decision:** All Critical and Required findings raised by independent `code-reviewer` and `test-engineer` audits have been resolved (`DEF-M13-01`–`DEF-M13-10`). **M13 is closed and approved on `master` (`m13-release`) to proceed to M14 — Product Polish and Controlled Beta.**
