# Task List: M6 — High-Fidelity Endgame Solvers (Spiral Abyss Floor 12 & Imaginarium Theater)

- [x] Task 6.1: Extend Endgame Solver Types
  - Acceptance: `EncounterTargetProfile`, `EnemyMovementTrait`, `TheaterPreservationEntry`, `TheaterDraftStep`, `TheaterSeasonAnalysis`, expanded `TheaterSeasonConfig`, expanded `ChamberHalfMetrics`, `AbyssHalfExplanation`, `AbyssMissingCounterFallback`, and expanded `AbyssDualTeamPlan` added to `src/types/genshin.ts`.
  - Verify: `pnpm run typecheck`
  - Files: `src/types/genshin.ts`

- [x] Task 6.2: Enrich Abyss Schedules & Theater Season Metadata
  - Acceptance: Enemy movement traits, target profiles, positioning tips, rotating shields, and chamber buffs added to `src/data/abyss-schedules.ts`; `THEATER_BOSS_INFO` enriched with targeting profiles, counter elements, nightsoul/sustain requirements, and preservation notes; `validateTheaterSeasonConfig()` added to `src/data/theater-seasons.ts`.
  - Verify: `pnpm test src/data/data-integrity.test.ts`
  - Files: `src/data/abyss-schedules.ts`, `src/data/theater-seasons.ts`

- [x] Task 6.3: Upgrade Endgame Helper & Validation
  - Acceptance: `analyzeEndgameReadiness` handles `'Bow User Required'` in `missingElements` and filters out prohibited elements from `usableCounters`.
  - Verify: `pnpm test src/engines/abyss-solver.test.ts`
  - Files: `src/engines/endgame-helper.ts`

- [x] Task 6.4: Abyss Solver Core Upgrades & Counter Injection
  - Acceptance: `effectiveDmgMultiplier` wired into half scoring; hardcoded rotating shield checks replaced with `rotatingShields` metadata; encounter-counter candidate injection (Bow / shield-breakers / Nightsoul) implemented; structured half explanations and missing counter fallbacks populated.
  - Verify: `pnpm test src/engines/abyss-solver.test.ts` (36 tests passing)
  - Files: `src/engines/abyss-solver.ts`, `src/engines/abyss-solver.test.ts`

- [x] Task 6.5: Theater Solver Upgrades & Pigeonhole Vigor Scheduling
  - Acceptance: Free Opening Cast trial units excluded from `recommendSupportCastBorrow`; `bossMatchup` dynamically re-evaluated on manual swap and removal; `excludedUnderleveled` reported; `seasonAnalysis` generated; pigeonhole vigor scheduling implemented so shortfall rosters fill early playable acts without orphaning vigor.
  - Verify: `pnpm test src/engines/theater-solver.test.ts` (46 tests passing)
  - Files: `src/engines/theater-solver.ts`, `src/engines/theater-solver.test.ts`

- [x] Task 6.6: Endgame UI Upgrades (Pass 2)
  - Acceptance: `EndgameView.tsx` displays target profiles, wave counts, movement traits, positioning tips, and chamber buffs; `AbyssDualTeamView.tsx` displays half suitability explanations, Ley Line synergy, and missing counter fallback panels; `ImaginariumTheaterView.tsx` displays Season Intelligence, preservation priorities, underleveled notices, and "Save A{X}" badges.
  - Verify: `pnpm run build`, `pnpm run check:budget`
  - Files: `src/components/EndgameView.tsx`, `src/components/AbyssDualTeamView.tsx`, `src/components/ImaginariumTheaterView.tsx`

- [x] Task 6.7: Architecture Decision Record ADR-006
  - Acceptance: Authored `docs/decisions/0006-endgame-solvers-abyss-and-theater.md`.
  - Verify: Markdown review
  - Files: `docs/decisions/0006-endgame-solvers-abyss-and-theater.md`

- [x] Task 6.8: Full CI Quality Gate & Playwright E2E Verification
  - Acceptance: `node scripts/audit-game-data.mjs` (100%), `pnpm test` (594/594 passing), `pnpm run typecheck` (0 errors), `pnpm run lint` (0 errors), `pnpm run build` (passed), `pnpm run check:budget` (all chunks within budget), `pnpm exec playwright test e2e/journeys/07-endgame-solvers.spec.ts` (4/4 passed).
  - Verify: All automated commands pass cleanly.

# Task List: M8 — Pull Advisor & Wish Mathematics Verification

- [x] Task 8.1: Exact 4-State Capturing Radiance Multi-Copy State Propagation
  - Acceptance: Multi-copy C1–C6 targets track joint distribution across Capturing Radiance streak states (`s ∈ {0, 1, 2, 3}`), guaranteeing 100% featured win at streak 3, preserving streaks on 50/50 guarantees, and reflecting true worst-case ceilings (990 pulls for fresh C6; 811 pulls from 89 pity + streak 3).
  - Verify: `pnpm test src/engines/gacha-math.test.ts`
  - Files: `src/engines/gacha-math.ts`, `src/engines/gacha-math.test.ts`

