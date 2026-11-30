# M10 Architecture: Web Worker Recovery, Cancellation & Fallback

**Milestone:** M10 (Subphase M10.6)  
**Modules:** `src/workers/solver-worker.ts`, `src/services/solver-dispatcher.ts`, `src/components/TeamGeneratorView.tsx`, `src/components/AbyssDualTeamView.tsx`, `src/components/ImaginariumTheaterView.tsx`

---

## 1. Execution & Health Model (`src/services/solver-dispatcher.ts`)
- **Bounded Timeout (`DEFAULT_WORKER_TIMEOUT_MS = 15000`)**: Every worker dispatch arms a deadline timer. If the worker hangs past the deadline, `terminateBrokenWorker()` terminates the Web Worker instance, clears pending callbacks, and switches to cooldown or main-thread fallback.
- **Recoverable Cooldown (`WORKER_COOLDOWN_MS = 10000`)**: Replaces the earlier permanent `workerFailed` lock. Two consecutive worker failures (`consecutiveFailures >= 2`) activate a temporary 10-second cooldown on main-thread fallback, after which dispatch probes Web Worker execution again. `resetSolverWorkerForRecovery()` and `getSolverWorkerHealth()` (`mode: 'worker' | 'cooldown_fallback' | 'no_worker'`) expose deterministic recovery & diagnostic state.
- **Main-Thread Fallback Parity**: When workers are unavailable or in cooldown (and the request was not cancelled), `dispatchSolveAbyss()`, `dispatchGenerateBestTeams()`, and `dispatchAutoDraftTheater()` fall back cleanly to synchronous engine execution with resolved UTC `evaluatedAt` context.

## 2. Cancellation & Stale-Result Rejection
- **Explicit Cancellation (`AbortSignal`)**: Each dispatch accepts `SolverDispatchOptions` (`{ signal, timeoutMs }`). Aborting a request sends `{ type: 'CANCEL', id }` to `solver-worker.ts` and rejects immediately with `AbortError` **without** invoking main-thread fallback.
- **Input Versioning (`latestVersionByType`, `inputVersion`)**: `solver-dispatcher.ts` tags each request per solver type with a monotonic `inputVersion`, and `solver-worker.ts` validates the incoming message envelope and echoes `inputVersion`. Any delayed completion matching an older `inputVersion` is discarded instead of overwriting newer UI state.
- **View Wiring**: `TeamGeneratorView`, `AbyssDualTeamView`, and `ImaginariumTheaterView` manage `AbortController` lifetimes across rapid input changes and component unmounts, suppressing expected `AbortError` noise while routing real computation errors into recoverable UI error banners with Retry actions.

## 3. Lazy Budget Preservation
- `solver-dispatcher.ts` keeps heavy data/evaluator modules out of its chunk (`check:budget` verified).
