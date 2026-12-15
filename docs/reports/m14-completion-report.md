# Project Celestia — Milestone 14 Closure Report (`M14: Product Polish and Controlled Beta`)

## 1. Final Branch and Commit
- **Repository:** `D:\Genshin Personal\project-celestia`
- **Branch:** `m14-product-polish` (branched from `master` @ `7ff565b`)
- **Final Verified Code Commit:** `845361b` (`fix(m14): preserve scoped-reset auto-snapshot and post-apply Rollback Last Apply visibility`)
- **Closure Docs Commit:** Applied atop `845361b` with no subsequent application source changes.

## 2. M14 Scope Completed
- **Completed in Repository (`M14.0`–`M14.10` Repo Prep + `M14.12` Review & Closure):**
  - `M14.0` Readiness Audit & Product Inventory (`7ff565b` baseline, including M13 audit & `OBS-M13-02` / `OBS-M13-03` tracking).
  - `M14.1` UX Specification, 3 Primary Personas (Beginner / Intermediate / Advanced), 12 User Journeys & Information Hierarchy (`docs/ux/m14-ux-specification.md`, `docs/ux/m14-terminology-glossary.md`).
  - `M14.2` Centralized Design Tokens (`src/index.css`), 5 Shared UI Primitives (`src/components/ui/*`), `Navbar` mobile accessibility fix (`OBS-M13-02`), and Design System docs (`docs/design-system/celestia-design-system.md`).
  - `M14.3` URL-Hash Routing & Deep Links (`src/services/navigation.ts`), Contextual Team Generator → Team Optimizer handoff, and IA docs (`docs/architecture/navigation-and-ia.md`).
  - `M14.4` Non-Blocking Welcome & Setup Checklist (`src/services/onboarding.ts`, `src/components/OnboardingGuideCard.tsx`), UID Sync vs GOOD clarity, and schema registration (`celestia_v2_onboarding_v1`).
  - `M14.5` Feature Workflow Polish (`ArtifactStopView` single-character uRV reframing + Optimizer CTA, `TeamOptimizerResultsPanel` proposed-vs-equipped/applied distinction, `PullAdvisorView` `PageHeader` standardization, `TeamOptimizerView` rollback/state sync fixes).
  - `M14.6` Recommendation Transparency & Progressive Disclosure (`src/components/ui/DetailLevelTabs.tsx`, `src/components/optimizer/TeamOptimizerExplanationCard.tsx`, `src/data/glossary-terms.ts`, `src/components/TermTooltip.tsx`, `src/components/HelpGuideModal.tsx`).
  - `M14.7` Accessibility, Mobile & Responsive Polish (`Navbar`, `TeamOptimizerResultsPanel`, `ArtifactStopView`, `FeedbackModal` keyboard region, full-page Axe coverage, `docs/reports/m14-accessibility-and-responsive-report.md`).
  - `M14.8` Privacy, Account & Data Controls (`Data & Privacy` tab in `AccountBackupModal`, pre-clear safety snapshots + undo for destructive scoped resets, `docs/architecture/privacy-and-data-policy.md`).
  - `M14.9` Sanitized Beta Feedback & Diagnostics (`src/services/diagnostics.ts` `buildSafeFeedbackReport` + PII/token/path scrubber, `src/components/FeedbackModal.tsx`, `docs/beta/beta-guide.md`, `docs/beta/release-and-rollback-runbook.md`, `e2e/journeys/29-m14-onboarding-feedback-privacy.spec.ts`).
  - `M14.10` Beta Pre-Launch Checklists & Cohort Runbooks (`docs/beta/pre-launch-checklist.md`, `docs/beta/tester-cohort-and-monitoring.md`).
- **Deferred Pending User Approval (`M14.10` Live Launch & `M14.11` Live Cohort Iteration):** External deployment promotion, inviting external testers, and running M14.11 live-feedback iterations cannot run autonomously without external hosting authorization.

