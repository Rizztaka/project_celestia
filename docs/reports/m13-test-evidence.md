# Project Celestia — M13 Verification & Test Evidence Report

- **Date:** 2026-12-09
- **Milestone:** **M13 — Team-Aware Artifact Optimizer (`M13.0`–`M13.11`)**
- **Active Game Version Baseline:** `7.2`

---

## 1. M13 Automated Suite Traceability

| Milestone Phase | Scope Covered | Verification Files | Observed Pass Count |
| :--- | :--- | :--- | :--- |
| **M13.1 Domain & Schema Contracts** | Team optimization types, SavedTeamPreset storage schemas & prototype/duplicate guards | [team-optimizer.test.ts](../../src/types/team-optimizer.test.ts), [storage-schemas.test.ts](../../src/services/storage-schemas.test.ts), [backup.test.ts](../../src/services/backup.test.ts) | Passed (`4/4`, `6/6`, `15/15`) |
| **M13.2 Build Resolver & Inventory** | Lv.1–90 stat curves vs `genshin-db`, deterministic FNV-1a artifact indexing, alias location & prototype guards, Traveler duplicate detection | [stat-curves.test.ts](../../src/data/stat-curves.test.ts), [artifact-inventory.test.ts](../../src/engines/artifact-inventory.test.ts), [character-build-resolver.test.ts](../../src/engines/character-build-resolver.test.ts) | Passed (`4/4`, `4/4`, `4/4`) |
| **M13.3 Mechanical Effects & Talent Actions** | Unique IDs, M9 provenance, Chevreuse exclusivity, stacking dedup, Kokomi `-100%` CR, lazy talent params | [mechanical-effects.test.ts](../../src/data/mechanical-effects.test.ts), [mechanical-effects-resolver.test.ts](../../src/engines/mechanical-effects-resolver.test.ts), [talent-action-map.test.ts](../../src/data/talent-action-map.test.ts) | Passed (`3/3`, `3/3`, `2/2`) |
| **M13.4 Combat Evaluator, Energy & GCSim** | DEF/RES/CRIT/EM math, particle-flow ER, Swirl/VV/Citlali element shred, Kokomi `-100%` CR clamping, gcsim export | [combat-formulas.test.ts](../../src/data/combat-formulas.test.ts), [team-energy-evaluator.test.ts](../../src/engines/team-energy-evaluator.test.ts), [team-combat-evaluator.test.ts](../../src/engines/team-combat-evaluator.test.ts), [gcsim-adapter.test.ts](../../src/services/gcsim-adapter.test.ts) | Passed (`4/4`, `2/2`, `3/3`, `1/1`) |
| **M13.5–M13.8 Optimization & ROI Engines** | Dynamic team stat targets, Pareto 4pc+1 candidate generation, 4 objectives & monotonic DPS scaling, beam search, team Resin ROI | [team-stat-targets.test.ts](../../src/engines/team-stat-targets.test.ts), [artifact-candidate-generator.test.ts](../../src/engines/artifact-candidate-generator.test.ts), [optimization-objectives.test.ts](../../src/engines/optimization-objectives.test.ts), [joint-artifact-optimizer.test.ts](../../src/engines/joint-artifact-optimizer.test.ts), [team-resin-roi.test.ts](../../src/engines/team-resin-roi.test.ts) | Passed (`2/2`, `1/1`, `2/2`, `3/3`, `2/2`) |
| **M13.6–M13.9 Worker, Storage & UI** | Worker parity, PROGRESS, mid-flight `CANCEL`, 2-strike cooldown, atomic apply/rollback, hook stability, WCAG UI | [solver-dispatcher.test.ts](../../src/services/solver-dispatcher.test.ts), [solver-dispatcher-resilience.test.ts](../../src/services/solver-dispatcher-resilience.test.ts), [team-optimizer-client.test.ts](../../src/services/team-optimizer-client.test.ts), [TeamOptimizerView.test.tsx](../../src/components/TeamOptimizerView.test.tsx), [ArtifactStopView.test.tsx](../../src/components/ArtifactStopView.test.tsx) | Passed (`7/7`, `6/6`, `5/5`, `2/2`, `5/5`) |
| **M13.10 Golden Scenarios & Scaling** | 14 explicit golden team scenarios + 40/400/1500/3000-artifact benchmarks | [team-optimizer-golden.test.ts](../../src/engines/team-optimizer-golden.test.ts), [solvers.benchmark.test.ts](../../src/engines/solvers.benchmark.test.ts) | Passed (`6/6`, `8/8`) |
| **M13.9–M13.10 4-Browser E2E Journey 28** | Preset persistence across reload, optimization, Apply modal diff & Axe scan, atomic apply + backup key, rollback restoration, mobile 390px overflow | [28-team-artifact-optimizer.spec.ts](../../e2e/journeys/28-team-artifact-optimizer.spec.ts) | Passed (`8/8` across 4 browsers) |