- [x] Task 8.2: 4-Star Segregation, Weapon 4★ Pity Ramp, and Uncapped Adaptive Convergence
  - Acceptance: `PullDistributionModal` strictly passes (0, false) for 4★ targets; `gacha-4star.ts` integrates separate Weapon 4★ soft-pity curve (pull 8 at 66%, pull 9 at 96%, 75% rate-up across 5 featured) with adaptive convergence (< 1e-9 remaining tail).
  - Verify: `pnpm test src/engines/gacha-4star.test.ts`, `src/components/PullDistributionModal.test.tsx`
  - Files: `src/engines/gacha-4star.ts`, `src/components/PullDistributionModal.tsx`

- [x] Task 8.3: Rule Invariant Validator & Provenance Registry Expansion
  - Acceptance: `provenance-registry.ts` enriched with `gacha_rules_4star_7_2` and `gacha_rules_starglitter_7_2`; `banner-rules.ts` implements `validateBannerRules()`; `GachaAssumptionsModal` wires live provenance statuses and source citations.
  - Verify: `pnpm test src/engines/gacha-verification.test.ts`, `src/components/GachaAssumptionsModal.test.tsx`
  - Files: `src/data/banner-rules.ts`, `src/data/provenance-registry.ts`, `src/components/GachaAssumptionsModal.tsx`

- [x] Task 8.4: Independent Verification Suite & Seeded Monte Carlo CI Integration
  - Acceptance: Replaced unseeded scratch script with `src/engines/gacha-verification.test.ts` implementing a first-principles pull-by-pull DP state machine, closed-form 4★ absorbing Markov proofs, deterministic Mulberry32 PRNG (100k trials), and boundary pity state audits.
  - Verify: `pnpm test src/engines/gacha-verification.test.ts`
  - Files: `src/engines/gacha-verification.test.ts`

- [x] Task 8.5: UI Transparency & Probability vs. Certainty Experience
  - Acceptance: Active Wish Model Assumptions summary strip added to `PullAdvisorView.tsx`; milestone cards in `PullDistributionModal.tsx` display Expected Mean alongside Median, P25, P90, and Hard Ceiling / Uncapped; `GachaAssumptionsModal.tsx` features an explicit Probability vs. Certainty guide.
  - Verify: `pnpm test src/components/PullAdvisorView.test.tsx`, `pnpm run build`
  - Files: `src/components/PullAdvisorView.tsx`, `src/components/PullDistributionModal.tsx`, `src/components/GachaAssumptionsModal.tsx`

- [x] Task 8.6: Architecture Decision Record ADR-008
  - Acceptance: Authored `docs/decisions/0008-pull-advisor-and-wish-mathematics.md`.
  - Verify: Markdown review
  - Files: `docs/decisions/0008-pull-advisor-and-wish-mathematics.md`

# Task List: M9 — Data Trust & Recommendation Reliability (Phase 1)

- [x] Task 9.1: Core Reliability Contracts & Exact Unions
  - Acceptance: Define decoupled contracts in `src/types/genshin.ts` (`VerificationState`, `TemporalState`, `RecommendationMode`, `ReliabilityStatus`, `RecommendationReliability`); define `ProvenanceStatus` as `Exclude<VerificationState, 'unregistered'>`; make `DataProvenance.sourceUrl?: string` optional with HTTPS guardrails; mark `effectiveEndDate?: string` as `@deprecated` legacy-only; document `isActionable` live-game semantics.
  - Verify: `pnpm run typecheck`, `pnpm test src/data/data-integrity.test.ts`
  - Files: `src/types/genshin.ts`, `src/data/data-integrity.test.ts`

- [x] Task 9.2: Provenance Registry Consolidation & Truthful Metadata
  - Acceptance: Prune 3 redundant schedule records (`abyss_floor_12_v7_2`, `theater_season_7_2_nov`, `theater_season_7_2_dec`) leaving canonical counterparts (`cycle-7-2`, `season-7-2-hydro-electro-geo`, `season-7-2-dec-pyro-hydro-geo`) authoritative (consolidated to 35 records); remove fabricated URL and invalid `verificationMethod: 'sandbox_simulation'` from `custom-sandbox`.
  - Verify: `node scripts/audit-game-data.mjs` (35 records audited)
  - Files: `src/data/provenance-registry.ts`, `scripts/audit-game-data.mjs`

- [x] Task 9.3: Compile & Runtime Compatibility Alignment
  - Acceptance: Update `src/services/data-freshness.ts` (`sourceUrl` null coalescing, remove `sandbox_simulation`) and `src/components/DataFreshnessBadge.tsx` for clean compile; assert legacy 17 `effectiveEndDate` boundary in `data-integrity.test.ts`.
  - Verify: `pnpm test`, `pnpm run build`
  - Files: `src/services/data-freshness.ts`, `src/components/DataFreshnessBadge.tsx`, `src/data/data-integrity.test.ts`