## 3. Product Assessment Findings (`M14.0` Baseline)
- Post-M13 technical capabilities were strong (128 chars / 256 weapons / 64 sets / M13 4-character Team Optimizer), but key product gaps existed:
  1. No shared UI primitives or design tokens outside ad-hoc Tailwind hex classes.
  2. No URL-hash deep routing or direct CTA from `Best Teams` to the `Team-Aware Artifact Optimizer`.
  3. Empty-state onboarding offered only a silent banner and ambiguous `UID Sync` vs `GOOD JSON` expectations.
  4. `ArtifactStopView`'s isolated single-character Roll Value risked contradicting M13 team-aware priorities, and proposed optimizer allocations lacked an explicit status barrier distinguishing simulated proposals from applied inventory changes.
  5. M13 output exposed dense telemetry without Basic / Detailed / Advanced progressive disclosure or inline glossary definitions.
  6. Pre-existing `OBS-M13-02` (`Navbar` mobile badge `label-content-name-mismatch`) and narrow-mobile (`grid-cols-5` / `grid-cols-3`) layout density issues existed.

## 4. UX Improvements (`M14.1`)
- Defined three progressive-disclosure personas (`Beginner`, `Intermediate`, `Advanced`) and mapped all 12 core journeys in `docs/ux/m14-ux-specification.md`.
- Kept advanced combat telemetry (`Buff Uptimes`, `Reaction Breakdown`, `gcsim` export) accessible in one click without overwhelming initial scans.

## 5. Design-System Changes (`M14.2`)
- Standardized semantic CSS custom properties in `src/index.css` (`--bg-primary`, `--bg-inset`, `--bg-surface`, `--bg-surface-elevated`, accent, status, focus ring, and radius tokens).
- Created reusable primitives (`PageHeader`, `SectionCard`, `EmptyState`, `StatusBadge`, `DetailLevelTabs`) in `src/components/ui/` without barrel imports to preserve Vite tree-shaking and M11 landing budgets, documented in `docs/design-system/celestia-design-system.md`.

## 6. Navigation and Information Architecture (`M14.3`)
- Added validated hash routing (`#teams`, `#pull`, `#endgame`, `#artifacts`, `#artifacts?sub=encyclopedia`, `#team-optimizer`, `#team-optimizer?team=...`, `#roster`, `#account`) in `src/services/navigation.ts` using `CANONICAL_CHARACTER_IDS` allowlist checks.
- Added `"Optimize Team Artifacts →"` directly on generated 4-character teams in `TeamGeneratorView.tsx` to preload teams into `TeamOptimizerView`.

## 7. Onboarding Implementation (`M14.4`)
- Implemented optional non-blocking `OnboardingGuideCard` (lazy-loaded on `/` when owned count `< 4`, never shown in Demo Mode, reopenable anytime via `"Getting Started"` footer link) with an informational 4-step checklist persisted in `celestia_v2_onboarding_v1`.
- Registered `celestia_v2_onboarding_v1` in `storage-migration.ts`, `storage-schemas.ts` (21 total keys), and `storage.ts` (`all_namespaces` reset).

## 8. Feature Usability Improvements (`M14.5`)
- Reframed `ArtifactStopView`'s standalone RV card as `Single-Character Stat Heuristic (uRV)` paired with `Open 4-Char Team Optimizer →` (while retaining `Build Score: XX/100` for clarity & Journey 24 compatibility).
- Added explicit `Simulated Proposal — Not Yet Applied to Inventory` / `Matches Currently Equipped Gear` / `Applied to Saved Inventory` state banners in `TeamOptimizerResultsPanel.tsx`, and preserved `Rollback Last Apply` visibility + updated baseline metrics after confirmation.
- Standardized `PullAdvisorView` header using `PageHeader`.

## 9. Recommendation Transparency Improvements (`M14.6`)
- Added `DetailLevelTabs` (`Basic`, `Detailed` default, `Advanced`) and `TeamOptimizerExplanationCard` (`Why this team configuration?`, `Energy & Rotation Diagnosis`, `Key Stat & Set Trade-offs`, `Resin & Farming Context`).
- Created `src/data/glossary-terms.ts`, `TermTooltip`, and lazy `HelpGuideModal` (`"Help & Glossary"` footer access) while keeping all M9/M10 reliability badges, banners, and unattested dependency warnings verbatim.

