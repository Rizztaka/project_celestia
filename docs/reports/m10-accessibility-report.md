# M10 Accessibility Verification Report (WCAG 2.1 / 2.2 AA)

**Milestone:** M10 (Subphase M10.8)  
**Test Suite:** `e2e/journeys/11-accessibility-wcag.spec.ts` + reliability surface Axe audits (`14`–`19`)  
**Browsers Covered:** `Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, `Mobile WebKit (iPhone 13)`

---

## 1. Accessibility Hardening Implemented in M10.8
1. **`InfoTooltip` Click/Focus Race, Escape & Mobile Target (`src/components/InfoTooltip.tsx`)**:
   - Eliminated pointer-down + focus double-toggle race via `pointerInitiatedFocusRef`.
   - Enforced `44x44px` minimum mobile hit-area wrapping while preserving visual compact alignment.
   - Added `useLayoutEffect` horizontal viewport clamping so tooltips never clip off narrow mobile screens.
   - Bound `Escape` dismissal cleanly returning focus to the trigger button.
2. **Nested Modal Focus Trap & Stack Restoration (`src/hooks/useModalAccessibility.ts`)**:
   - Introduced a module-level active modal stack (`modalStack`) so nested dialogs (e.g., sub-modals opened above `CharacterDetailModal` or `AccountBackupModal`) route `Escape` and `Tab` focus cycling strictly to the topmost open dialog and restore `document.body.style.overflow` only when the outermost dialog closes.
3. **Interactive Controls Outside `role="status"` / `role="alert"` (`src/App.tsx`, `src/components/CharacterDetailModal.tsx`, `TeamGeneratorView.tsx`, `ImaginariumTheaterView.tsx`)**:
   - Moved dismiss buttons out of live-region containers (`Notification` toast in `App.tsx`, weapon-update notice in `CharacterDetailModal.tsx`) into sibling action wrappers so screen reader live announcements never trap or swallow interactive buttons.
4. **WCAG 2.5.3 Label in Name (`src/services/reliability-presentation.ts`, `Navbar.tsx`, `CharacterCard.tsx`, `ArtifactSlotCard.tsx`, `ImaginariumTheaterView.tsx`)**:
   - Fixed `label-content-name-mismatch` detected by `@axe-core/playwright` on `RecommendationReliabilityBadge` triggers via `buildTriggerAriaLabel()` (`${badgeLabel} ${actionabilityLabel} — Reliability. Toggle reliability details.`).
   - Replaced overriding `aria-label` strings that omitted child text on navigation/card triggers (`Navbar` logo/Demo/Armory, `CharacterCard`, `ArtifactSlotCard`, and `ImaginariumTheaterView`) with `.sr-only` context spans so computed accessible names naturally preserve all visible text across breakpoints.

## 2. Expanded WCAG 2.2 AA Audit Coverage
`e2e/journeys/11-accessibility-wcag.spec.ts` covers **11 end-to-end accessibility checks** under full WCAG 2.0/2.1/2.2 AA tags (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) on primary views and modals:
- Skip-to-content keyboard landmark navigation and `prefers-reduced-motion` compliance.
- Primary tabs: Best Teams (`TeamGeneratorView`), Pull Advisor (`PullAdvisorView`), Endgame Helper (`EndgameView`), Artifact Stop (`ArtifactStopView`), My Roster (`RosterView`).
- Interactive modals: `GachaAssumptionsModal`, `AccountBackupModal`, `WeaponConflictModal`, `CharacterDetailModal`, Reset Dialog, `GoodImportExportModal`, `PullDistributionModal`, Artifact 5-Slot Editor.
- Narrow `320px` mobile viewport zero horizontal overflow verification.