- [x] Task 9.4: Architecture Decision Record ADR-009 / M9
  - Acceptance: Author `docs/decisions/0004-m9-data-trust-and-recommendation-reliability.md` (ADR-009) covering Status, Context, Decision Drivers, Considered Options, Decision, Contract Specification, Consequences, and Phase 2 Roadmap.
  - Verify: Markdown review
  - Files: `docs/decisions/0004-m9-data-trust-and-recommendation-reliability.md`

- [x] Task 9.5: Reference Knowledge Base & Ledger Synchronization
  - Acceptance: Update `scripts/generate-reference.cjs` and `docs/knowledge/celestia-reference.md` with 35 canonical datasets, M9 contracts, and 2026-11-23 Verified Corrections Ledger entry; update `GEMINI.md` Section 2 and Section 4.
  - Verify: `pnpm run verify:ssot`, `pnpm test src/data/reference-ssot.test.ts`
  - Files: `scripts/generate-reference.cjs`, `docs/knowledge/celestia-reference.md`, `GEMINI.md`

- [x] Task 9.6: Central Recommendation Reliability Evaluator (Phase 2)
  - Acceptance: Author `src/services/recommendation-reliability.ts` implementing `evaluateRecommendationReliability()`, `evaluateDatasetFreshness()`, `resolveScheduleTemporalState()`, 4 freshness policies (`schedule_window`, `version_bound`, `patch_cadence`, `sandbox`), dependency linkage enforcement, archive compromise guards, and deterministic sorting.
  - Verify: `pnpm vitest run src/services/recommendation-reliability.test.ts` (33 tests passing)
  - Files: `src/services/recommendation-reliability.ts`, `src/services/recommendation-reliability.test.ts`

- [x] Task 9.7: Single-Policy Freshness Delegation (Phase 2)
  - Acceptance: Refactor `src/services/data-freshness.ts` to delegate directly to `evaluateDatasetFreshness()` and `isSandboxDatasetId()`; ensure legacy parity, unregistered custom sandbox alignment, and zero divergence.
  - Verify: `pnpm vitest run src/services/data-freshness.test.ts` (21 tests passing)
  - Files: `src/services/data-freshness.ts`, `src/services/data-freshness.test.ts`

- [x] Task 9.8: Removal of Legacy `effectiveEndDate` & Schedule Date Guards (Phase 2)
  - Acceptance: Remove `effectiveEndDate?: string` from `DataProvenance` in `src/types/genshin.ts`; purge all 17 legacy `effectiveEndDate` fields from `src/data/provenance-registry.ts`; add Axis 6 schedule-date duplicate guard to `scripts/audit-game-data.mjs`; update compile-time and runtime assertions in `src/data/data-integrity.test.ts`.
  - Verify: `node scripts/audit-game-data.mjs`, `pnpm vitest run src/data/data-integrity.test.ts` (30 tests passing)
  - Files: `src/types/genshin.ts`, `src/data/provenance-registry.ts`, `scripts/audit-game-data.mjs`, `src/data/data-integrity.test.ts`

- [x] Task 9.9: Conservative Future-Version Provenance Policy & Boundary Testing (Phase 2)
  - Acceptance: Enforce `isFutureVersion: true` when `compareGameVersions(record.version, CURRENT_GAME_VERSION) > 0`, downgraded to `provisional` (`future_version`), blocked from live actionability in `current` mode and from historical classification in `archive_simulation` mode, permitted only in `planning_preview` mode as qualified and non-actionable with warnings.
  - Verify: `pnpm vitest run src/services/recommendation-reliability.test.ts src/services/data-freshness.test.ts`
  - Files: `src/services/recommendation-reliability.ts`, `src/services/data-freshness.ts`

- [x] Task 9.10: Full Test Suite Verification & Quality Gates (Phase 2)
  - Acceptance: 92/92 focused tests across `recommendation-reliability.test.ts` (33), `data-freshness.test.ts` (21), `data-integrity.test.ts` (30), and `DataFreshnessBadge.test.tsx` (8); exactly 661/661 tests passing repository-wide across 40 test suites; 100% compliance on 7-Axis Data Integrity Audit.
  - Verify: `pnpm vitest run`, `node scripts/audit-game-data.mjs`, `pnpm exec tsc --noEmit`
  - Files: `src/services/recommendation-reliability.test.ts`, `src/services/data-freshness.test.ts`, `src/data/data-integrity.test.ts`, `src/components/DataFreshnessBadge.test.tsx`

- [x] Task 9.11: Authoritative Documentation & ADR-009 Phase 2 Transition
  - Acceptance: Transition `docs/decisions/0004-m9-data-trust-and-recommendation-reliability.md` (ADR-009) to Accepted (Phase 2 Implemented); synchronize `docs/knowledge/celestia-reference.md` via `pnpm run verify:ssot`; record M9 Phase 2 invariants in `GEMINI.md` Section 4; generate walkthrough artifact `Project_Celestia_M9_Phase2_Documentation_Walkthrough.md`.
  - Verify: `pnpm run verify:ssot`, `pnpm test src/data/reference-ssot.test.ts`
  - Files: `docs/decisions/0004-m9-data-trust-and-recommendation-reliability.md`, `scripts/generate-reference.cjs`, `docs/knowledge/celestia-reference.md`, `GEMINI.md`

