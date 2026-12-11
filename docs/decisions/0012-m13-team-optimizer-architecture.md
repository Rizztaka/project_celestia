# ADR-012: Team-Aware Artifact Optimizer Architecture (M13)

- **Status:** Accepted
- **Date:** 2026-12-05
- **Milestone:** M13 — Team-Aware Artifact Optimizer (`M13.0–M13.11`)
- **Continues:** [ADR-010](0010-team-aware-artifact-optimizer-scope.md), [ADR-009](0004-m9-data-trust-and-recommendation-reliability.md), [ADR-011](0011-m11-performance-architecture-and-ssot-projections.md)

---

## 1. Context

Project Celestia's M7 engine (`artifact-probability.ts`) evaluates artifacts for one character in isolation using static stat weights and a coarse `TeamContext`. Milestone M13 expands Celestia into a genuinely team-aware four-character build evaluator, dynamic stat-target engine, joint inventory optimizer, and team-wide Resin ROI advisor while keeping M9 trust boundaries, M10 account/worker recovery, and M11 bundle/performance gates intact.

---

## 2. Architectural Decisions

### 2.1 Eight-Stage Modular Pipeline & Stage Invalidation
M13 executes as an explicit, independently testable 8-stage pipeline:
1. `CharacterBuildResolver` (`src/engines/character-build-resolver.ts`) + `artifact-inventory.ts` + `stat-curves.ts`
2. `MechanicalEffectsRegistry` (`src/data/mechanical-effects.ts` + `src/engines/mechanical-effects-resolver.ts` + `src/data/talent-action-map.ts`)
3. `TeamCombatEvaluator` (`src/data/combat-formulas.ts` + `src/engines/team-energy-evaluator.ts` + `src/engines/team-combat-evaluator.ts`)
4. `TeamStatTargetEngine` (`src/engines/team-stat-targets.ts`)
5. `JointArtifactOptimizer` (`src/engines/artifact-candidate-generator.ts` + `src/engines/joint-artifact-optimizer.ts`)
6. `ObjectiveEvaluator` (`src/engines/optimization-objectives.ts`)
7. `TeamResinRoiAdvisor` (`src/engines/team-resin-roi.ts` + shared `src/engines/artifact-drop-math.ts`)
8. `ExplainableRecommendations` (`src/services/team-optimizer-client.ts` + `src/components/TeamOptimizerView.tsx`)

Each stage computes a deterministic hash key (`StageCacheKeys`) so changing one artifact invalidates build/combat/search/ROI without reloading canonical game data or re-compiling unrelated team presets.

### 2.2 Balanced Default Objective & Hard Feasibility Gates
The default objective is **Balanced**:
$$S_B = 0.55D + 0.25R + 0.15B + 0.05A$$
Where $D$ = normalized team practical DPS uplift, $R$ = combat & ER reliability, $B$ = build & stat-target efficiency, and $A$ = account swap/resource efficiency. **Hard feasibility gates** (sufficient rotation ER, valid slots, zero duplicate `instanceId` across teammates, weapon class compatibility) constrain `Balanced` rankings so raw damage cannot mask an unplayable ER deficit. `Max Damage`, `Comfortable`, and `Resin Efficiency` share the same evaluator while surfacing trade-offs and shortfalls transparently.

### 2.3 Enka Policy, Weapon Precedence & Missing-Data Qualification
- **Enka Policy:** `src/services/enka.ts` remains roster-ID-only in M13 (preserving M10/M12 `E2E-04` and `E2E-09` contracts). Characters synced via Enka without GOOD equipment/talents are marked in `DataCompletenessReport` (`isEnkaProfileIncomplete`, `missingWeapon`, `missingArtifacts`, `ascensionInferred`, `talentsInferred`) and explicitly qualified (`Approximation`).
- **Weapon Precedence:** `requestOverride > OwnedWeapon(location === charId) > OwnedCharacterProfile.weapon > missingWeapon`.
- **Ascension & Talent Fallbacks:** Missing ascension infers the minimum legal ascension for `level` (`ascensionInferred: true`); missing talents default conservatively (`{ auto: 8, skill: 8, burst: 8 }`, `talentsInferred: true`).

### 2.4 M9 Reliability & Provenance Discipline
- Never fabricate numeric mechanics from descriptive text; every entry in `MECHANICAL_EFFECTS_REGISTRY` carries explicit `provenance`, `confidence`, and `version`.
- M13 engines invoke `evaluateEngineBoundaryReliability()` (`src/services/engine-reliability.ts`) referencing attested SSOT datasets (`characters_v7_2_batch7`, `weapons_v7_2_signatures`, `talent_scaling_v7_2_curves`, `artifact_weights_v7_2`, `rotations_v7_2_catalog`) and declaring unattested/approximated M13 tables in `unattestedLocalDependencies` so `RecommendationReliability` fails closed (`status: 'qualified'`, `isActionable: false`) until formally attested across `provenance-registry.ts`, `recommendation-reliability.ts`, `recommendation-reliability.test.ts`, and `audit-game-data.mjs`.

### 2.5 M11 Bundle & Async Worker Isolation
- `Default "/"` Landing Graph (`832.09 KB / 860 KB`) and `Worker Transitive Graph` (`452.22 KB / 480 KB`) have narrow headroom.
- `TeamOptimizerView.tsx` loads lazily via `createRetryableLazy` inside `ArtifactStopView.tsx` (leaving `TeamGeneratorView.tsx` untouched).
- `src/workers/solver-worker.ts` loads M13 engines exclusively via dynamic `await import('../engines/joint-artifact-optimizer')`, keeping the static worker graph untouched, while `handleSolverWorkerMessage` supports `async`/`await`, `Map<number, AbortController>` for `CANCEL`, cooperative macrotask yielding, and `PROGRESS` streaming.

### 2.6 GCSim Validation Boundary
Because `gcsim.wasm` is not shipped in the repository, the runtime optimizer uses Celestia's deterministic TypeScript combat evaluator, while `src/services/gcsim-adapter.ts` translates supported teams/rotations into GCSim configs and flags unsupported v7.2 kits explicitly for offline/CI parity validation.

---

## 3. Consequences

- M5/M7 engines (`analyzeArtifactBuild`, `generateBestTeams`) remain intact with zero regression.
- All artifact allocations are advisory by default; applying a recommended loadout requires explicit user confirmation in `TeamOptimizerApplyModal` backed by `createSafetySnapshot` + `rollbackToBackup`.
