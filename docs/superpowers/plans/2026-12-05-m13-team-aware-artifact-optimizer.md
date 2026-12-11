# M13 — Team-Aware Artifact Optimizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Execution Gate:** Do **NOT** begin `M13.2`–`M13.11` feature implementation until `M13.0` ([m13-readiness-report.md](../../reports/m13-readiness-report.md)) and `M13.1` (Domain Model, Contracts & `ADR-012`) have been independently reviewed and approved by the user.

**Goal:** Build Celestia's modular, deterministic, provenance-aware **Team-Aware Artifact Optimizer** (`M13.1`–`M13.11`) that evaluates and jointly optimizes artifacts across a four-character team using **Balanced** as the default objective, dynamic team-dependent stat targets, particle-flow ER evaluation, resin-ROI stop-farming advice, and safe advisory-first UX.

**Architecture:** An 8-stage modular pipeline (`CharacterBuildResolver` → `MechanicalEffectsRegistry` → `TeamCombatEvaluator` → `TeamStatTargetEngine` → `JointArtifactOptimizer` → `ObjectiveEvaluator` → `TeamResinRoiAdvisor` → `ExplainableRecommendations`) with stage-level invalidation, M9 `RecommendationReliability` integration, and async Web Worker execution (`solver-worker.ts` + `solver-dispatcher.ts` via dynamic `await import(...)`) isolated behind M11 lazy chunks so initial `/` landing (`<= 860 KB / 220 KB gz`) and static worker transitive (`<= 480 KB / 105 KB gz`) bundle budgets stay green.

**Tech Stack:** TypeScript 5.7 (strict), React 19, Tailwind CSS v4, Vite 6.2, Vitest 5.1, Playwright 1.65 + `@axe-core/playwright`, Web Workers (`solver-worker.ts`), optional offline `genshin-db` (`devDependency`) for stat-curve verification.

**Spec:** User M13 Milestone Charter (`M13.0–M13.11`), [M13.0 Readiness Audit](../../reports/m13-readiness-report.md), [ADR-010](../../decisions/0010-team-aware-artifact-optimizer-scope.md), [ROADMAP.md](../../ROADMAP.md), [ADR-009](../../decisions/0004-m9-data-trust-and-recommendation-reliability.md), [ADR-011](../../decisions/0011-m11-performance-architecture-and-ssot-projections.md).

---

## Global Constraints

- Active / latest game version baseline is **`7.2`** (`CURRENT_GAME_VERSION` in `src/data/game-version.ts`); defaulting to `5.x` or earlier is strictly prohibited.
- Default optimization objective is **Balanced** (`0.55D + 0.25R + 0.15B + 0.05A` calibrated over normalized feasible scores and gated by hard feasibility checks for energy, rotation, core mechanics, and data confidence); energy shortfalls cannot be masked by raw damage scores.
- Never fabricate missing numerical mechanics, infer exact values from descriptive prose alone, silently omit major mechanics, or mark approximations/unverified mechanics as `'reliable'` / `isActionable: true` (must flow through `evaluateEngineBoundaryReliability` in `src/services/engine-reliability.ts` → `src/services/recommendation-reliability.ts`).
- Never optimize four characters independently and call the result team-aware; never assign the same physical artifact instance (`instanceId`) to multiple teammates simultaneously.
- Preserve M10 safety: advisory by default, zero automatic `raw_artifacts` / `roster_profiles` mutations without explicit user review + confirmation + `createSafetySnapshot`/`rollbackToBackup`; Web Worker 15s timeout (or bounded search budget), 10s recoverable cooldown, `AbortSignal`, `inputVersion` stale rejection, and bounded main-thread fallback.
- Preserve M11 bundle & performance gates (`scripts/check-bundle-size.mjs`): Default `/` Landing Graph `<= 860 KB raw / <= 220 KB gz` (currently `832.09 KB`), Worker Transitive Graph `<= 480 KB raw / <= 105 KB gz` (currently `452.22 KB`), `solver-dispatcher-*.js <= 20 KB raw`, zero `genshin-characters` / `genshin-weapons` / `character-constellation-summaries` in landing or worker transitive graphs; `TBT <= 200ms`, `INP <= 200ms`, `CLS <= 0.10`.
- Preserve M5/M7 non-regression: existing `analyzeArtifactBuild`, `generateBestTeams`, `solveAbyssDualTeams`, `autoDraftTheaterSchedule`, `evaluateComprehensivePullROI`, and `21`–`27` E2E journeys stay green.
- Validation targets: deterministic core damage within `0.5%` of verified references, supported full rotations within `2%` of verified deterministic references, exact deterministic energy agreement on supported cases, zero buffs applied outside valid windows, deterministic search repeatability.

## Review Focus

1. **Missing Artifact Instance IDs in GOOD JSON & Mixed `setKey` Formats:** Standard GOOD imports omit `id` and mix PascalCase keys (`EmblemOfSeveredFate`) with display names. *Pinned by Task 13.2.2 tests (`assignDeterministicArtifactId` & normalized `setKey` indexing) and Task 13.6.3 exclusivity tests.*
2. **Sub-Lv.90 Character/Weapon Scaling, Ambiguous Ascension & Weapon Dual-Storage:** `characters.ts` and `weapons.ts` store Lv.90 stats only, while `OwnedCharacterProfile` may omit `ascension`/`talents` and store weapons in both `profile.weapon` and `OwnedWeapon.location`. *Pinned by Task 13.2.1 (`resolveCharacterStatsAtLevel`) and Task 13.2.3 precedence/fallback tests.*
3. **Balanced Mode Energy Gate Integrity:** A high-crit build with 110% ER on an 80-cost burst carry must never outrank a burst-ready 200%+ ER build in `Balanced` mode, whereas `Max Damage` surfaces it with explicit ER deficit warnings. *Pinned by Task 13.7.1 tests.*
4. **Buff Window & Snapshot Misattribution:** Snapshotted off-field bursts (`Xiangling Q`) lock buffs active at cast time, while dynamic abilities (`Furina E`) drop expired buffs (`10s VV shred`). *Pinned by Task 13.3.2 & Task 13.4.3 tests.*
5. **Unverified / Unsupported v7.2 Kit & M9 Policy Compliance:** Unmapped v7.2 kits/weapons/reactions or Enka-synced profiles without artifacts/talents must surface explicit `unsupportedMechanics`, `Approximation`/`Unsupported` confidence, and M9 `status: 'qualified'` + `isActionable: false` without breaking M9's 36-dataset policy checks. *Pinned by Task 13.3.2, Task 13.4.4, and Task 13.6.3 tests.*
6. **Large Inventory (1,500–3,000 Artifacts) Async Worker, Cooperative `CANCEL` & Budget Isolation:** Static worker imports would breach the `480 KB` worker cap (`452.22 KB` baseline) and block `CANCEL`. *Pinned by Task 13.6.3 async worker + `check:budget` tests, Task 13.9.2 UI cache/hook tests, and Task 13.10.2 benchmarks + Journey 28.*