# Task List: M9 — Data Trust & Recommendation Reliability (Phase 3 & Phase 4 Closure)

- [x] Task 9.12: Analytical Engine Return Type Integration & Worker Parity (Phase 3)
  - Scope: Wired `RecommendationReliability` across all 10 public endpoints (`generateBestTeams`, `rankWeaponsForCharacter`, `evaluateComprehensivePullROI`, `solveAbyssDualTeams`, `swapAbyssDualHalves`, `analyzeEndgameReadiness`, `autoDraftTheaterSchedule`, `analyzeTheaterSeasonPlan`, `recommendSupportCastBorrow`, `analyzeArtifactBuild`, `estimateBuildFromSliders`), Web Worker parity (`solver-worker.ts`, `solver-dispatcher.ts`), and fail-closed `unattestedLocalDependencies` guards (`C0_ROI_HEURISTICS`, `BORROW_PREMIER_RANKINGS`, etc.).
  - Verify: `src/engines/engine-reliability.integration.test.ts`, `src/services/solver-dispatcher.test.ts`
  - Files: `src/services/engine-reliability.ts`, `src/engines/team-generator.ts`, `src/engines/weapon-solver.ts`, `src/engines/pull-advisor.ts`, `src/engines/abyss-solver.ts`, `src/engines/endgame-helper.ts`, `src/engines/theater-solver.ts`, `src/engines/artifact-probability.ts`, `src/workers/solver-worker.ts`, `src/services/solver-dispatcher.ts`

- [x] Task 9.13: Presentation Layer, 6-State Crosswalk & All 9 UI Surfaces (Phase 4)
  - Scope: Built pure `reliability-presentation.ts`, `RecommendationReliabilityBadge`, `RecommendationReliabilityBanner`, `ReliabilityDetailsPanel`, hardened `DataFreshnessBadge`, integrated all 9 surfaces (`TeamGeneratorView` Best Teams & Quick Swap, `CharacterDetailModal`, `PullAdvisorView`, `AbyssDualTeamView`, `EndgameView` Chamber Guide with `customCycle` sync, `ImaginariumTheaterView` Schedule Auto-Draft & Borrow Advisor with date-aware default season & async reducer), and split interactive buttons out of `role="status"` / `role="alert"`.
  - Verify: Component unit/SSR suites (`RecommendationReliabilityUI.test.tsx`, `PullAdvisorView.test.tsx`, `ArtifactStopView.test.tsx`, `CharacterDetailModal.test.tsx`, `TeamGeneratorView.test.tsx`, `AbyssDualTeamView.test.tsx`, `EndgameView.test.tsx`, `ImaginariumTheaterView.test.tsx`)
  - Files: `src/services/reliability-presentation.ts`, `src/components/RecommendationReliabilityBadge.tsx`, `src/components/RecommendationReliabilityBanner.tsx`, `src/components/ReliabilityDetailsPanel.tsx`, `src/components/DataFreshnessBadge.tsx`, `src/components/TeamGeneratorView.tsx`, `src/components/CharacterDetailModal.tsx`, `src/components/PullAdvisorView.tsx`, `src/components/AbyssDualTeamView.tsx`, `src/components/EndgameView.tsx`, `src/components/ImaginariumTheaterView.tsx`, `src/components/ArtifactStopView.tsx`

- [x] Task 9.14: Playwright E2E Reliability Journeys, Doc Reconciliation & Quality Gate (Phase 4 Closure)
  - Scope: Verified Playwright reliability journeys (`13`–`19`), reconciled `docs/ROADMAP.md`, `docs/decisions/0010-team-aware-artifact-optimizer-scope.md`, `docs/decisions/0004-m9-data-trust-and-recommendation-reliability.md`, `docs/plans/CURRENT_HANDOFF.md`, `celestia-reference.md` (36 canonical datasets), and `GEMINI.md`, and passed `pnpm run verify:all`.
  - Verify: `pnpm run verify:all`
  - Files: `e2e/journeys/13-reliability-ux.spec.ts` through `e2e/journeys/19-endgame-theater-reliability-disclosure.spec.ts`, `docs/ROADMAP.md`, `docs/decisions/0010-team-aware-artifact-optimizer-scope.md`, `docs/decisions/0004-m9-data-trust-and-recommendation-reliability.md`, `docs/plans/CURRENT_HANDOFF.md`, `docs/knowledge/celestia-reference.md`, `GEMINI.md`

# Task List: M10 — Reliability, Account Safety and Recovery (M10.0 – M10.9)

