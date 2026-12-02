# Project Celestia — M11 Final Performance Report (M11.9)

**Date:** 2026-12-02  
**Milestone:** M11 (Subphases M11.0 – M11.9)  
**Target Baseline:** Project Celestia v2.0.0 (`master`, Genshin Impact v7.2)  
**Budget Specification:** [performance-budgets.md](../architecture/performance-budgets.md)

---

## 1. Before-and-After Bundle & Transitive Graph Comparison (`pnpm run check:budget`)

All measurements taken directly from `pnpm run build` (`vite v6.4.6`) + `node scripts/check-bundle-size.mjs` (`task-1651`).

| Artifact / Transitive Graph | M11.0 Baseline | M11.9 Final Measured | Budget Ceiling (M11.9 Gate) | Improvement / Status |
| :--- | :--- | :--- | :--- | :--- |
| **HTML Initial Shell (6 files)** | `~1,888 KB` raw (w/ preloads) | `458.71 KB` raw / `120.97 KB` gz | `<= 135 KB` gz | **Pass** (zero data preloads) |
| **Default `/` Landing Graph (18 files)** | `~1,999.94 KB` raw | **`831.85 KB` raw / `194.29 KB` gz** | `<= 860 KB` raw / `<= 220 KB` gz | **-58.4% raw / Pass** |
| **Worker Transitive Graph (5 files)** | `~1,525.04 KB` raw | **`452.03 KB` raw / `99.40 KB` gz** | `<= 480 KB` raw / `<= 105 KB` gz | **-70.4% raw / Pass** |
| Entry JS (`index-*.js`) | `50.63 KB` raw / `15.03 KB` gz | `51.70 KB` raw / `15.23 KB` gz | `<= 110 KB` raw / `<= 35 KB` gz | **Pass** |
| Entry CSS (`index-*.css`) | `111.38 KB` raw / `16.57 KB` gz | `112.67 KB` raw / `16.76 KB` gz | `<= 115 KB` raw / `<= 22 KB` gz | **Pass** |
| `solver-dispatcher-*.js` | `< 20 KB` raw | `7.21 KB` raw | `<= 20 KB` raw | **Pass** (worker-first) |
| `core-characters-*.js` | N/A (`837.56 KB` full) | `147.51 KB` raw / `23.40 KB` gz | `<= 230 KB` raw / `<= 70 KB` gz | **-82.4% vs SSOT / Pass** |
| `core-weapons-*.js` | N/A (`455.38 KB` full) | `71.17 KB` raw / `8.57 KB` gz | `<= 110 KB` raw / `<= 30 KB` gz | **-84.4% vs SSOT / Pass** |
| Deferred `genshin-characters-*.js` | Loaded on `/` & Worker | `837.57 KB` raw / `202.59 KB` gz (Lazy modal only) | Excluded from landing & worker | **100% Isolated** |
| Deferred `genshin-artifacts-master-*.js` | Lazy Encyclopedia tab | `104.60 KB` raw / `24.67 KB` gz | Excluded from landing & worker | **100% Isolated** |

---

## 2. Playwright Multi-Browser Performance Matrix (`e2e/performance.spec.ts`)

Executed against `vite preview` with `workers: 1` (`task-1651` exit code `0`: **24 passed, 8 skipped** — the 8 skipped tests are Chromium-only CDP throttling and `performance.memory` JS-heap tests skipped on Firefox/WebKit).

### A. Cross-Browser Core Flows
| Browser Project | Slow 4G Shell (Empty) | Slow 4G FCP | 5-Tab Switch Cold LT / Warm LT | 128-Card Filter | 320px & 393px Overflow |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Desktop Chromium** | `427 ms` | `420 ms` | `cold=0` / `warm=0` (`233–326 ms`) | `50 ms` | Pass (`<= innerWidth`) |
| **Desktop Firefox** | Pass (`domcontentloaded` shell) | — | `cold=0` / `warm=0` (`486–884 ms`) | `252 ms` | Pass (`<= innerWidth`) |
| **Mobile Chromium (Pixel 5)** | `465 ms` | `420 ms` | `cold=1` / `warm=0` (`227–552 ms`) | `71 ms` | Pass (`<= innerWidth`) |
| **Mobile WebKit (iPhone 13)** | Pass (`domcontentloaded` shell) | — | `cold=0` / `warm=0` (`234–864 ms`) | `237 ms` | Pass (`<= innerWidth`) |

