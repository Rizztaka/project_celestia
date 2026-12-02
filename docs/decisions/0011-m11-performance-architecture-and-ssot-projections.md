# ADR-011: M11 Performance Architecture, Derived SSOT Projections & Bounded Caching Contracts

## Status
Accepted (M11.1 – M11.9 Implemented)

## Date
2026-12-02

## Context
Following M9 ([ADR-009](0004-m9-data-trust-and-recommendation-reliability.md)) and M10 (Reliability, Account Safety & Recovery), Project Celestia serves Version 7.2 game intelligence across 128 canonical playable characters, 256 weapons, 64 artifact sets, 36 canonical provenance datasets, and multi-stage analytical solvers (`TeamGeneratorView`, `AbyssDualTeamView`, `ImaginariumTheaterView`, `PullAdvisorView`, `ArtifactStopView`, `RosterView`).

Before M11 optimization, direct baseline profiling established five structural bottlenecks:
1. **Heavy Initial Landing & Worker Transitive Waterfalls**: Initial `/` landing pulled `abyss-schedules`, `demo-artifacts`, full character prose/talents (`genshin-characters`, ~838 KB raw), and weapon prose/refinement arrays (`genshin-weapons`, ~455 KB raw), totaling ~1,999.94 KB raw landing transfer and ~1,525 KB raw in the Web Worker transitive chunk graph.
2. **Repeated `localStorage` JSON Re-Parsing & Linear Scans**: `storage.ts` re-parsed and schema-validated stored JSON arrays/maps on every access (`ArtifactStopView` render body + solver calls), and analytical engines performed repeated linear `CHARACTERS.find(...)` scans.
3. **Pull-Coupled Gacha Convolutions & Tab Solver Re-Dispatches**: Changing pull counts invalidated 4-star/5-star PMF arrays, and returning to solved views re-ran worker/main-thread solves unnecessarily.
4. **Quadratic & Inner-Loop Hotspots**: `computeGOODImportDiff` ($O(A^2)$ artifact signature scan), `mergeWeapons` ($O(W^2)$ array scans), `evaluateComprehensivePullROI` (repeated `getWeaponByKey` and weapon-inventory refinement scans), `team-rules.ts` per-slot `Set` allocations, and repeated `getSavedWeapons()` reads in `solveAbyssDualTeams`.
5. **Layout Shifts & Eager Encyclopedia Evaluation**: Empty-to-solved `TeamGeneratorView` height transitions triggered Slow 4G CLS (`0.1309` desktop before fix), while `ArtifactStopView` eagerly aggregated artifact recommenders across 64 sets even on initial tab open.

All optimizations were constrained by three non-negotiable project invariants:
- Preserve `src/services/recommendation-reliability.ts` completely untouched ([ADR-009](0004-m9-data-trust-and-recommendation-reliability.md)).
- Preserve M10 persistence validation, synchronous profile/weapon commits, Demo/Live namespace isolation, and worker `AbortSignal` / `15s` timeout / `10s` cooldown / `inputVersion` semantics.
- Maintain `src/data/characters.ts` (128 characters) and `src/data/weapons.ts` (256 weapons) as the sole manually edited SSOT files, and defer M13 Team-Aware Artifact Optimizer work strictly to M13.

## Decision

### 1. Deterministic Derived SSOT Projections (`characters-core.ts`, `weapons-core.ts`, `abyss-cycle-ids.ts`)
- **Derived Generator (`scripts/sync-core-datasets.mjs`)**: Generates `src/data/characters-core.ts` (`CHARACTERS_CORE`, `CHARACTER_CORE_BY_ID`, `CHARACTER_CORE_BY_NORM_KEY`), `src/data/character-constellation-summaries.ts` (short summaries for Pull Advisor), and `src/data/weapons-core.ts` (`WEAPONS_CORE`, `WEAPONS_CORE_BY_KEY`, `WEAPONS_CORE_BY_TYPE`, `getWeaponCoreByKey`) directly from `src/data/characters.ts` and `src/data/weapons.ts`.
- **Full Hydration on Demand**: `CharacterDetailModal.tsx` lazily imports `src/data/characters.ts` and `src/data/weapons.ts` with retry/error recovery only when inspecting a character detail modal.
- **IDs Without Catalog Weight**: `src/data/abyss-cycle-ids.ts` and `src/data/character-ids.ts` supply validation constants to `storage.ts`, `storage-schemas.ts`, and `solver-dispatcher.ts` without statically bundling prose/schedule catalogs.
- **Automated Parity Enforcement**: `scripts/audit-game-data.mjs` (Axis 7) and `src/data/data-integrity.test.ts` assert 100% field-by-field parity between core projections and canonical SSOT datasets on every CI run.