- [x] Task 10.1: Typed Error Pipeline, Global Capture, Async Hook & Fault Boundaries (`M10.1`)
  - Scope: Created `src/types/errors.ts`, `src/services/error-service.ts`, `src/services/global-error-handler.ts`, `src/services/diagnostics.ts`, `src/hooks/useAsyncOperation.ts`, `src/components/FeatureErrorBoundary.tsx`; updated `src/main.tsx`, `src/components/ErrorBoundary.tsx`, `src/components/LazyCharacterDetailModal.tsx`, `src/App.tsx`, `RosterView.tsx`, `PullAdvisorView.tsx`, `ArtifactStopView.tsx`.
  - Verify: `error-service.test.ts`, `global-error-handler.test.ts`, `useAsyncOperation.test.ts`, `FeatureErrorBoundary.test.tsx`.

- [x] Task 10.2: Validated Local Persistence, Synchronous Commits & Fail-Closed Migrations (`M10.2`)
  - Scope: Created `src/services/storage-schemas.ts`; hardened `src/services/storage-migration.ts`, `src/services/storage.ts`, `src/App.tsx` (sync profile/weapon commits, quota warning banner, keyed `ArtifactStopView`), `src/components/ArtifactStopView.tsx`.
  - Verify: `storage.test.ts`, `storage-migration.test.ts`, `storage-schemas.test.ts`, `e2e/journeys/09b-persistence-failures.spec.ts`.

- [x] Task 10.3: Transactional GOOD Import, UID Sync Concurrency & HTTP Resilience (`M10.3`, `M10.5`)
  - Scope: Created `src/services/http-client.ts`, `src/services/good-import-commit.ts`, `src/hooks/useOnlineStatus.ts`, `src/components/ResilientImage.tsx`; updated `src/services/enka.ts`, `src/services/good-parser.ts`, `GoodImportExportModal.tsx`, `Navbar.tsx`, `App.tsx`, `PullAdvisorView.tsx`, `WeaponConflictModal.tsx`.
  - Verify: `http-client.test.ts`, `enka.test.ts`, `good-parser.test.ts`, `good-import-commit.test.ts`, `e2e/journeys/05-uid-sync.spec.ts`.

- [x] Task 10.4: Account Isolation, Scoped Resets & Recoverable Worker Cooldown (`M10.4`, `M10.6`)
  - Scope: Hardened `detectAccountConflict` (`src/services/backup.ts`), `AccountBackupModal.tsx` (`ResetScope` buttons, rollback refresh, privacy notice), `RosterView.tsx` (`Select All` confirmation & Undo), `solver-worker.ts`, and `solver-dispatcher.ts` (15s timeout, 10s cooldown recovery, `AbortSignal`, `inputVersion` rejection).
  - Verify: `backup.test.ts`, `account-isolation.test.ts`, `solver-dispatcher.test.ts`, `solver-dispatcher-resilience.test.ts`.

- [x] Task 10.5: Presentation Hardening, WCAG 2.2 AA Compliance, Diagnostics & Closure Verification (`M10.7`, `M10.8`, `M10.9`)
  - Scope: Fixed `DEF-09`, `DEF-10`, `DEF-11` (`reliability-presentation.ts`, views & `DataFreshnessBadge` `referenceDate`) without altering `recommendation-reliability.ts`; hardened `InfoTooltip.tsx`, `useModalAccessibility.ts`, live-region button separation, and WCAG 2.5.3 `buildTriggerAriaLabel`; added `DiagnosticsPanel.tsx`, pinned `DataFreshnessBadge.test.tsx`, added `m10-recovery-integration.test.ts` & `20-m10-resilience-recovery.spec.ts`, and authored M10 architecture/closure docs.
  - Verify: `pnpm run verify:all` & 5x Mobile WebKit UID-sync stress test.

# Task List: M11 — Performance and Responsiveness (M11.0 – M11.9)

- [x] Task 11.0 – 11.1: Baseline Audit, Device-Profile Budgets & Regression Gates (`M11.0`, `M11.1`)
  - Scope: Recorded baseline waterfalls, CWV, and scaling curves (`c26976d`); authored `docs/architecture/performance-budgets.md`; extended `scripts/check-bundle-size.mjs` (transitive graphs + category breakdown), `src/engines/solvers.benchmark.test.ts` (Small/Medium/Large/Extreme), and `e2e/performance.spec.ts` (seeded Slow 4G + 4× CPU).
  - Verify: `pnpm run check:budget`, `src/engines/solvers.benchmark.test.ts`, `e2e/performance.spec.ts`.

- [x] Task 11.2 – 11.3: SSOT Core Projections & Feature/Subtab Lazy Splitting (`M11.2`, `M11.3`)
  - Scope: Decoupled `src/data/abyss-cycle-ids.ts` & async `demo-artifacts`; generated `characters-core.ts`, `character-constellation-summaries.ts`, `weapons-core.ts` via `scripts/sync-core-datasets.mjs` with Axis 7 parity (`scripts/audit-game-data.mjs`, `data-integrity.test.ts`); extracted `createRetryableLazy.tsx`, `team-swap-helper.ts`, `abyss-swap.ts`, and lazy `AbyssSubtabSection.tsx` while keeping `ReliabilityDetailsPanel` eagerly mounted.
  - Verify: `pnpm run audit:data`, `pnpm run verify:ssot`, `pnpm run check:budget`, `EndgameView.test.tsx`, `TeamGeneratorView.test.tsx`, `CharacterDetailModal.test.tsx`.

