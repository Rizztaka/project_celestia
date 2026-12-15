# Project Celestia — Current Handoff (Post-M14 Beta-Ready State)

- **Date:** 2026-12-14
- **Active Branch:** `m14-product-polish` (branched from `master` @ `7ff565b`)
- **App / Game Baseline:** `celestia@2.0.0` (`2.0.0-beta.1`) · Game Data Version `7.2` (`src/data/game-version.ts`)
- **Completed Scope:** M0 – M13 (`M13.0 – M13.11`) + **M14 Product Polish & Beta Readiness (`M14.0 – M14.9, M14.12`)**
- **Human-Gated Operations:** **M14.10 Live Preview/Beta Deployment & M14.11 External 5–10 Tester Cohort Iteration**

---

## 1. What M14 Delivered (Preserving M9, M10, M11, M12 & M13 Guarantees)

1. **UX, Terminology & Design System (`M14.1`, `M14.2`)**:
   - Authored [m14-ux-specification.md](../ux/m14-ux-specification.md), [m14-terminology-glossary.md](../ux/m14-terminology-glossary.md), and [celestia-design-system.md](../design-system/celestia-design-system.md).
   - Centralized semantic CSS tokens in [src/index.css](../../src/index.css), built reusable primitives under `src/components/ui/` (`PageHeader`, `SectionCard`, `EmptyState`, `StatusBadge`, `DetailLevelTabs`), standardized `PullAdvisorView` header, and fixed `OBS-M13-02` mobile `Navbar` badge accessible naming.
2. **Information Architecture, Hash Routing & Onboarding (`M14.3`, `M14.4`)**:
   - Built allowlisted URL-hash routing (`#teams`, `#pull`, `#endgame`, `#artifacts`, `#team-optimizer?team=...`, `#roster`, `#account`) in [src/services/navigation.ts](../../src/services/navigation.ts) plus direct `"Optimize Team Artifacts →"` handoff from [TeamGeneratorView.tsx](../../src/components/TeamGeneratorView.tsx) and [navigation-and-ia.md](../architecture/navigation-and-ia.md).
   - Added non-blocking lazy [OnboardingGuideCard.tsx](../../src/components/OnboardingGuideCard.tsx) + persistent state `celestia_v2_onboarding_v1` in [src/services/onboarding.ts](../../src/services/onboarding.ts), registered across `storage-schemas.ts` (21 keys), `storage-migration.ts`, and `storage.ts`.
3. **Optimizer Polish, Explanations & Recommendation Transparency (`M14.5`, `M14.6`)**:
   - Clarified single-character `Single-Character Stat Heuristic (uRV)` vs 4-character Team Optimization in [ArtifactStopView.tsx](../../src/components/ArtifactStopView.tsx) (keeping `Build Score: XX/100` compatibility).
   - Added explicit status differentiation (`Simulated Proposal — Not Yet Applied to Inventory`, `Matches Currently Equipped Gear`, and `Applied to Saved Inventory` with live baseline refresh & preserved rollback) in [TeamOptimizerView.tsx](../../src/components/TeamOptimizerView.tsx) and [TeamOptimizerResultsPanel.tsx](../../src/components/optimizer/TeamOptimizerResultsPanel.tsx).
   - Added `Basic` / `Detailed` / `Advanced` progressive disclosure (`DetailLevelTabs`), [TeamOptimizerExplanationCard.tsx](../../src/components/optimizer/TeamOptimizerExplanationCard.tsx), inline glossary terms ([src/data/glossary-terms.ts](../../src/data/glossary-terms.ts), [TermTooltip.tsx](../../src/components/TermTooltip.tsx)), and lazy [HelpGuideModal.tsx](../../src/components/HelpGuideModal.tsx) with all M9 reliability contracts preserved verbatim.
4. **Responsive/WCAG Polish, Privacy Controls & Sanitized Beta Feedback (`M14.7`–`M14.9`)**:
   - Converted narrow-mobile grids (`grid-cols-2 sm:grid-cols-5`, `grid-cols-1 sm:grid-cols-3`), enabled full-page Axe WCAG 2.2 AA scans, added `Data & Privacy` tab and automatic `celestia_backup_pre_restore` snapshots before destructive scoped resets in [AccountBackupModal.tsx](../../src/components/AccountBackupModal.tsx), and documented data flows in [privacy-and-data-policy.md](../architecture/privacy-and-data-policy.md).
   - Added PII/token/PAT/JWT/cookie/path scrubbing (`buildSafeFeedbackReport`, `APP_BETA_VERSION = '2.0.0-beta.1'`) in [src/services/diagnostics.ts](../../src/services/diagnostics.ts), lazy [FeedbackModal.tsx](../../src/components/FeedbackModal.tsx), and Journey 29 (`e2e/journeys/29-m14-onboarding-feedback-privacy.spec.ts`).
5. **Verification, Beta Docs & Closure (`M14.10` Prep, `M14.12`)**:
   - Authored [beta-guide.md](../beta/beta-guide.md), [release-and-rollback-runbook.md](../beta/release-and-rollback-runbook.md), [pre-launch-checklist.md](../beta/pre-launch-checklist.md), [tester-cohort-and-monitoring.md](../beta/tester-cohort-and-monitoring.md), [m14-accessibility-and-responsive-report.md](../reports/m14-accessibility-and-responsive-report.md), [m14-final-regression-report.md](../reports/m14-final-regression-report.md), and [m14-completion-report.md](../reports/m14-completion-report.md).

---

## 2. Next Operations (M14.10 Controlled Beta Release)
1. Verified `e2e/performance.spec.ts` `8/8` on an idle host (`coldLongTasks=0 | warmLongTasks=0`, `LCP=1132ms`, `CLS=0.0205`, `Heap 14.5MB -> 14.5MB`).
2. Run GitHub Actions `quality-gate.yml` on PR `m14-product-polish -> master`, verify Vercel Preview, merge to `master`, verify live `projectcelestia.vercel.app` beta build (`dpl_2Y47ajWX6hFKtoDVqQ6wcFRw4tYK` preserved as M13 rollback target), and distribute `beta-guide.md` + release notes to the initial 5–10 tester cohort per [pre-launch-checklist.md](../beta/pre-launch-checklist.md) and [release-and-rollback-runbook.md](../beta/release-and-rollback-runbook.md).