## 10. Accessibility and Mobile Results (`M14.7`)
- Fixed `OBS-M13-02` in `Navbar.tsx`, converted dense artifact/metric grids (`TeamOptimizerResultsPanel`, `ArtifactStopView`) to mobile-safe breakpoints, added keyboard `tabIndex={0}` focus regions to scrollable panels in `HelpGuideModal` & `FeedbackModal`, and enabled full-page Axe scanning in Journey 28.
- Verified `0` critical/serious Axe violations and `0` horizontal overflow (`320px`, `390px`, `393px`) across `Desktop Chromium`, `Mobile Chromium (Pixel 5)`, `Mobile WebKit (iPhone 13)`, and `Desktop Firefox` (`docs/reports/m14-accessibility-and-responsive-report.md`).

## 11. Privacy and Account Experience (`M14.8`)
- Added `Data & Privacy` tab inside `AccountBackupModal.tsx` (accessible directly via `"Privacy & Data"` footer button) summarizing 100% `localStorage` isolation, `Enka`/`AllOrigins` non-destructive showcase merge, and rollback keys.
- Added automatic `celestia_backup_pre_restore` safety snapshot + inline `Undo Last Clear / Restore` control before destructive scoped resets (`Clear Roster & Items`, `Reset Preferences Only`), and published `docs/architecture/privacy-and-data-policy.md`.

## 12. Feedback and Diagnostics (`M14.9`)
- Extended `src/services/diagnostics.ts` (`APP_BETA_VERSION = '2.0.0-beta.1'`) with `sanitizeFreeTextForFeedback` and `buildSafeFeedbackReport`, scrubbing standalone 9–10 digit UIDs, Enka URLs/userinfo, Bearer/Basic auth headers, GitHub PATs, JWTs, cookie/secret KV pairs, and local filesystem paths (`[REDACTED]`).
- Built lazy `FeedbackModal.tsx` with 6 structured categories, live sanitized Markdown preview, redacted JSON download, clipboard copy, and encoded-length-capped GitHub Issue draft link (with scrubbed `sanitizedSummary` in `?title=`), verified end-to-end by Journey 29 (`e2e/journeys/29-m14-onboarding-feedback-privacy.spec.ts`).

## 13. Beta Release Details (`M14.10` Readiness Package)
- **Version:** `celestia@2.0.0` (`2.0.0-beta.1` diagnostic identifier), targeting `7.2` game baseline.
- **Prepared Documentation:** `docs/beta/beta-guide.md`, `docs/beta/release-and-rollback-runbook.md`, `docs/beta/pre-launch-checklist.md`, and `docs/beta/tester-cohort-and-monitoring.md` (zero-cost static hosting + zero external telemetry model preserved).

## 14. Beta Participation and Feedback (`M14.10` / `M14.11` Gate Status)
- **Status:** **Not yet launched externally (Pending User Approval).** Cohort protocol targets internal smoke verification followed by 5–10 invited testers using opt-in sanitized feedback reports.