- [x] Task 11.4 – 11.5: React Render Isolation, Storage Read Cache & Bounded LRU Caches (`M11.4`, `M11.5`)
  - Scope: Memoized `Navbar`, `ArtifactSlotCard`, `EncyclopediaSetCard`, `CharacterCard`; implemented raw-string `rawStringReadCache` with recursive `structuredClone` isolation & `storageRevision` (`storage.ts`); debounced `savePullBudget` with namespace capture (`PullAdvisorView.tsx`); built `src/services/bounded-cache.ts` (`BoundedLruCache`, `canonicalDigest`) across `gacha-4star.ts`, `gacha-math.ts`, and all 5 views; migrated linear `CHARACTERS.find` calls to `CHARACTER_CORE_BY_ID`.
  - Verify: `storage.test.ts`, `bounded-cache.test.ts`, `gacha-4star.test.ts`, `gacha-verification.test.ts`.

- [x] Task 11.6 – 11.7: Worker Payload Slimming & O(N) Algorithm Linearization (`M11.6`, `M11.7`)
  - Scope: Added compact `EligibleCharacterOverride` w/ `customCharacter` preservation in `solver-dispatcher.ts` & `solver-worker.ts`; threaded explicit `ownedWeapons` through `solveAbyssDualTeams`; linearized `computeGOODImportDiff` & `mergeWeapons` (`good-parser.ts`), `evaluateComprehensivePullROI` (`pull-advisor.ts`), and `team-rules.ts` / `team-generator.ts`.
  - Verify: `solver-dispatcher.test.ts`, `solver-dispatcher-resilience.test.ts`, `good-parser.test.ts`, `pull-advisor.test.ts`, `team-generator.test.ts`, `abyss-solver.test.ts`, `solvers.benchmark.test.ts`.

- [x] Task 11.8 – 11.9: Mobile CLS Fix, Review Remediation, Hard Budget Gates & Closure (`M11.8`, `M11.9`)
  - Scope: Eliminated post-solve `TeamGeneratorView` footer CLS with skeleton placeholders + `TeamsSkeleton` `min-h-[960px]`; added progressive card batching; resolved all independent `code-reviewer` and `performance-optimizer` findings; promoted M11.9 bundle hard gates (`scripts/check-bundle-size.mjs`) and published [ADR-011](../docs/decisions/0011-m11-performance-architecture-and-ssot-projections.md), baseline/final/completion reports, and M12 handoff.
  - Verify: `pnpm run verify:all`.

# Task List: M12 — End-to-End Verification (M12.0 – M12.9)

- [x] Task 12.0 – 12.1: Readiness Audit, Deterministic Fixtures & Isolated Helpers (`M12.0`, `M12.1`)
  - Scope: Completed read-only M12.0 audit (`e1a6ce5`), verified Vercel/production separation & `quality-gate.yml`, created deterministic fixtures (`FIXTURE_ACCOUNT_A/B`, `createLargeAccountFixture()` 128c/256w/1,500a, malformed/v99, GOOD & Enka payloads) in `e2e/fixtures/account-fixtures.ts` and tightened `e2e/fixtures/test-helpers.ts`.
  - Verify: `pnpm run lint`, `pnpm run typecheck`.

- [x] Task 12.2 – 12.5: Core Functional & Data Integrity E2E Journeys (`M12.2` – `M12.5`, `DEF-M12-01`, `DEF-M12-02`)
  - Scope: Added specs `21`–`24` covering session restart, `rawStringReadCache`, `ErrorBoundary` chunk retry, GOOD import/quota rollback (`DEF-M12-01` fixed in `src/services/storage-migration.ts`), Armory weapon transfer, Enka 503 fallback, Quick Swap member & weapon persistence, Theater borrow/pin/act swap, Abyss custom cycle, Artifact Stop math & 1,500-artifact inventory, and Pull Advisor 5★/4★ Markov + Cashback (`DEF-M12-02` fixed in `src/components/PullBudgetCard.tsx`).
  - Verify: `src/services/storage-migration.test.ts` (12/12), `e2e/journeys/21`–`24` across 4 browsers.

- [x] Task 12.6 – 12.9: Cross-Feature Recovery, Lifecycle Privacy, Mobile/Keyboard, Review & Closure (`M12.6` – `M12.9`)
  - Scope: Added specs `25`–`27` covering worker crash/timeout fallbacks, Enka 429/503/offline retry, Account A/B conflict/rollback/undo, in-flight Enka Demo abort, `ResetScope` + `Select All` Undo, UID-redacted Diagnostics, mobile workflow (`>=44px`), keyboard Escape/focus restoration, 3-cycle session stability, and Edge `158.0.4370.45` smoke; resolved all independent `code-reviewer` and `test-engineer` findings; published M12 reports and M13 handoff.
  - Verify: `pnpm test` (`64/64` files, `856/856`), `pnpm run audit:data`, `pnpm run verify:ssot`, `pnpm run check:budget`, `pnpm run test:e2e` (`292/292` journey runs across 4 browsers + Chromium perf `8/8`), Edge smoke.


