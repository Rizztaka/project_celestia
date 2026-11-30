# M10 Architecture: Error Handling, Async Lifecycle & Diagnostics

**Milestone:** M10 (Subphases M10.1, M10.5, M10.9)  
**Baseline:** Project Celestia v2.0.0 (`master`, Genshin Impact v7.2)

---

## 1. Purpose
Provide structured, non-crashing failure handling, bounded async request states, and privacy-safe client diagnostics across Celestia's client-side SPA without introducing a backend or modifying M9 recommendation reliability semantics ([ADR-009](../decisions/0004-m9-data-trust-and-recommendation-reliability.md)).

## 2. Error Classification & Normalization (`src/types/errors.ts`, `src/services/error-service.ts`)
- **Typed Error Contract (`AppError`)**: Normalized errors carry `code` (`CelestiaErrorCode`, 23 canonical codes), `category` (`ErrorCategory`: `storage`, `validation`, `import`, `network`, `worker`, `calculation`, `runtime`, `unknown`), `severity` (`info | warning | error | critical`), `recoverable`, `retryable`, user-safe `userMessage`, diagnostic `technicalMessage`, `recoveryHint`, `context`, and `timestamp`.
- **Canonical Conversion**:
  - `normalizeError(err, fallbackCode?, context?)`: Converts thrown JS errors, chunk-load failures (`isChunkLoadError`), aborts (`isAbortError`), `DOMException`, or `CelestiaAppError` into a consistent `AppError`.
  - `mapStorageErrorToAppError(info, context?)`: Bridges `StorageErrorInfo` (`quota_exceeded`, `security_denied`, `storage_unavailable`, `parse_failure`, `unknown`) from `src/services/storage.ts` into the unified error pipeline.

## 3. Global Capture & UI Fault Isolation
- **Global Handlers (`src/services/global-error-handler.ts`, `src/main.tsx`)**: `installGlobalErrorHandlers()` captures unhandled `window.error` and `window.unhandledrejection` events, deduplicates/normalizes them, records sanitized diagnostics, and notifies React subscribers (`subscribeToGlobalErrors()` in `src/App.tsx`).
- **Root Fault Recovery (`src/components/ErrorBoundary.tsx`)**: Classifies lazy chunk errors separately from runtime exceptions, exposes non-destructive **Retry** and **Reload** actions, reports Demo vs. Authentic namespace counts without wiping local data, and can copy/download sanitized diagnostics.
- **Feature-Level Fault Isolation (`src/components/FeatureErrorBoundary.tsx`)**: Wraps individual route tabs and lazy modals (`LazyCharacterDetailModal`, `RosterView`, `PullAdvisorView`, `WeaponConflictModal`, `AccountBackupModal`) so a crash or chunk failure inside one modal or panel does not unseat the rest of the workspace. Lazy dynamic imports (`ArtifactStopView` catalog loader, `App.tsx` armory loader, `createRetryableLazy`) wire `.catch()` retry/error recovery paths.

## 4. Async Lifecycle Management (`src/hooks/useAsyncOperation.ts`, `src/services/http-client.ts`)
- **UI Hook Lifecycle (`useAsyncOperation`)**: Enforces explicit states `idle | loading | success | error | cancelled` with automatic stale-operation superseding, timeout cancellation, and cleanup on unmount via `AbortController`.
- **HTTP Lifecycle (`RequestLifecyclePhase`)**: Models `idle | requesting | validating | success | error | timeout | cancelled`. Cancelled operations terminate cleanly without mutating UI state or triggering failure fallbacks.

## 5. Sanitized Diagnostics Ring Buffer (`src/services/diagnostics.ts`, `src/components/DiagnosticsPanel.tsx`)
- **Bounded In-Memory Ring Buffer**: Stores up to 50 recent `DiagnosticRecord` entries (severity, source `ui | global | worker | storage | import | network | recovery`, sanitized summary, error code, timestamp, truncated context).
- **Mandatory Redaction (`sanitizeDiagnosticString`, `sanitizeDiagnosticUrl`, `sanitizeDiagnosticContext`)**:
  - Strips URL query strings and hash fragments while retaining origin + pathname.
  - Redacts `uid` query parameters, UID key-value pairs, `authorization` / `token` / `bearer` credentials, and 9–10 digit account UID sequences (`[UID-REDACTED]`) before buffering or clipboard/JSON export via `buildSanitizedDiagnosticReport()`.
- **User Inspection Surface**: `DiagnosticsPanel` inside `AccountBackupModal` displays recent sanitized errors/recoveries, active account/schema/storage status (without UID strings), and Copy/Download/Clear controls.