---

## File Structure

### New Modules (Engine, Data, Services, UI)
- `src/types/team-optimizer.ts` — M13 domain contracts: `TeamBuildSnapshot`, `ResolvedCharacterBuild`, `IndexedArtifactPiece`, `MechanicalEffect`, `EffectProvenance`, `CombatScenarioConfig`, `TeamCombatEvaluation`, `StatTargetProfile`, `OptimizationObjective`, `JointOptimizationResult`, `TeamResinRoiReport`, `StageCacheKeys`.
- `src/data/stat-curves.ts` — Verified Lv.1–90 character & weapon level/ascension multiplier tables (`1★–5★`), checked offline against `genshin-db`.
- `src/data/mechanical-effects.ts` — Core structured `MechanicalEffect[]` registry (resonances, priority character passives/constellations, priority weapons R1–R5, and conditional 37 combat artifact set rules) + explicit `MECHANICAL_COVERAGE_MATRIX`. Chunked separately (`m13-mechanical-effects`) in `vite.config.ts`.
- `src/data/combat-formulas.ts` — Canonical Genshin damage, DEF, enemy RES (`calculateEffectiveResMultiplier`), transformative/amplifying/quicken reaction multipliers, and level-multiplier tables.
- `src/data/talent-action-map.ts` — Structured mapping from `(characterId, rotationAction)` → `talent-scaling` parameter keys, hit counts, scaling stat, attack tag, element, ICD/reaction eligibility, and snapshot flag (calls lazy `getTalentScaling`, never statically imports `talent-scaling/data/*.json`).
- `src/engines/artifact-inventory.ts` — Deterministic artifact `instanceId` assignment (`art_${fnv1a}_${occurrence}`), normalized `setKey` indexing, and piece validation.
- `src/engines/character-build-resolver.ts` — M13.2 resolver: base + ascension + weapon + 5-slot artifacts + static 2pc stats + deterministic weapon precedence & missing-data qualification.
- `src/engines/mechanical-effects-resolver.ts` — M13.3 resolver: conditional activation, recipient filtering, stacking/refresh rules, and unsupported mechanic tracking.
- `src/engines/team-energy-evaluator.ts` — M13.4 particle-flow ER engine: same/off/clear particle math, on-field vs off-field catch ratios, Favonius/Sacrificial procs, flat energy refunds, and required vs equipped ER%.
- `src/engines/team-combat-evaluator.ts` — M13.4 evaluator: compiled rotation timeline, buff/debuff windows, snapshot vs dynamic stats, reaction ownership, and per-character/ability DPS breakdown.
- `src/engines/team-stat-targets.ts` — M13.5 engine: dynamic `minimumRequirement`, `optimalTarget`, and `diminishingReturnPoint` per teammate via team-combat marginal sensitivity & rotation ER math.
- `src/engines/artifact-candidate-generator.ts` — M13.6 Pareto-pruned per-character candidate generator (`4pc`, `2pc+2pc`, `Rainbow`, equipped/locked filters).
- `src/engines/optimization-objectives.ts` — M13.7 objective evaluators (`balanced` default $S_B$ with hard feasibility gates, `max_damage`, `comfortable`, `resin_efficiency`).
- `src/engines/joint-artifact-optimizer.ts` — M13.6 + M13.7 async-yielding joint 4-character search (`exhaustive` for small spaces, deterministic `beam_coordinate` for large inventories, strict `Set<instanceId>` exclusivity, `AbortSignal` + `onProgress`).
- `src/engines/artifact-drop-math.ts` — Pure PMF/Strongbox/Elixir/Dust probability primitives extracted from `artifact-probability.ts` so M7 and M13.8 share exact math without adding ESLint noise or circular deps.
- `src/engines/team-resin-roi.ts` — M13.8 engine: team-wide marginal team-DPS per 1,000 Resin, shared domain synergies, Strongbox/Elixir/Dust EV, guaranteed upgrades, and stop-farming decisions.
- `src/services/gcsim-adapter.ts` — GCSim config exporter, support checker (`unmappableCharacters`/`Weapons`/`Sets`), and validation adapter.
- `src/services/team-optimizer-client.ts` — Stage-level session cache (`StageCacheKeys`) + `EVALUATE_TEAM_BUILD` / `OPTIMIZE_TEAM_ARTIFACTS` orchestration + atomic `applyOptimizedArtifactLoadoutsTransaction`.
- `src/components/TeamOptimizerView.tsx` + `src/components/optimizer/TeamOptimizerSetupPanel.tsx`, `TeamOptimizerResultsPanel.tsx`, `TeamOptimizerApplyModal.tsx` — Lazy-loaded UI mounted inside `ArtifactStopView.tsx`.

### Modified Existing Files (Surgical, Budget-Safe)
- `src/types/genshin.ts` — Add `SavedTeamPreset` interface.
- `src/engines/artifact-probability.ts` — Delegate PMF/Elixir/Dust helpers to `artifact-drop-math.ts` cleanly (zero behavior change, zero new warnings).
- `src/services/storage-schemas.ts`, `src/services/storage.ts`, `src/services/storage-migration.ts`, `src/services/backup.ts` — Add `celestia_v2_saved_teams`, `celestia_v2_demo_teams`, `celestia_backup_pre_optimizer_apply` across `KNOWN_STORAGE_KEYS`, `STORAGE_SCHEMA_CATALOG`, `resetAccountData()`, and optional `CelestiaBackupData.savedTeams`.
- `src/workers/solver-worker.ts` & `src/services/solver-dispatcher.ts` — Upgrade `handleSolverWorkerMessage` to async/await with `Map<number, AbortController>` for `CANCEL`, `PROGRESS` message streaming, dynamic `await import(...)` for `EVALUATE_TEAM_BUILD` and `OPTIMIZE_TEAM_ARTIFACTS` (leaving static worker transitive graph untouched!), and dynamic main-thread fallbacks.
- `src/components/ArtifactStopView.tsx` — Add 3rd lazy sub-tab `"Team Artifact Optimizer"` (`createRetryableLazy` + `FeatureErrorBoundary`), preserve hook ordering before line 300, widen tablist to `max-w-4xl flex-wrap`, and wire `onArtifactsApplied` revision bump + `clearArtifactAnalysisCache()`.
- `vite.config.ts` & `scripts/check-bundle-size.mjs` — Isolate M13 chunks in both `build` and `worker` Rollup configs and register M13 chunk categories in `categorizeChunk()`.
- `src/services/recommendation-reliability.ts`, `src/services/recommendation-reliability.test.ts`, `src/data/provenance-registry.ts`, `scripts/audit-game-data.mjs` — **Only** if new attested M13 dataset IDs are added to `provenance-registry.ts` (until attested, M13 engines pass `unattestedLocalDependencies` per call to `evaluateEngineBoundaryReliability` in `src/services/engine-reliability.ts`).

