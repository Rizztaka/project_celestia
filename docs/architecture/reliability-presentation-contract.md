# M10 Architecture: Recommendation Reliability Presentation Hardening

**Milestone:** M10 (Subphase M10.7)  
**Boundary Guarantee:** M9's policy engine (`src/services/recommendation-reliability.ts`) and provenance authority ([ADR-009](../decisions/0004-m9-data-trust-and-recommendation-reliability.md)) remain **completely unmodified**. All M10 changes are pure presentation, context-threading, and UI state fixes.

---

## 1. Preserved M9 Architecture
- `src/services/recommendation-reliability.ts` remains the sole Single Source of Truth for recommendation trustworthiness (`evaluateRecommendationReliability()`, `evaluateDatasetFreshness()`, `resolveScheduleTemporalState()`).
- `src/services/reliability-presentation.ts` strictly formats M9 envelopes via 7-predicate provenance matching into `RecommendationReliabilityBadge`, `RecommendationReliabilityBanner`, and `ReliabilityDetailsPanel`.

## 2. M10 Presentation Corrections
1. **Honest Unsupported & Sandbox Empty States (`DEF-09`)**:
   - `TeamGeneratorView.tsx` and `ImaginariumTheaterView.tsx` previously rendered misleading generic copy ("No eligible teams / No matching schedules") even when M9 marked a result `unsupported` or live-actionability blocked. Both views now surface honest explanatory guidance reflecting unsupported data/roster/schedule conditions, keeping interactive action buttons strictly outside `role="status"` / `role="alert"` regions.
2. **Synchronized Evaluation Clock (`DEF-10`)**:
   - `App.tsx` passes an explicit session `evaluatedAt` UTC date down through `TeamGeneratorView`, `PullAdvisorView`, `GachaAssumptionsModal` (`DataFreshnessBadge` `referenceDate`), `EndgameView`, `ArtifactStopView`, `RosterView`, `LazyCharacterDetailModal`, and `CharacterDetailModal` so displayed freshness timestamps and M9 badge statuses stay synchronized under both real and pinned test clocks.
3. **Deterministic Banner Selection Fallback (`DEF-11`)**:
   - `selectDefaultBannerSelection()` in `src/services/reliability-presentation.ts` deterministically selects: (1) active live banner -> (2) earliest upcoming banner -> (3) most recent historical banner -> (4) first phase or `'sandbox'` fallback, without hardcoded banner IDs. `PullAdvisorView.tsx` surfaces a clear archive-fallback notice when only historical banners remain relative to the evaluation date.
4. **WCAG 2.5.3 Label-in-Name Alignment (`buildTriggerAriaLabel`)**:
   - `buildTriggerAriaLabel()` formats `${badgeLabel} ${actionabilityLabel} — Reliability. Toggle reliability details.` so the visible badge text appears verbatim at the start of the accessible button name (`aria-label`) while preserving `Toggle reliability details.` semantics.
