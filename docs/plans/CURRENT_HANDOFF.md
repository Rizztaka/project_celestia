# Project Celestia — Current Handoff (Phase 1: Truth & Headroom)

- **Date:** 2026-12-23
- **Active Branch:** `phase1-truth-and-headroom` (branched from `master` @ `05fd8a4`, which already contains `m14-product-polish`)
- **App / Game Baseline:** `celestia@2.0.0` (`2.0.0-beta.1`) · Game Data Version `7.2` (`src/data/game-version.ts`; **Version 7.3 went live 2026-12-16 — rollover paused pending verified schedules/stats below**)
- **Completed Scope:** M0 – M13 (`M13.0 – M13.11`) + M14 Product Polish (`m14-product-polish` @ `05fd8a4` merged into `master`) + **Phase 1 ("Truth & Headroom")**
- **Human-Gated Operations:** M14.10 Live Preview/Beta Deployment, M14.11 External 5–10 Tester Cohort Iteration, **Version 7.3 data confirmation** (before rollover commit), and **Phase 2 (Opt-in Enka Showcase Gear Enrichment)**

---

## 1. What M14 Delivered (Already on `master` @ `05fd8a4`)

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

## 2. Windows Vitest Guidance
- To avoid worker-pool contention on Windows hosts, run `pnpm run test:win` (`vitest run --maxWorkers=2`).

## 3. Version 7.3 Freshness Status (2026-12-23)
- **Live Status:** Genshin Impact Version 7.3 (*"The World She Loves"*) launched **2026-12-16** (ending v7.2 on 2026-12-15/16).
- **Rollover Deferred (M9 No-Fabrication Policy):** Phase 1/2 banner windows & Imaginarium Theater cast/elements are publicly listed, **but** exact Spiral Abyss Floor 12 enemy HP & 8-element `baseRes` tables, Theater Acts 3/6/8/10 bosses (launches 2027-01-01), Danica verified Lv.90 stats, Lv.1–15 talent scaling parameter arrays, C1–C6 kits, Enka icon filenames, and verified official HoYoverse article URLs require canonical confirmation before committing a v7.3 rollover per [version-update-playbook.md](../checklists/version-update-playbook.md).

## 4. Next Operations
1. Review and merge `phase1-truth-and-headroom -> master` once all verification gates pass.
2. Confirm canonical Version 7.3 data sources for the dedicated v7.3 rollover commit.
3. Proceed to **Phase 2: Opt-in Enka Showcase Gear Enrichment**.
4. Keep M14.10 beta deployment & `dpl_2Y47ajWX6hFKtoDVqQ6wcFRw4tYK` rollback target ready.