---

## Phase M13.1 — Optimization Requirements and Domain Model

> **Mandatory Gate:** Deliverables of `M13.1` (`src/types/team-optimizer.ts` + `docs/decisions/0012-m13-team-optimizer-architecture.md`) MUST be reviewed and approved before `M13.2` implementation starts.

### Task 13.1.1: Domain Model, I/O Contracts, Constraints & Provenance Types

**Files:**
- Create: `src/types/team-optimizer.ts`
- Modify: `src/types/genshin.ts` (`SavedTeamPreset`)
- Test: `src/types/team-optimizer.test.ts`

**Interfaces:**
- Produces: `TeamOptimizationRequest`, `TeamOptimizationResponse`, `ResolvedCharacterBuild`, `TeamBuildSnapshot`, `IndexedArtifactPiece`, `MechanicalEffect`, `EffectProvenance`, `CombatScenarioConfig`, `TeamCombatEvaluation`, `StatTargetProfile`, `OptimizationObjective`, `JointOptimizationResult`, `TeamResinRoiReport`, `StageCacheKeys`, `SavedTeamPreset`.

- [ ] **Step 1: Write failing contract & schema tests in `src/types/team-optimizer.test.ts`**

Assert exact unions for `OptimizationObjective` (`'balanced' | 'max_damage' | 'comfortable' | 'resin_efficiency'`), `EffectConfidence` (`'verified_data' | 'verified_formula' | 'simulation_backed' | 'community_reference' | 'derived' | 'approximation' | 'unsupported'`), `HardConstraintViolation`, `DataCompletenessReport`, and `SavedTeamPreset`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/types/team-optimizer.test.ts`
Expected: FAIL (`Cannot find module './team-optimizer'`)

- [ ] **Step 3: Author `src/types/team-optimizer.ts` and `SavedTeamPreset` in `src/types/genshin.ts`**

Define all input/output contracts cleanly, including:
- `ResolvedCharacterBuild`: separates `baseStats`, `flatAdditions`, `percentBonuses`, `staticCombatStats`, `dataCompleteness` (`missingWeapon`, `missingArtifacts`, `ascensionInferred`, `talentsInferred`, `weaponOrigin`), and `unresolvedMechanics`.
- `MechanicalEffect`: exact 15 fields (`id`, `source`, `effectType`, `value`, `recipient`, `condition`, `durationSeconds`, `cooldownSeconds`, `stacking`, `snapshotBehavior`, `refinementValues`, `constellationRequired`, `provenance`, `confidence`, `version`).
- `OptimizationConfig`: `objective` (`'balanced'` default), `targetDurationSeconds`, `erSafetyMarginPct`, `allowStealingEquipped`, `lockEquippedCharacters`, `includeInventoryOnly`, `maxCandidatesPerSlot`, `timeBudgetMs`.
- `StageCacheKeys`: `buildKey`, `effectsKey`, `combatKey`, `targetsKey`, `searchKey`, `roiKey`.

- [ ] **Step 4: Run test and typecheck**

Run: `pnpm vitest run src/types/team-optimizer.test.ts; pnpm run typecheck`
Expected: PASS (0 errors)

- [ ] **Step 5: Commit**

```bash
git add src/types/team-optimizer.ts src/types/team-optimizer.test.ts src/types/genshin.ts
git commit -m "feat(m13.1): define team-aware artifact optimizer domain model and contracts"
```

### Task 13.1.2: Architecture Decision Record (`ADR-012`) & Approval Gate

**Files:**
- Create: `docs/decisions/0012-m13-team-optimizer-architecture.md`

- [ ] **Step 1: Author `ADR-012` locking down:**
  1. Pipeline dependency diagram and stage invalidation rules (`StageCacheKeys`).
  2. Balanced objective formula ($S_B = 0.55D + 0.25R + 0.15B + 0.05A$) + hard ER/rotation feasibility gates.
  3. **Enka Showcase Policy:** `src/services/enka.ts` remains roster-ID-only in M13 (preserving M10/M12 `E2E-04`/`E2E-09` behavior); characters missing GOOD artifacts/talents/weapons are flagged via `DataCompletenessReport` and downgraded to `Approximation` / `qualified`.
  4. **Weapon Precedence & Ascension/Talent Fallbacks:** Precedence order `requestOverride > OwnedWeapon(location === charId) > OwnedCharacterProfile.weapon > missingWeapon`; deterministic boundary ascension inference (`ascensionInferred: true`) and fallback talents (`talentsInferred: true`).
  5. **M9 Reliability Policy:** Initially reuse `characters_v7_2_batch7`, `weapons_v7_2_signatures`, `talent_scaling_v7_2_curves`, `artifact_weights_v7_2`, `rotations_v7_2_catalog` plus caller-supplied `unattestedLocalDependencies` (`stat-curves.ts`, `mechanical-effects.ts`, `combat-formulas.ts`, `team-energy-evaluator.ts`) in `evaluateEngineBoundaryReliability`; any future attestation of new M13 dataset IDs in `provenance-registry.ts` must update `recommendation-reliability.ts`, `recommendation-reliability.test.ts`, and `audit-game-data.mjs` together.
  6. **M11 Worker/Bundle Isolation:** Dynamic `await import(...)` in `solver-worker.ts` + isolated `vite.config.ts` manual chunks.
- [ ] **Step 2: Stop for Independent & Human Review Gate**

Present `M13.0` + `M13.1` (`src/types/team-optimizer.ts`, `ADR-012`) for independent review and user approval before writing `M13.2`–`M13.11` code.

---

## Phase M13.2 — Character Build Resolver

### Task 13.2.1: Lv.1–90 Character & Weapon Stat Progression Curves

**Files:**
- Create: `src/data/stat-curves.ts`
- Test: `src/data/stat-curves.test.ts`

**Interfaces:**
- Consumes: `Character`, `CoreCharacter`, `CoreWeaponData`
- Produces: `resolveCharacterStatsAtLevel(base90Stats, rarity, level, ascension, specializedStat, specializedValue)`, `resolveWeaponStatsAtLevel(weapon, level, ascension)`, `parseWeaponSubstat(subStatType, subStatValue)`

- [ ] **Step 1: Write failing tests in `src/data/stat-curves.test.ts`**

Assert exact Lv.90/A6 identity (`characters.ts` / `weapons.ts`), Lv.80/A6, Lv.80/A5, Lv.70/A4 scaling for representative 4★/5★ characters and weapons (`Bennett`, `HuTao`, `FavoniusSword`, `AquilaFavonia`), boundary `ascensionInferred: true`, and cross-check sample values against `genshin-db` (devDependency in tests only).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/data/stat-curves.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/data/stat-curves.ts`**
- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/data/stat-curves.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/data/stat-curves.ts src/data/stat-curves.test.ts
git commit -m "feat(m13.2): add Lv.1-90 character and weapon stat progression curves"
```

### Task 13.2.2: Artifact Inventory Indexing & Deterministic Instance IDs

**Files:**
- Create: `src/engines/artifact-inventory.ts`
- Test: `src/engines/artifact-inventory.test.ts`

**Interfaces:**
- Consumes: `ArtifactPiece`, `validateArtifactPiece` (`src/engines/artifact-validator.ts`), canonical set lookup (`src/data/artifact-set-effects.ts`)
- Produces: `indexArtifactInventory(rawArtifacts: readonly unknown[]) -> IndexedArtifactInventory`, `assignDeterministicArtifactId(piece, occurrence)`

- [ ] **Step 1: Write failing tests in `src/engines/artifact-inventory.test.ts`**

Test: (1) identical GOOD pieces lacking `id` receive distinct, repeatable `instanceId`s; (2) invalid slot/mainStat pieces are quarantined with issues; (3) `equippedByCharacter` normalizes character keys (`Hu Tao` / `HuTao`, `Kazuha` / `KaedeharaKazuha`); (4) `setKey` normalizes both PascalCase GOOD keys (`EmblemOfSeveredFate`) and display names (`"Emblem of Severed Fate"`, `"Silken Moon's Serenade"`) in $O(1)$ once at index time.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/engines/artifact-inventory.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/engines/artifact-inventory.ts`**
- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/engines/artifact-inventory.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engines/artifact-inventory.ts src/engines/artifact-inventory.test.ts
git commit -m "feat(m13.2): add deterministic artifact inventory indexing and setKey normalization"
```

### Task 13.2.3: Character & Team Build Resolver

**Files:**
- Create: `src/engines/character-build-resolver.ts`
- Test: `src/engines/character-build-resolver.test.ts`

**Interfaces:**
- Consumes: `CHARACTER_CORE_BY_ID`, `getWeaponCoreByKey`, `resolveCharacterStatsAtLevel`, `resolveWeaponStatsAtLevel`, `indexArtifactInventory`, `parseActiveSetBonuses`
- Produces: `resolveCharacterBuild(input: CharacterBuildInput) -> ResolvedCharacterBuild`, `resolveTeamBuilds(teamInputs, inventory) -> TeamBuildSnapshot`

- [ ] **Step 1: Write failing tests in `src/engines/character-build-resolver.test.ts`**

Assert:
- Static stat sheet separates `baseHp/baseAtk/baseDef`, `flatAdditions`, `percentBonuses`, and `totalStaticStats` (`TotalATK = (CharBaseATK + WeaponBaseATK) * (1 + ATK%/100) + FlatATK`) with zero double-counting.
- Enforces weapon resolution precedence (`override > OwnedWeapon(location === id) > profile.weapon > missingWeapon`), inferred ascension/talent flagging (`DataCompletenessReport`), weapon-type mismatch rejection, duplicate artifact `instanceId` across two teammates, duplicate slot within one character, and A1/A4 passive gating (`ascension < 1` or `< 4`).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/engines/character-build-resolver.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/engines/character-build-resolver.ts`**
- [ ] **Step 4: Run tests to verify pass**

