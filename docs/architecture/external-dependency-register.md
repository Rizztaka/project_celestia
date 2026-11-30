# External Dependency Register & Network Resilience

**Milestone:** M10 (Subphase M10.5)  
**Scope:** Runtime network requests, third-party CDNs, and static asset fallbacks in Celestia v2.0.0.

---

## 1. Runtime External Dependencies

| Dependency | Purpose | Call Path | Failure Handling | Fallback Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Enka Network API** (`https://enka.network/api/uid/{uid}`) | Showcase profile, character builds & constellations sync | `fetchShowcaseFromEnka()` -> `fetchJsonWithResilience()` (`src/services/enka.ts`, `src/services/http-client.ts`) | Bounded 6000ms default timeout (`options.timeoutMs`), `AbortSignal` cancellation, immediate offline short-circuit when `navigator.onLine === false`, 0 retries on 400/401/403/404/424, capped `Retry-After` (`MAX_RETRY_AFTER_MS = 2000ms`) on 429, max 1 retry on transient 5xx/network error | Attempts AllOrigins proxy fallback (`api.allorigins.win`) unless aborted or non-retryable client error; preserves existing local roster/profiles if both fail |
| **AllOrigins Proxy** (`https://api.allorigins.win/raw?url=...`) | CORS fallback when direct browser Enka fetch fails | `fetchShowcaseFromEnka()` fallback branch | Same `fetchJsonWithResilience()` timeouts, `AbortSignal`, and schema validation via `parseEnkaPayload()` | Surfaces actionable error banner/toast without overwriting saved account state |
| **Enka Asset CDN** (`https://enka.network/ui/...`) | Character portrait thumbnails & weapon icons | `ResilientImage` (`src/components/ResilientImage.tsx`) in `PullAdvisorView`, `WeaponConflictModal`, etc. | `onError` handler prevents broken-image chrome and switches once to styled monogram / placeholder badge | Local initials/symbol badge renders cleanly with zero layout jump |
| **Browser Connectivity API** (`navigator.onLine`, `online` / `offline` events) | Offline state detection & UID sync gating | `useOnlineStatus()` (`src/hooks/useOnlineStatus.ts`), `Navbar.tsx`, `http-client.ts` | Subscribes cleanly to `online`/`offline` listeners; `fetchJsonWithResilience()` rejects immediately offline without waiting for network timeouts | Displays offline indicator banner in `Navbar`, disables online UID sync trigger, keeps local team/pull/endgame/artifact tools operational |

## 2. Offline Limitations (Vite SPA Architecture)
- Celestia currently runs as a standard Vite React SPA without a Service Worker precaching unvisited lazy chunks.
- **Unvisited lazy chunks offline**: Navigating offline to a lazy-loaded view whose JS chunk has not yet been cached triggers a chunk-load error caught safely by `ErrorBoundary` / `FeatureErrorBoundary`, showing non-destructive recovery controls without corrupting saved `localStorage` data.
- **Already-loaded views offline**: Roster editing, local `TeamGeneratorView`, cached `PullAdvisorView`, `EndgameView`, `ArtifactStopView`, and `AccountBackupModal` export/restore remain fully usable offline.