### 2. Lazy Feature Boundaries & Worker Transitive Slimming
- **Subtab & Swap Helper Splitting**: Extracted `src/engines/abyss-swap.ts` (from `abyss-solver.ts`), `src/engines/team-swap-helper.ts` (from `TeamGeneratorView.tsx`), and lazy `src/components/AbyssSubtabSection.tsx` behind shared `createRetryableLazy` (`src/components/createRetryableLazy.tsx`) + `FeatureErrorBoundary` with hover/focus prefetching on `EndgameView.tsx` and `Navbar.tsx`. Kept `ReliabilityDetailsPanel` eagerly mounted to preserve M9 `aria-controls` DOM targets.
- **Compact `SOLVE_THEATER` Protocol (`EligibleCharacterOverride`)**: `dispatchAutoDraftTheater` (`src/services/solver-dispatcher.ts`) projects canonical eligible characters down to `{ id, isOwned, isTrial, level, constellation }` (carrying `customCharacter` only when an ID is outside `CANONICAL_CHARACTER_IDS`), while `src/workers/solver-worker.ts` hydrates base fields from `CHARACTER_CORE_BY_ID` while remaining backward-compatible with direct `eligible` payloads.
- **Explicit Weapon Context**: Threaded `ownedWeapons` cleanly from `App.tsx` → `EndgameView` → `AbyssSubtabSection` → `AbyssDualTeamView` → `dispatchSolveAbyss` → `solver-worker.ts` → `solveAbyssDualTeams` (fixing worker/main-thread parity and cache invalidation).

### 3. Raw-String Keyed Storage Cache & Namespace-Safe Debouncing
- **Raw-String Cache (`src/services/storage.ts`)**: Caches parsed/validated results for profiles, artifacts, and weapons keyed by `(storageKey, rawString)` with recursive deep cloning (`cloneCachedValue` via `structuredClone` + plain-object fallback) so external caller mutations (including nested `substats` or `talents`) cannot poison cached entries. Direct external `localStorage.setItem` / `removeItem` invalidates on the next read automatically; mutating storage helpers increment `storageRevision`.
- **Namespace-Pinned Budget Flush (`src/components/PullAdvisorView.tsx`, `src/services/storage.ts`)**: `PullAdvisorView` debounces `savePullBudget` (150ms) and captures `{ budget, isDemo }` alongside the write, targeting `savePullBudget(budget, isDemo)` on both timer completion and unmount cleanup so rapid Demo/Live namespace switches never write across namespaces.

### 4. Bounded LRU Caching & Canonical Digest Contract (`src/services/bounded-cache.ts`)
- **`BoundedLruCache<K, V>` & `canonicalDigest`**: Zero-clone canonical serialization for JSON-like objects (preserving `[undefined]` as `'[null]'`) paired with fixed-capacity LRU caches:
  - Gacha PMF caches (`maxEntries = 64`, `Object.freeze(...)` arrays): `SINGLE_COPY_4STAR_PMF_CACHE` (`gacha-4star.ts`), `CHARACTER_MULTI_COPY_STEPS_CACHE` & `TARGET_PMF_CACHE` keyed cleanly on `weaponGuaranteed` / `maxDropsCap` (`gacha-math.ts`).
  - Analytical view caches (`maxEntries = 4`, automatically bypassed when Vitest mocks or custom dispatchers are active): `TeamGeneratorView.tsx`, `AbyssDualTeamView.tsx`, `ImaginariumTheaterView.tsx` (keyed on per-character `eligibleOverrides` + `userLocks` + `lockedActNumbers`), `PullAdvisorView.tsx`, and `ArtifactStopView.tsx`. All keys scope on Demo/Live mode, `CURRENT_GAME_VERSION`, and resolved `evaluatedAt`.

### 5. Algorithmic Linearization & Mobile Layout Stability
- **Linearized Algorithms**: $O(A)$ `computeGOODImportDiff` & $O(W)$ `mergeWeapons` (`good-parser.ts`); pre-indexed `candidateWeaponKeySet` / `ownedWeaponMaxRefinementMap` / frozen sandbox candidates (`pull-advisor.ts`); module-hoisted role `Set` constants & `WeakMap` tag caching (`team-rules.ts`, `team-generator.ts`).
- **Rendering & CLS Stabilization**: Memoized `Navbar`, `ArtifactSlotCard`, `EncyclopediaSetCard`, `CharacterCard`; progressive rAF chunked rendering in `RosterView.tsx` & `TeamGeneratorView.tsx` (`React` card batching on desktop/mobile); 2 solving skeleton cards + `min-h-[960px]` `TeamsSkeleton` in `ViewSkeleton.tsx` eliminating post-solve footer layout shifts.

## Consequences
- **Positive**: Initial landing waterfall dropped from ~2.0 MB raw to **831.85 KB raw / 194.29 KB gzip** (well within `<= 860 KB raw / <= 220 KB gz` gates), and Web Worker transitive chunks dropped from ~1,525 KB raw to **452.03 KB raw / 99.40 KB gzip** (`<= 480 KB raw / <= 105 KB gz`).
- **Positive**: `computeGOODImportDiff` (`3,000` artifacts) fell from `828.73 ms` to `< 15 ms` in Node, and `evaluateComprehensivePullROI` (`128c/256w`) dropped from `98.68 ms` to `<= 30 ms`, establishing low-overhead primitives for **M13 — Team-Aware Artifact Optimizer**.
- **Trade-off**: Derived core datasets require running `pnpm run sync:core` whenever `characters.ts` or `weapons.ts` is edited; `scripts/audit-game-data.mjs` enforces parity automatically so stale projections cannot merge silently.