Run: `pnpm vitest run src/engines/character-build-resolver.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engines/character-build-resolver.ts src/engines/character-build-resolver.test.ts
git commit -m "feat(m13.2): implement character and four-character team build resolver"
```

---

## Phase M13.3 — Mechanical Effects Registry

### Task 13.3.1: Structured Mechanical Effects Schema & Core Registry Data

**Files:**
- Create: `src/data/mechanical-effects.ts`
- Test: `src/data/mechanical-effects.test.ts`

**Interfaces:**
- Consumes: `MechanicalEffect` (`src/types/team-optimizer.ts`)
- Produces: `MECHANICAL_EFFECTS_REGISTRY: readonly MechanicalEffect[]`, `MECHANICAL_COVERAGE_MATRIX`, `getEffectsBySource(sourceKind, sourceId)`, `getMechanicalCoverageSummary()`

- [ ] **Step 1: Write failing tests in `src/data/mechanical-effects.test.ts`**

Assert unique `id`, valid `provenance`, explicit `confidence`, non-empty `condition`, `stacking` rule, `snapshotBehavior`, elemental resonances, 37 combat artifact sets' 2pc + priority conditional 4pc rules, priority weapons (R1–R5), and core character passives/constellations. Verify unmapped mechanics are explicitly omitted or marked `'unsupported'`/`'approximation'` (never fabricated from prose).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/data/mechanical-effects.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/data/mechanical-effects.ts`**

Keep chunk size compact (`<= 120 KB raw`) and isolate in `m13-mechanical-effects` manual chunk.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/data/mechanical-effects.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/data/mechanical-effects.ts src/data/mechanical-effects.test.ts
git commit -m "feat(m13.3): create structured mechanical effects registry and coverage matrix"
```

### Task 13.3.2: Conditional Effect Resolution & Stacking Engine

**Files:**
- Create: `src/engines/mechanical-effects-resolver.ts`
- Test: `src/engines/mechanical-effects-resolver.test.ts`

**Interfaces:**
- Consumes: `TeamBuildSnapshot`, `CombatScenarioConfig`, `MECHANICAL_EFFECTS_REGISTRY`
- Produces: `resolveTeamMechanicalEffects(team: TeamBuildSnapshot, scenario: CombatScenarioConfig) -> ResolvedTeamEffects`

- [ ] **Step 1: Write failing tests in `src/engines/mechanical-effects-resolver.test.ts`**

Test non-stacking same-source buffs (`2x 4pc Noblesse` -> `+20%` once), additive vs multiplicative stacking (`TTDS + Noblesse` = `+68% ATK%`; `VV + Zhongli` = `-60% RES`), constellation gates (`Furina C1/C2`, `Nahida C2`, `Raiden C2`, `Bennett C6`), character/weapon exclusivity (`Chevreuse` pure Pyro/Electro, `Obsidian Codex` Nightsoul), and explicit `unsupportedMechanics` collection.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/engines/mechanical-effects-resolver.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/engines/mechanical-effects-resolver.ts`**
- [ ] **Step 4: Run tests to verify pass**

Run: `pnpm vitest run src/engines/mechanical-effects-resolver.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engines/mechanical-effects-resolver.ts src/engines/mechanical-effects-resolver.test.ts
git commit -m "feat(m13.3): implement conditional effect resolution and stacking engine"
```

### Task 13.3.3: Talent Action Mapping & Lazy Talent Loader Bridge

**Files:**
- Create: `src/data/talent-action-map.ts`
- Test: `src/data/talent-action-map.test.ts`