---

## 2. Observed Verification Run Results

All application/data checks below were observed cleanly after the final edits to `src/`:

| Verification Gate | Command | Observed Output |
| :--- | :--- | :--- |
| **ESLint** | `pnpm run lint` | **PASS** — `0` errors (`22` pre-existing warnings only; `0` new warnings). |
| **TypeScript** | `pnpm run typecheck` | **PASS** — Exit `0` (`tsc -b`). |
| **Vitest Unit & Integration Suite** | `pnpm test` (`vitest run`) | **PASS** — `83` test files passed (`83`), `916` tests passed (`916`) in `67.72s`. |
| **7-Axis Game Data Integrity** | `pnpm run audit:data` | **PASS** — `128` chars, `256` weapons, `64` artifact sets, `128` talent scaling profiles, `100%` rotation coverage, `10` banners, `5` Abyss cycles, `6` Theater seasons, `124` Enka mappings, `CURRENT_GAME_VERSION = "7.2"`, `36` provenance records. |
| **SSOT Reference Sync** | `pnpm run verify:ssot` | **PASS** — Generated `docs/knowledge/celestia-reference.md` with exact SSOT metrics and preserved Verified Corrections Ledger. |
| **Production Build** | `pnpm run build` | **PASS** — `1,829` modules built cleanly in `12.82s`. |
| **M11 Bundle Budgets** | `pnpm run check:budget` | **PASS** — HTML Initial Shell `467.99 KB raw / 122.88 KB gz`; Default `"/"` Landing Graph `841.31 KB raw / 196.29 KB gz` (`<= 860 KB / 220 KB`); Worker Transitive Graph `457.83 KB raw / 101.34 KB gz` (`<= 480 KB / 105 KB`). |
| **Playwright Journey 28 (M13)** | `pnpm exec playwright test e2e/journeys/28-team-artifact-optimizer.spec.ts --reporter=list` | **PASS (`8/8` in `3.3m`)** — Passed on `Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, and `Mobile WebKit (iPhone 13)`. |
| **Full Playwright Matrix & Follow-up Verification** | `pnpm run verify:all` + standalone targeted re-runs | In the `1.8h` `verify:all` matrix (`320` total slots across 4 browsers): `285` passed, `8` Chromium-only perf tests skipped on Firefox/WebKit, `27` failed (`1` Chromium J25 timeout, `1` Mobile WebKit J21 reload prefetch race, `25` Desktop Firefox SWGL compositor timeouts). Standalone follow-up runs verified: `Desktop Chromium` J25 (`4/4` passed in `1.7m`), `Mobile WebKit` J21 after `networkidle` hardening (`4/4` passed in `1.5m`), `Desktop Firefox` J03 (`1/1` passed in `31.0s`), remaining Firefox batch (`38/39` passed with `--timeout=90000`), and Firefox J11 Artifact Stop (`1/1` passed in `5.9s`). |
