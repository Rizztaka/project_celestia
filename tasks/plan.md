# Implementation Plan: M11 — Performance and Responsiveness (M11.0 – M11.9)

> Prior milestone plan (`M10 — Reliability, Account Safety and Recovery`) completed and archived in [docs/reports/m10-completion-report.md](docs/reports/m10-completion-report.md).

## Overview
Make Project Celestia fast, memory-bounded, and responsive across desktop and constrained mobile hardware (`Slow 4G + 4x CPU`), dramatically shrink initial landing and Web Worker transitive downloads, linearize quadratic import/ROI paths, and lock in CI budgets ahead of M13 while keeping `src/services/recommendation-reliability.ts` untouched (`ADR-009`) and preserving all M10 persistence and worker recovery safeguards.

## Architecture Decisions
- **Derived SSOT Projections & Validation IDs**: `scripts/sync-core-datasets.mjs` generates `src/data/characters-core.ts`, `src/data/character-constellation-summaries.ts`, and `src/data/weapons-core.ts` from untouched SSOTs (`characters.ts`, `weapons.ts`), enforced via Axis 7 in `scripts/audit-game-data.mjs` and `src/data/data-integrity.test.ts`; full modals hydrate dynamically on demand. `src/data/abyss-cycle-ids.ts` and `src/data/character-ids.ts` keep schema validation and dispatcher bundles slim.
- **Lazy Subfeatures & Worker Protocol Slimming**: Extracted `src/engines/team-swap-helper.ts`, `src/engines/abyss-swap.ts`, shared `src/components/createRetryableLazy.tsx`, and lazy `src/components/AbyssSubtabSection.tsx` with prefetching on hover/focus; kept collapsed `ReliabilityDetailsPanel` mounted (`aria-controls`); slimmed `SOLVE_THEATER` payloads via `EligibleCharacterOverride` and threaded explicit `ownedWeapons` cleanly through `solveAbyssDualTeams`.
- **Bounded Caches & Render Stability**: Raw-string keyed `storage.ts` cache with recursive `structuredClone` isolation & `storageRevision`; namespace-pinned debounced `savePullBudget`; `BoundedLruCache` + `canonicalDigest` (`src/services/bounded-cache.ts`) across gacha PMFs and all 5 analytical views; `React.memo` subcomponents, progressive rAF card batching, and 2 solving team skeleton placeholders + `TeamsSkeleton` `min-h-[960px]` eliminating post-solve CLS.
- **O(N) Engine & Import Linearization**: `Set<string>` signatures & `Map` weapon index in `good-parser.ts`; pre-indexed weapon sets/refinements in `pull-advisor.ts`; module-hoisted role sets & `WeakMap` tag caching in `team-rules.ts` / `team-generator.ts`.

## Checkpoints
- [x] M11.0: Performance Readiness Audit, Baseline & Bottleneck Register
- [x] M11.1: Device-Profile Budgets & Expanded CI / Benchmark Gates
- [x] M11.2: Derived SSOT Core Projections & Entry Preload Decoupling
- [x] M11.3: Feature & Subtab Lazy Loading (`TeamGeneratorView`, `AbyssSubtabSection`, `Navbar` Prefetch)
- [x] M11.4: React Render Memoization, Debounced Budget Writes & Encyclopedia Isolation
- [x] M11.5: Raw-String Storage Caching, $O(1)$ Lookups & Bounded PMF / View LRU Caches
- [x] M11.6: Compact `SOLVE_THEATER` Worker Payloads & Pull Advisor Offload Evaluation
- [x] M11.7: O(N) Linearization (`good-parser`, `pull-advisor`, `team-rules`, `abyss-solver`)
- [x] M11.8: Post-Solve CLS Fix, Progressive Batching & Multi-Browser Constrained Verification
- [x] M11.9: Independent Reviews, Final Budget Gates, Closure Reports & Full `verify:all`