# Task List: M13 — Team-Aware Artifact Optimizer (M13.0 – M13.11)

- [x] Task 13.0: Readiness Audit & Existing System Assessment (`M13.0`)
  - Acceptance: Inspected post-M12 baseline (`6bda71c`), audited artifact/team/combat/simulation systems, verified `typecheck` & `audit:data`, and authored `docs/reports/m13-readiness-report.md`.
  - Verify: `pnpm run typecheck`, `node scripts/audit-game-data.mjs`

- [x] Task 13.1: Optimization Domain Model, Contracts & ADR-012 Gate (`M13.1`)
  - Acceptance: `src/types/team-optimizer.ts`, `SavedTeamPreset` (`src/types/genshin.ts`), `src/types/team-optimizer.test.ts`, and `docs/decisions/0012-m13-team-optimizer-architecture.md` approved before M13.2 begins.
  - Verify: `pnpm vitest run src/types/team-optimizer.test.ts`, `pnpm run typecheck`

- [x] Task 13.2: Character & Team Build Resolver (`M13.2`)
  - Acceptance: `src/data/stat-curves.ts`, `src/engines/artifact-inventory.ts` (deterministic `instanceId`s), and `src/engines/character-build-resolver.ts` resolve Lv.1–90 builds without double-counting and detect slot/weapon/duplicate conflicts.
  - Verify: `pnpm vitest run src/data/stat-curves.test.ts src/engines/artifact-inventory.test.ts src/engines/character-build-resolver.test.ts`

- [x] Task 13.3: Mechanical Effects Registry & Talent Action Map (`M13.3`)
  - Acceptance: `src/data/mechanical-effects.ts`, `src/engines/mechanical-effects-resolver.ts`, and `src/data/talent-action-map.ts` encode structured effects with provenance, confidence, stacking, conditions, and explicit `MECHANICAL_COVERAGE_MATRIX`.
  - Verify: `pnpm vitest run src/data/mechanical-effects.test.ts src/engines/mechanical-effects-resolver.test.ts src/data/talent-action-map.test.ts`

- [x] Task 13.4: Team Combat Evaluator, Energy Flow & GCSim Adapter (`M13.4`)
  - Acceptance: `src/data/combat-formulas.ts`, `src/engines/team-energy-evaluator.ts`, `src/engines/team-combat-evaluator.ts`, and `src/services/gcsim-adapter.ts` compute verified damage, DEF/RES, reaction ownership, buff snapshot/dynamic windows, particle-flow ER, and GCSim config parity.
  - Verify: `pnpm vitest run src/data/combat-formulas.test.ts src/engines/team-energy-evaluator.test.ts src/engines/team-combat-evaluator.test.ts src/services/gcsim-adapter.test.ts`

- [x] Task 13.5: Team-Optimized Dynamic Stat Targets (`M13.5`)
  - Acceptance: `src/engines/team-stat-targets.ts` calculates dynamic `minimumRequirement`, `optimalTarget`, and `diminishingReturnPoint` reacting to teammate energy/ATK/EM/RES buffs while separating unbuffed vs combat-buffed stats.
  - Verify: `pnpm vitest run src/engines/team-stat-targets.test.ts`

- [x] Task 13.6 – 13.7: Joint Artifact Candidate Optimizer & 4 Objectives (`M13.6`, `M13.7`)
  - Acceptance: `src/engines/artifact-candidate-generator.ts`, `src/engines/optimization-objectives.ts` (`Balanced` default $S_B$ + `Max Damage`, `Comfortable`, `Resin Efficiency`), and `src/engines/joint-artifact-optimizer.ts` wired into `solver-worker.ts` & `solver-dispatcher.ts` (`EVALUATE_TEAM_BUILD` + `OPTIMIZE_TEAM_ARTIFACTS` via dynamic `await import(...)`, async `CANCEL`/`PROGRESS`) with 0 artifact duplication, deterministic repeatability, and M9 reliability.
  - Verify: `pnpm vitest run src/engines/artifact-candidate-generator.test.ts src/engines/optimization-objectives.test.ts src/engines/joint-artifact-optimizer.test.ts src/services/solver-dispatcher.test.ts`, `pnpm run build`, `pnpm run check:budget`

- [x] Task 13.8: Team-Wide Resin ROI & Stop-Farming Advisor (`M13.8`)
  - Acceptance: `src/engines/team-resin-roi.ts` reuses `calculateSlotUpgradeProbability` (`artifact-probability.ts`) and evaluates marginal team DPS per 1,000 Resin, shared domain synergies, Strongbox/Elixir/Dust alternatives, guaranteed upgrades, and stop-farming thresholds without presenting RNG expectations as guarantees.
  - Verify: `pnpm vitest run src/engines/artifact-probability.test.ts src/engines/team-resin-roi.test.ts`, `pnpm run lint`