## 15. Defects Discovered and Resolved During M14 Verification
1. **Unscoped `summary` in Feedback GitHub `?title=` URL** (Security Audit High) → Scrubbed via `report.sanitizedSummary` + URI length cap (`4895a28`).
2. **Scrubber gaps (PATs, JWTs, cookies, Basic auth, URL userinfo, local file paths)** (Security Audit Medium) → Expanded `diagnostics.ts` regexes and applied `sanitizeDiagnosticString` unification (`4895a28`).
3. **Destructive scoped reset lacked undo snapshot** (Security Audit Medium) → Auto-captures `celestia_backup_pre_restore` + exposes `Undo Last Clear / Restore` while preserving 1-click Journey 26 E2E behavior (`845361b`).
4. **TeamGeneratorView expanded mechanics drawer flex-column glitch on `sm+`** (Code Review Important) → Wrapped only button row in flex (`4895a28`).
5. **TeamOptimizerView post-apply state / `Rollback Last Apply` disappearance / stale `initialTeamIds` / rollback cleanup** (Code Review Important + Journey 28 E2E catch) → Tracked `appliedSolutionId`, preserved `Rollback Last Apply`, refreshed `baselineEval`, cleared stale results on team switch, and cleaned `OPTIMIZER_APPLY_BACKUP_KEY` on rollback (`4895a28`, `845361b`).
6. **`App.tsx` `#artifacts` subtab reversion, double hash navigation, and reset onboarding sync** → Fixed via `prevInitialSubTabRef` in `ArtifactStopView`, single-call `navigateToRoute`, and `loadOnboardingState()` on reset (`4895a28`).
7. **`ArtifactStopView` `Build Score:` E2E label compatibility** → Restored `Build Score: XX/100` alongside `Single-Character Stat Heuristic (uRV)` (`d627658`).
8. **`FeedbackModal` `<pre>` keyboard scroll (`scrollable-region-focusable`)** → Added `tabIndex={0}` + `role="region"` (`dcee66a`).
9. **`good-import-commit.test.ts` unmocked third `fetch` hitting live Enka proxy** → Isolated `fetch` mock across retries + proxy (`b96f4a0`).

## 16. Remaining Limitations
- **Landing Graph Margin:** Default `/` Landing Graph sits at `856.40 KB raw / 199.97 KB gzip` against the `860 KB raw` M11 cap (`3.60 KB` raw margin remaining). Keep future additions lazy-loaded.
- **Firefox SWGL Continuous-Run Slowness (`OBS-M13-03`):** `Desktop Firefox` passed `25/27` continuously on Windows SWGL and `2/2` standalone on retried `21`/`26`.
- **Windows Multi-Fork Vitest Startup Contention:** Unconstrained `pnpm test` (`vitest run`) spawns 92 isolated workers concurrently on Windows (`~13.5s` module import per fork), saturating solver wall-clock timeouts; `--maxWorkers=2` passes `92/92` files (`939/939` tests) deterministically in `144.88s`, and `quality-gate.yml` runs clean Ubuntu Linux CI verification.
- **Idle-Host Performance Gate Verified (`task-944`):** `e2e/performance.spec.ts` passed **8/8** on an idle host (`coldLongTasks=0 | warmLongTasks=0`, `LCP=1132ms`, `CLS=0.0205`, `Heap 14.5MB -> 14.5MB`), clearing the contended run anomaly from foreground `Cyberpunk2077` load.
- **Pre-existing ESLint Warnings:** `22` pre-existing warnings remain in M4–M8 files (`0` errors, `0` warnings in M14 files).
- **Inherited M9/M13 Data Limits:** M13 mechanical modeling covers supported curated teams and explicitly flags unsupported mechanics and `Single-Character Stat Heuristic (uRV)` non-actionability via M9 reliability contracts.

## 17. Independent Review Outcome
- Both `security-auditor` and `code-reviewer` subagents audited the complete post-M13 diff (`d627658` vs `7ff565b`). Every Critical/High/Important/Medium finding was fixed (`4895a28`, `845361b`) and re-verified by automated unit and E2E regression runs (`docs/reports/m14-final-regression-report.md`).

## 18. Deployment Status
- Production bundle (`dist/`) built and verified locally on `845361b` with passing M11 lazy-isolation budgets and `8/8` idle-host `performance.spec.ts` (`task-944`). Advancing PR/CI (`quality-gate.yml`), Vercel Preview/Production deployment (`projectcelestia.vercel.app`), and internal live verification under explicit user authorization (`dpl_2Y47ajWX6hFKtoDVqQ6wcFRw4tYK` retained as M13 rollback target).

## 19. Recommended Next Product Direction
1. Validate GitHub Actions `quality-gate.yml` on `m14-product-polish`, promote via PR to `master` -> Vercel Production (`projectcelestia.vercel.app`), and run internal live beta smoke verification (`M14.10`).
2. Invite 5–10 beta testers with `docs/beta/beta-guide.md` and run **M14.11** defect triage using `FeedbackModal` sanitized reports before planning any M15+ scope (e.g., expanded mechanical coverage or landing-bundle splitting below `830 KB`).