**Interfaces:**
- Consumes: `getTalentScaling` (`src/data/talent-scaling/index.ts`), `SynthesizedTeamRotation`
- Produces: `resolveCharacterActionScalings(characterId, talents, rotationStep) -> Promise<ActionHitSpec[]>`

- [ ] **Step 1: Write failing tests in `src/data/talent-action-map.test.ts`**

Verify exact Lv.9/Lv.10 multiplier extraction from `talent-scaling/data/*.json` for core characters (`Xiangling`, `Bennett`, `HuTao`, `Neuvillette`, `Furina`, `Nahida`, `Nefer`, `Mavuika`) and explicit `Approximation`/`Unsupported` fallback for unmapped characters.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/data/talent-action-map.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/data/talent-action-map.ts`** (using dynamic `getTalentScaling()` only; never statically importing `talent-scaling/data/*.json`).
- [ ] **Step 4: Verify tests pass**

Run: `pnpm vitest run src/data/talent-action-map.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/data/talent-action-map.ts src/data/talent-action-map.test.ts
git commit -m "feat(m13.3): add lazy talent-scaling action hit mapper"
```

---

## Phase M13.4 — Team Combat Evaluator

### Task 13.4.1: Verified Genshin Damage, DEF & Reaction Formulas

**Files:**
- Create: `src/data/combat-formulas.ts`
- Test: `src/data/combat-formulas.test.ts`

**Interfaces:**
- Consumes: `calculateEffectiveResMultiplier` (`src/engines/combat-mechanics.ts`)
- Produces: `calculateDefMultiplier(charLevel, enemyLevel, defReductionPct, defIgnorePct)`, `calculateReactionEmBonus(em, reactionCategory)`, `calculateHitDamage(params)`, `calculateTransformativeDamage(level, em, reactionType, reactionBonusPct, resMult)`

- [ ] **Step 1: Write failing golden formula tests in `src/data/combat-formulas.test.ts`** (DEF mult `0.487179` / Raiden C2 `0.703703`, Vape/Melt EM curve, Quicken flat bonus, Lv.90 transformative base multipliers, CRIT clamp `[0, 1]`, `<= 0.1%` tolerance).
- [ ] **Step 2: Run test to verify it fails** (`pnpm vitest run src/data/combat-formulas.test.ts`).
- [ ] **Step 3: Implement `src/data/combat-formulas.ts`**.
- [ ] **Step 4: Run test to verify it passes** (`pnpm vitest run src/data/combat-formulas.test.ts`).
- [ ] **Step 5: Commit** (`feat(m13.4): implement verified Genshin damage, DEF, and reaction formulas`).

### Task 13.4.2: Particle-Flow Energy & ER Evaluator

**Files:**
- Create: `src/engines/team-energy-evaluator.ts`
- Test: `src/engines/team-energy-evaluator.test.ts`

**Interfaces:**
- Consumes: `TeamBuildSnapshot`, `ResolvedTeamEffects`, `SynthesizedTeamRotation`
- Produces: `evaluateTeamEnergy(team, effects, rotation, enemyParticlesPerSec) -> TeamEnergyEvaluation`

- [ ] **Step 1: Write failing deterministic energy tests** (same-element `3.0`/`1.8`, clear `2.0`/`1.2`, off-element `1.0`/`0.6`, Bennett→Xiangling funneling, Favonius procs, Shimenawa `-15` drain, Raiden flat energy refund).
- [ ] **Step 2: Run test to verify it fails** (`pnpm vitest run src/engines/team-energy-evaluator.test.ts`).
- [ ] **Step 3: Implement `src/engines/team-energy-evaluator.ts`**.
- [ ] **Step 4: Run tests to verify pass**.
- [ ] **Step 5: Commit** (`feat(m13.4): implement deterministic particle-flow team energy evaluator`).

### Task 13.4.3: Action-Timeline Team Combat Evaluator

**Files:**
- Create: `src/engines/team-combat-evaluator.ts`
- Test: `src/engines/team-combat-evaluator.test.ts`

**Interfaces:**
- Consumes: `TeamBuildSnapshot`, `ResolvedTeamEffects`, `ActionHitSpec[]`, `TeamEnergyEvaluation`, `combat-formulas.ts`
- Produces: `compileTeamCombatModel(team, effects, rotation, scenario) -> Promise<CompiledTeamCombatModel>`, `evaluateCompiledTeamWithArtifacts(compiled, artifactSlotsByChar) -> TeamCombatEvaluation`, `evaluateTeamCombat(input) -> Promise<TeamCombatEvaluation>`

- [ ] **Step 1: Write failing tests** (Xiangling snapshot on Bennett Q, Furina dynamic stats losing expired 12s Noblesse / 10s VV shred, Hyperbloom EM ownership on Kuki Shinobu, Nahida A1 dynamic EM share propagation, theoretical vs practical DPS separation on ER deficit).
- [ ] **Step 2: Run test to verify it fails** (`pnpm vitest run src/engines/team-combat-evaluator.test.ts`).
- [ ] **Step 3: Implement `src/engines/team-combat-evaluator.ts`** with precompiled timeline events so candidate searches evaluate artifact swaps synchronously without re-awaiting JSON talent files.
- [ ] **Step 4: Run tests to verify pass**.
- [ ] **Step 5: Commit** (`feat(m13.4): implement timeline-based team combat evaluator`).

### Task 13.4.4: GCSim Config Exporter & Validation Adapter

**Files:**
- Create: `src/services/gcsim-adapter.ts`
- Test: `src/services/gcsim-adapter.test.ts`

**Interfaces:**
- Consumes: `TeamBuildSnapshot`, `SynthesizedTeamRotation`, `CombatScenarioConfig`
- Produces: `exportTeamToGCSimConfig(team, rotation, scenario) -> GCSimExportResult` (`configText`, `supported`, `unmappableEntities`, `warnings`, `assumedMappingNotes`)

- [ ] **Step 1: Write failing tests** (valid GCSim config for National team; explicit `supported: false` + `unmappableEntities` for v7.2 custom kits).
- [ ] **Step 2: Run test to verify it fails** (`pnpm vitest run src/services/gcsim-adapter.test.ts`).
- [ ] **Step 3: Implement `src/services/gcsim-adapter.ts`**.
- [ ] **Step 4: Run tests to verify pass**.
- [ ] **Step 5: Commit** (`feat(m13.4): add GCSim config exporter and compatibility adapter`).

---

## Phase M13.5 — Team-Optimized Stat Targets

### Task 13.5.1: Dynamic Team-Dependent Stat Target Engine

**Files:**
- Create: `src/engines/team-stat-targets.ts`
- Test: `src/engines/team-stat-targets.test.ts`

**Interfaces:**
- Consumes: `TeamBuildSnapshot`, `CompiledTeamCombatModel`, `TeamCombatEvaluation`, `OptimizationObjective`
- Produces: `computeTeamStatTargets(compiled, evaluation, objective) -> Record<characterId, CharacterStatTargetReport>`

- [ ] **Step 1: Write failing tests** (Xiangling ER min drops with Bennett+Favonius; Carry ATK% DR lowers under Bennett+TTDS; EM target rises in Vape/Melt unless Nahida/Sucrose supply EM; Chevreuse 40k HP cap / Nahida 1000 EM cap; Kokomi 0 CRIT target; separates `unbuffedValue` vs `combatBuffedValue`).
- [ ] **Step 2: Run test to verify it fails** (`pnpm vitest run src/engines/team-stat-targets.test.ts`).
- [ ] **Step 3: Implement `src/engines/team-stat-targets.ts`**.
- [ ] **Step 4: Run tests to verify pass**.
- [ ] **Step 5: Commit** (`feat(m13.5): implement team-optimized dynamic stat target engine`).

---

## Phase M13.6 & M13.7 — Joint Artifact Candidate Optimizer & Objective Modes

### Task 13.6.1: Candidate Generation, Pareto Pruning & Ownership Constraints

**Files:**
- Create: `src/engines/artifact-candidate-generator.ts`
- Test: `src/engines/artifact-candidate-generator.test.ts`

**Interfaces:**
- Consumes: `IndexedArtifactInventory`, `TeamBuildSnapshot`, `CharacterStatTargetReport`, `OptimizationConfig`
- Produces: `generateCharacterBuildCandidates(charBuild, inventory, targets, options) -> CharacterArtifactCandidates`

- [ ] **Step 1: Write failing tests** (slot validity, locked/external equipment filters, ER-preserving Pareto pruning per `(slotKey, setKey, mainStatKey)`, `4pc`/`2pc+2pc`/`Rainbow` generation, deterministic tie ordering).
- [ ] **Step 2: Run test to verify it fails** (`pnpm vitest run src/engines/artifact-candidate-generator.test.ts`).
- [ ] **Step 3: Implement `src/engines/artifact-candidate-generator.ts`**.
- [ ] **Step 4: Run tests to verify pass**.
- [ ] **Step 5: Commit** (`feat(m13.6): implement Pareto-pruned artifact candidate generator`).

### Task 13.7.1: Four Objective Functions (`Balanced` Default, `Max Damage`, `Comfortable`, `Resin Efficiency`)

**Files:**
- Create: `src/engines/optimization-objectives.ts`
- Test: `src/engines/optimization-objectives.test.ts`

**Interfaces:**
- Consumes: `TeamCombatEvaluation`, `TeamBuildSnapshot`, `OptimizationObjective`
- Produces: `scoreTeamConfiguration(evaluation, baseline, allocations, objective, options) -> ObjectiveScoreResult`

- [ ] **Step 1: Write failing tests** (`Balanced` $S_B = 0.55D + 0.25R + 0.15B + 0.05A$ with hard ER gate prevents 110% ER build beating 200% ER build; `Max Damage` surfaces ER deficit without hiding it; `Comfortable` rewards ER margin + sustain stats; `Resin Efficiency` rewards minimal swap cost & upgrade efficiency).
- [ ] **Step 2: Run test to verify it fails** (`pnpm vitest run src/engines/optimization-objectives.test.ts`).
- [ ] **Step 3: Implement `src/engines/optimization-objectives.ts`**.
- [ ] **Step 4: Run tests to verify pass**.
- [ ] **Step 5: Commit** (`feat(m13.7): implement Balanced, Max Damage, Comfortable, and Resin Efficiency objectives`).

### Task 13.6.2: Joint Four-Character Optimizer, Async Worker Dispatch & M11 Budget Isolation

**Files:**
- Create: `src/engines/joint-artifact-optimizer.ts`
- Modify: `src/workers/solver-worker.ts`, `src/services/solver-dispatcher.ts`, `vite.config.ts`, `scripts/check-bundle-size.mjs`
- Test: `src/engines/joint-artifact-optimizer.test.ts`, `src/services/solver-dispatcher.test.ts`

**Interfaces:**
- Consumes: `generateCharacterBuildCandidates`, `compileTeamCombatModel`, `evaluateCompiledTeamWithArtifacts`, `scoreTeamConfiguration`, `evaluateEngineBoundaryReliability` (`src/services/engine-reliability.ts`)
- Produces:
  - `evaluateTeamBuild(request, options?) -> Promise<TeamBuildEvaluationResponse>`
  - `optimizeTeamArtifacts(request, options?: { signal?: AbortSignal; onProgress?: (pct: number) => void }) -> Promise<TeamOptimizationResponse>`
  - Worker messages: `EVALUATE_TEAM_BUILD`, `OPTIMIZE_TEAM_ARTIFACTS`, `PROGRESS`, `CANCEL`
  - Dispatcher API: `dispatchEvaluateTeamBuild(request, opts)`, `dispatchOptimizeTeamArtifacts(request, opts)`

- [ ] **Step 1: Write failing tests in `src/engines/joint-artifact-optimizer.test.ts` & `src/services/solver-dispatcher.test.ts`**

Test:
- Zero artifact duplication across all 4 characters (`new Set(allInstanceIds).size === count`).
- Conflicting ownership resolution (assigns shared piece to teammate maximizing team objective).
- Deterministic repeatability on identical inputs; `'exhaustive'` vs `'beam_coordinate'` + `truncated` reporting.
- Cooperative async macrotask yielding + `AbortSignal` cancellation inside `solver-worker.ts` (`CANCEL` aborts mid-search without waiting for completion).
- `PROGRESS` message streaming in `solver-dispatcher.ts` without prematurely resolving `pendingCallbacks`.
- M9 `RecommendationReliability` via `evaluateEngineBoundaryReliability` with caller-supplied `unattestedLocalDependencies`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/engines/joint-artifact-optimizer.test.ts src/services/solver-dispatcher.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/engines/joint-artifact-optimizer.ts` and upgrade `solver-worker.ts`, `solver-dispatcher.ts`, `vite.config.ts`, `scripts/check-bundle-size.mjs`**

Key architecture rules:
- `solver-worker.ts` MUST load M13 engines exclusively via dynamic `await import('../engines/joint-artifact-optimizer')` inside `executeSolverWorkerTask` so the static `Worker Transitive Graph` stays `<= 480 KB raw / <= 105 KB gz`.
- `handleSolverWorkerMessage` awaits async results, tracks `Map<number, AbortController>` for `CANCEL`, streams `{ id, type: 'PROGRESS', inputVersion, progressPct }`, and cleans up in `finally`.
- `joint-artifact-optimizer.ts` yields every 64 evaluations (`await new Promise((r) => setTimeout(r, 0))`) so worker `CANCEL` messages execute immediately.
- `vite.config.ts` (`build` + `worker` `manualChunks`) splits `m13-mechanical-effects`, `m13-stat-curves`, and `m13-optimizer`; `scripts/check-bundle-size.mjs` categorizes M13 chunks cleanly and keeps `solver-dispatcher-*.js <= 20 KB raw`.

- [ ] **Step 4: Run tests + build + M11 bundle budget gate**

Run: `pnpm vitest run src/engines/joint-artifact-optimizer.test.ts src/services/solver-dispatcher.test.ts src/services/solver-dispatcher-resilience.test.ts; pnpm run build; pnpm run check:budget`
Expected: PASS; `Worker Transitive Graph <= 480 KB raw / <= 105 KB gz`; `solver-dispatcher <= 20 KB raw`.

- [ ] **Step 5: Commit**

```bash
git add src/engines/joint-artifact-optimizer.ts src/engines/joint-artifact-optimizer.test.ts src/workers/solver-worker.ts src/services/solver-dispatcher.ts src/services/solver-dispatcher.test.ts vite.config.ts scripts/check-bundle-size.mjs
git commit -m "feat(m13.6): implement async joint artifact optimizer with isolated worker chunks"
```

---

## Phase M13.8 — Resin ROI and Stop-Farming Advisor

### Task 13.8.1: Pure PMF Helper Extraction & Team-Wide Resin ROI Advisor

**Files:**
- Create: `src/engines/artifact-drop-math.ts`, `src/engines/team-resin-roi.ts`
- Modify: `src/engines/artifact-probability.ts` (import shared pure helpers from `artifact-drop-math.ts` without changing M7 behavior or adding lint warnings)
- Test: `src/engines/team-resin-roi.test.ts`

**Interfaces:**
- Consumes: `DOMAIN_PAIRS_REGISTRY`, `STRONGBOX_SETS_SET` (`src/data/artifact-weights.ts`), `artifact-drop-math.ts` (`computeExactSlotURVPMF`, `MAIN_STAT_PROBS`, `SUBSTAT_POOL_WEIGHT`, `ELIXIR_COST`, `DUST_COST`), `TeamCombatEvaluation`, `CharacterStatTargetReport`, `TeamOptimizationResponse`
- Produces: `evaluateTeamResinRoi(teamSnapshot, optimizedResult, targets, options) -> TeamResinRoiReport`

- [ ] **Step 1: Write failing tests in `src/engines/team-resin-roi.test.ts`**

Assert: main-stat/ER fixes outrank marginal substats; shared domain synergy (2 teammates in same domain doubles expected value/run); Strongbox redirection when companion set unused; stop-farming triggers below threshold redirecting to guaranteed upgrades (Character/Weapon Lv.90, Talents); explicit distinction between probabilistic expectation (`medianRuns`/`meanRuns`) and guaranteed outcomes.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/engines/team-resin-roi.test.ts`
Expected: FAIL

- [ ] **Step 3: Extract `src/engines/artifact-drop-math.ts`, wire `artifact-probability.ts`, and implement `src/engines/team-resin-roi.ts`**
- [ ] **Step 4: Run M7 regression tests + M13.8 tests**

Run: `pnpm vitest run src/engines/artifact-probability.test.ts src/engines/team-resin-roi.test.ts; pnpm run lint`
Expected: PASS with zero new lint warnings in `artifact-probability.ts`.

- [ ] **Step 5: Commit**

```bash
git add src/engines/artifact-drop-math.ts src/engines/artifact-probability.ts src/engines/team-resin-roi.ts src/engines/team-resin-roi.test.ts
git commit -m "feat(m13.8): implement team-wide resin ROI and stop-farming advisor"
```

---

## Phase M13.9 — Optimizer Interface and User Experience

### Task 13.9.1: Saved Team Presets, Backup/Reset Integration & Atomic Loadout Apply

**Files:**
- Modify: `src/services/storage-schemas.ts`, `src/services/storage.ts`, `src/services/storage-migration.ts`, `src/services/backup.ts`
- Create: `src/services/team-optimizer-client.ts`
- Test: `src/services/team-optimizer-client.test.ts`, `src/services/storage-schemas.test.ts`, `src/services/account-isolation.test.ts`

**Interfaces:**
- Produces: `getSavedTeamPresets()`, `saveTeamPresets()`, `applyOptimizedArtifactLoadoutsTransaction(allocations, rawArtifacts)` (backed by `PRE_OPTIMIZER_APPLY_SNAPSHOT_KEY = 'celestia_backup_pre_optimizer_apply'` + `createSafetySnapshot` + `rollbackToBackup`), `TeamOptimizerSessionCache` (stage-level invalidation via `StageCacheKeys`).

- [ ] **Step 1: Write failing tests** (Demo vs Authentic saved-teams isolation, `KNOWN_STORAGE_KEYS` === `STORAGE_SCHEMA_CATALOG` parity, `resetAccountData` clearing saved teams & snapshot key, optional `savedTeams` in `backup.ts`, atomic pre-apply snapshot & quota rollback, stage cache hit/invalidation).
- [ ] **Step 2: Run tests to verify failure** (`pnpm vitest run src/services/team-optimizer-client.test.ts src/services/storage-schemas.test.ts src/services/account-isolation.test.ts`).
- [ ] **Step 3: Implement persistence schemas, `storage-migration.ts`, `backup.ts`, `storage.ts`, and `src/services/team-optimizer-client.ts`**.
- [ ] **Step 4: Run tests to verify pass** (`pnpm vitest run src/services/team-optimizer-client.test.ts src/services/storage-schemas.test.ts src/services/account-isolation.test.ts src/services/backup.test.ts`).
- [ ] **Step 5: Commit** (`feat(m13.9): add saved teams persistence, backup support, and atomic apply transaction`).

### Task 13.9.2: Team-Aware Optimizer UI (`TeamOptimizerView` + Review Modal + `ArtifactStopView` Integration)

**Files:**
- Create: `src/components/TeamOptimizerView.tsx`, `src/components/optimizer/TeamOptimizerSetupPanel.tsx`, `src/components/optimizer/TeamOptimizerResultsPanel.tsx`, `src/components/optimizer/TeamOptimizerApplyModal.tsx`
- Modify: `src/components/ArtifactStopView.tsx`, `src/components/ArtifactStopView.test.tsx` (update hook/refresh test only if `savedUserArtifacts` memo dependency changes)
- Test: `src/components/TeamOptimizerView.test.tsx`

- [ ] **Step 1: Write failing tests in `src/components/TeamOptimizerView.test.tsx`**

Test:
- Team setup: load saved team, load from Best Teams (`dispatchGenerateBestTeams`, keeping `TeamGeneratorView.tsx` untouched!), or manual 4-char pick; objective selector (`Balanced` default); enemy config; inventory/ownership constraints.
- Progress bar & Cancel button mid-worker-run; worker failure fallback & Retry; empty inventory & invalid team states.
- Results: current vs optimized team DPS, per-character contribution, ER status, dynamic stat targets (`Min` / `Optimal` / `DR`), objective comparison, Resin ROI / Stop-Farming cards, beginner summary vs advanced breakdown drawer, M9 `RecommendationReliabilityBadge`/`Banner`/`DetailsPanel` (interactive controls outside `role="status"`/`role="alert"`).
- Safe Apply: opens `TeamOptimizerApplyModal` showing artifact transfers & conflicts, requires explicit confirmation, calls `onArtifactsApplied` so `ArtifactStopView` refreshes `savedUserArtifacts` + `clearArtifactAnalysisCache()`.
- Preserves existing `ArtifactStopView` hook order (`useState` for `isReliabilityDetailsOpen` at index 5) and widens sub-tablist (`max-w-4xl flex-wrap`, `>= 44px` touch targets).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/TeamOptimizerView.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `TeamOptimizerView.tsx`, subcomponents, and lazy sub-tab integration in `ArtifactStopView.tsx`**
- [ ] **Step 4: Run tests, build, and M11 bundle budget gate**

Run: `pnpm vitest run src/components/TeamOptimizerView.test.tsx src/components/ArtifactStopView.test.tsx; pnpm run build; pnpm run check:budget`
Expected: PASS; `Default "/" Landing Graph <= 860 KB raw / <= 220 KB gz`.

- [ ] **Step 5: Commit**

```bash
git add src/components/TeamOptimizerView.tsx src/components/TeamOptimizerView.test.tsx src/components/optimizer/ src/components/ArtifactStopView.tsx src/components/ArtifactStopView.test.tsx
git commit -m "feat(m13.9): integrate Team-Aware Artifact Optimizer UI with safe review modal"
```

---

## Phase M13.10 — Accuracy, Performance and Regression Verification

### Task 13.10.1: 14-Scenario Golden Test Suite & Simulation Comparison Report

**Files:**
- Create: `src/engines/team-optimizer-golden.test.ts`
- Create: `docs/reports/m13-accuracy-and-sim-report.md`

- [ ] **Step 1: Author all 14 real-world test scenarios from Spec Section 7 in `src/engines/team-optimizer-golden.test.ts`** (basic damage, reaction ownership, ATK buffer, EM buffer, energy-dependent, off-field damage, conditional weapon, constellation-dependent, artifact set interaction, mixed-damage, 1,500/3,000 large inventory, limited inventory, conflicting allocation, unsupported mechanic).
- [ ] **Step 2: Run GCSim config parity checks and publish `docs/reports/m13-accuracy-and-sim-report.md`** (verifying `<= 0.5%` core formula, `<= 2%` supported rotation, exact deterministic energy, 0 out-of-window buffs).
- [ ] **Step 3: Commit** (`test(m13.10): add 14-scenario golden suite and simulation accuracy report`).

### Task 13.10.2: Performance Benchmarks, Worker Resilience & Playwright E2E Journey 28

**Files:**
- Modify: `src/engines/solvers.benchmark.test.ts`
- Create: `e2e/journeys/28-team-artifact-optimizer.spec.ts`
- Create: `docs/reports/m13-performance-report.md`

- [ ] **Step 1: Add `Small` (40a), `Medium` (400a), `Large` (1,500a), and `Extreme` (3,000a) joint optimizer benchmarks to `solvers.benchmark.test.ts`**, pairing generous CI timing bounds with deterministic evaluation-count & `timeBudgetMs` checks (mitigating `OBS-05` CPU contention flakes).
- [ ] **Step 2: Add Playwright E2E spec `e2e/journeys/28-team-artifact-optimizer.spec.ts`** across `Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, and `Mobile WebKit (iPhone 13)` verifying team load, objective switching, conflict exclusivity, advisory Review & Apply + reload + rollback, `BrokenWorker`/`HangingWorker` fallback, `>= 44px` touch targets, keyboard traversal, and `@axe-core/playwright` WCAG 2.2 AA scan.
- [ ] **Step 3: Run complete `pnpm run verify:all`** (confirming `01`–`28` + `performance.spec.ts` + all unit/audit/budget gates green).
- [ ] **Step 4: Commit** (`test(m13.10): add M13 benchmarks, performance report, and E2E journey 28`).

---

## Phase M13.11 — Final Integration, Independent Review and Closure

### Task 13.11.1: Defect Closure, Docs Sync, Independent Review & Closure Report

**Files:**
- Modify: `docs/ROADMAP.md`, `docs/plans/CURRENT_HANDOFF.md`, `docs/knowledge/celestia-reference.md`, `GEMINI.md`
- Create: `docs/reports/m13-completion-report.md`, `docs/reports/m13-defect-register.md`, `docs/reports/m13-test-evidence.md`, `docs/reports/m13-mechanical-coverage.md`

- [ ] **Step 1: Classify and resolve all Critical & High defects (`DEF-M13-*`); document Medium/Low dispositions.**
- [ ] **Step 2: Update architecture, mechanical coverage, provenance, performance budgets, and user-facing docs; run `pnpm run verify:ssot`.**
- [ ] **Step 3: Dispatch independent `code-reviewer`, `test-engineer`, and `performance-optimizer` subagent reviews across all M13 deliverables; resolve every Critical/Required finding.**
- [ ] **Step 4: Re-run `pnpm run verify:all` cleanly after final edits and publish the 17-item M13 Closure Report (`docs/reports/m13-completion-report.md`) and M14 Handoff.**
- [ ] **Step 5: Commit** (`docs(m13): publish M13 closure reports, mechanical coverage, and M14 handoff`).

---

## Plan Self-Review Checklist (`writing-plans`)

- [x] **Spec coverage:** Every subphase `M13.0`–`M13.11`, all 8 pipeline stages, 4 objective modes (`Balanced` default), 14 real-world test scenarios, 19 deliverables, and M9/M10/M11/M12 cross-cutting requirements map to concrete tasks.
- [x] **Step scan:** Every task specifies exact files, `Consumes`/`Produces` interfaces, test assertions, verification commands, and commit points; zero `"TBD"` placeholders.
- [x] **Type consistency:** Interface names and task IDs (`13.1.1` through `13.11.1`) align 1-to-1 with subphases `M13.1`–`M13.11`.
- [x] **Review Focus & Independent Review Remediation:** All 3 Critical, 6 Required, and 5 Advisory findings from the independent `M13 Plan Reviewer` (`227d2fc1`) have been resolved inline (dynamic worker import + `vite.config.ts` manual chunks, async worker `CANCEL`/`PROGRESS`, M9 36-dataset policy contract, `artifact-drop-math.ts` extraction, `storage-migration.ts`/`backup.ts` parity, Enka & weapon-precedence rules, `ArtifactStopView.tsx` hook-index/memo safety, `EVALUATE_TEAM_BUILD` offload, and factual alignment).
- [x] **Proportion:** Concise contracts and commands without full-code transcripts.
