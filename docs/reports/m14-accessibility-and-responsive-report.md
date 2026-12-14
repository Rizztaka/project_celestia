# Project Celestia — M14 Accessibility & Responsive Design Report

- **Date:** 2026-12-13
- **Milestone:** **M14.7 — Accessibility, Mobile & Responsive Polish**
- **Branch:** `m14-product-polish`

---

## 1. Fixes Applied
- **`OBS-M13-02` Mobile Bottom Nav Badge Order (`src/components/Navbar.tsx`):** Reordered mobile tab DOM so `{tab.shortLabel}` (`Roster`) renders before `{ownedCount}` and removed the overriding `aria-label`, eliminating `label-content-name-mismatch` across populated accounts.
- **Data-Heavy Mobile Grids (`src/components/optimizer/TeamOptimizerResultsPanel.tsx`, `src/components/ArtifactStopView.tsx`):** Converted the 5-slot artifact strip from `grid-cols-5` to `grid-cols-2 sm:grid-cols-5`, wrapped the Artifact Stop investment goal pill group, and switched the Metrics Triad from `grid-cols-3` to `grid-cols-1 sm:grid-cols-3` for `320px–390px` viewports.
- **Full-Page Axe Coverage (`e2e/journeys/28-team-artifact-optimizer.spec.ts`):** Removed the `.include('main')` scoping workaround so Axe WCAG 2.2 AA scans the entire page including `Navbar`.

---

## 2. Observed Verification Evidence
- **M14.7 Targeted Chromium Check (`d1b5` era / `1d1998b`):** `pnpm exec playwright test e2e/journeys/10-mobile-viewport.spec.ts e2e/journeys/11-accessibility-wcag.spec.ts e2e/journeys/28-team-artifact-optimizer.spec.ts --project="Desktop Chromium" --project="Mobile Chromium (Pixel 5)"`: **28 passed (58.2s)** (`0` critical/serious Axe violations; `0` horizontal overflow at `320px` and `390x844`).
- **M14.12 Final Cross-Browser Verification (`845361b`):**
  - `Desktop Chromium` (`10-mobile-viewport`, `11-accessibility-wcag`, `28-team-artifact-optimizer`, `29-m14-onboarding-feedback-privacy`): **all passed** (`task-827`) with `0` critical/serious Axe violations and `0` horizontal overflow across `320px`, `393px`, and `390x844` (`task-868` `performance.spec.ts:254` confirmed zero overflow at `320px` & `393px` across all 5 primary views).
  - `Mobile Chromium (Pixel 5)` + `Mobile WebKit (iPhone 13)` (`01, 10, 11, 21, 24, 26, 28, 29`): **54/54 passed (`6.7m`, `task-868`)**, covering every Axe WCAG 2.1/2.2 AA scan across views and modals.
  - `Desktop Firefox` (`10, 11, 28, 29` within `task-868`, `--timeout=90000`): **all passed** with zero critical/serious Axe violations or overflow.