- [x] Task 13.9: Optimizer UI, Saved Teams, Backup Parity & Safe Review/Apply UX (`M13.9`)
  - Acceptance: Saved teams persistence (`storage.ts`, `storage-schemas.ts`, `storage-migration.ts`, `backup.ts`), `team-optimizer-client.ts`, and lazy `TeamOptimizerView.tsx` + `TeamOptimizerApplyModal.tsx` mounted in `ArtifactStopView.tsx` (preserving hook order and refreshing `savedUserArtifacts` + `clearArtifactAnalysisCache()` on apply) with M9 disclosure, beginner/advanced breakdowns, atomic rollback apply, and WCAG 2.2 AA compliance.
  - Verify: `pnpm vitest run src/services/team-optimizer-client.test.ts src/services/storage-schemas.test.ts src/services/account-isolation.test.ts src/components/TeamOptimizerView.test.tsx src/components/ArtifactStopView.test.tsx`, `pnpm run build`, `pnpm run check:budget`

- [x] Task 13.10: Golden Scenarios, Benchmarks & Playwright E2E Verification (`M13.10`)
  - Acceptance: Golden test suite (`src/engines/team-optimizer-golden.test.ts`), accuracy report (`docs/reports/m13-accuracy-and-sim-report.md`), 40/400/1500/3000-artifact benchmarks (`solvers.benchmark.test.ts`), `e2e/journeys/28-team-artifact-optimizer.spec.ts`, and full `pnpm run verify:all` green.
  - Verify: `pnpm run verify:all`

- [x] Task 13.11: Final Integration, Independent Review & Closure (`M13.11`)
  - Acceptance: All Critical/High defects resolved, independent `code-reviewer` + `test-engineer` sign-off, SSOT docs synced, and M13 Closure Report (`docs/reports/m13-completion-report.md`) published.
  - Verify: `pnpm run verify:all`


# Task List: M14 — Product Polish and Controlled Beta (M14.0 – M14.9, M14.12)

- [x] Task 14.0 – 14.1: Readiness Audit, UX Specification & Terminology Glossary (`M14.0`, `M14.1`)
  - Acceptance: Audited post-M13 baseline (`7ff565b`) and published `docs/ux/m14-ux-specification.md` & `docs/ux/m14-terminology-glossary.md` covering Beginner/Intermediate/Advanced personas and 12 core journeys.

- [x] Task 14.2 – 14.3: Design System, UI Primitives, `OBS-M13-02` Nav Fix & URL-Hash Routing (`M14.2`, `M14.3`)
  - Acceptance: Standardized tokens in `src/index.css`, built `src/components/ui/*`, fixed `Navbar` mobile badge DOM order, implemented `src/services/navigation.ts` with `CANONICAL_CHARACTER_IDS` checks + `Best Teams → Optimize Team Artifacts →` CTA, and published `docs/design-system/celestia-design-system.md` & `docs/architecture/navigation-and-ia.md`.

- [x] Task 14.4 – 14.6: Onboarding, Optimizer Polish, Explanations & Glossary Help (`M14.4`, `M14.5`, `M14.6`)
  - Acceptance: Built lazy `OnboardingGuideCard` + `celestia_v2_onboarding_v1` schema registration, reframed single-char `uRV`, added proposed/equipped/applied status states in `TeamOptimizerResultsPanel.tsx`, added `DetailLevelTabs` (`Basic`/`Detailed`/`Advanced`) + `TeamOptimizerExplanationCard` + lazy `HelpGuideModal` while preserving M9 contracts verbatim.

- [x] Task 14.7 – 14.9: Responsive/WCAG Polish, Privacy Controls & Sanitized Beta Feedback (`M14.7`, `M14.8`, `M14.9`)
  - Acceptance: Verified full-page WCAG 2.2 AA & 320px/390px grids, added `Data & Privacy` tab + auto pre-clear snapshot undo in `AccountBackupModal`, built lazy `FeedbackModal` with PII/token/PAT/JWT/path scrubber (`APP_BETA_VERSION = '2.0.0-beta.1'`), published beta & privacy docs, and verified Journey 29 across 4 browsers.

- [x] Task 14.10 Prep & M14.12 Final Review, Regression Verification & Closure (`M14.10`, `M14.12`)
  - Acceptance: Resolved all independent `security-auditor` & `code-reviewer` findings (`4895a28`, `845361b`), verified `92/92` Vitest (`939/939`), `audit:data`, `verify:ssot`, `check:budget`, `73/73` Desktop Chromium functional E2Es, `54/54` mobile cross-browser E2Es, `25/27` + `2/2` Firefox E2Es, and published `docs/reports/m14-final-regression-report.md` & `docs/reports/m14-completion-report.md`. (*External preview deployment & live 5–10 tester cohort execution remain gated on user authorization.*)