### B. Seeded Constrained Profiles, CLS, Stability & 128-Character Large Account (`Chromium CDP`)
| Check | M11.0 Baseline | M11.9 Final Measured (Desktop / Mobile Pixel 5) | M11 Budget |
| :--- | :--- | :--- | :--- |
| **Seeded Slow 4G + 4× CPU LCP** | `3,388 ms` (Mobile) | **`988 ms` (Desktop) / `1,108 ms` (Pixel 5)** | `<= 2,500 ms` |
| **Seeded Slow 4G + 4× CPU Teams Ready** | Tracked | `2,605 ms` (Desktop) / `2,372 ms` (Pixel 5) | `< 12,000 ms` |
| **Seeded Slow 4G + 4× CPU CLS** | `0.1309` (Desktop) | **`0.0205` (Desktop) / `0.0097` (Pixel 5)** | `<= 0.05` |
| **5-Cycle Tab Stability (Heap & DOM)** | Tracked | **Heap `14.5 MB -> 14.5 MB` (`0.0 MB` delta) \| DOM `2,636 -> 2,626`** | Zero monotonic leak |
| **Large Account (`128c/256w/1500a`, 4× CPU)** | `575 ms` TBT (smaller fixture) | **Warm TBT `7 ms` (Desktop) / `152 ms` (Pixel 5)** \| Cold TBT `132 ms` / `608 ms` | Warm `<= 200 ms` |

---

## 3. Standalone Scaling & Engine Measurements (`perf-engines.mjs` / `perf-baseline.mjs` / `perf-deep.mjs`)

Observed in `task-1474` across deterministic Small (`11c/20w/40a`), Medium (`50c/100w/400a`), Large (`128c/256w/1500a`), and Extreme (`128c/500w/3000a`) fixtures:

| Operation | Small (`11c/20w/40a`) | Medium (`50c/100w/400a`) | Large (`128c/256w/1500a`) | Extreme (`128c/500w/3000a`) | M11.0 Reference |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`computeGOODImportDiff`** | `0.22 ms` | `0.47 ms` | `3.51 ms` | **`6.84 ms`** | `828.73 ms` (3000a) |
| **`evaluateComprehensivePullROI` (Banner)** | `17.79 ms` | `9.90 ms` | **`15.20 ms`** | `25.02 ms` | `98.68 ms` (Large) |
| **`evaluateComprehensivePullROI` (Sandbox)** | `12.84 ms` | `6.24 ms` | `29.34 ms` | `9.08 ms` | — |
| **`autoDraftTheaterSchedule`** | `6.47 ms` | `18.96 ms` | `60.47 ms` | `23.82 ms` | Offloaded to Worker |
| **`generateBestTeams`** | `216.95 ms` | `150.04 ms` | `408.90 ms` | `413.93 ms` | Offloaded to Worker |
| **`solveAbyssDualTeams`** | `274.36 ms` | `706.35 ms` | `1,253.41 ms` | `1,243.52 ms` | Offloaded to Worker |
| **`analyzeArtifactBuild` (Cold)** | `55.51 ms` | `17.99 ms` | `11.35 ms` | `14.13 ms` | Cached in `ArtifactStopView` |
| **`validateArtifactsArray`** | `0.24 ms` | `4.16 ms` | `1.63 ms` | `4.61 ms` | Cached by raw string |

- **Long-Session Heavy Subfeature Memory (`perf-deep.mjs`):** `encyclopediaLoadMs: 411 ms`, `encyclopediaDomNodes: 3,391`, 3 full tab cycles heap delta: `37.77 MB -> 37.77 MB` (`0 MB` delta).
- **Zero Horizontal Overflow Across Breakpoints (`perf-baseline.mjs`):** `320px`, `375px`, and `768px` reported `overflow: false` on all 5 views (`Teams`, `Pulls`, `Endgame`, `Artifacts`, `Roster`).
