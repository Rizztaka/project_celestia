# Project Celestia — Performance Budgets & Regression Standards (M11)

This specification codifies measurable performance budgets across 4 supported device profiles for Project Celestia (Version 7.2 baseline). Every optimization in M11 must be justified by before/after measurements on deterministic fixtures and preserve M9 policy (`ADR-009`) and M10 persistence/worker recovery guarantees.

## 1. Device Profiles

| Profile | Viewport & Network | CPU Throttling | Representative Device |
| --- | --- | --- | --- |
| **Desktop Baseline** | 1280×800+, Broadband / Local | 1× (Unthrottled) | Modern laptop / desktop browser |
| **Desktop Constrained** | 1280×800+, Normal Wi-Fi | 4× CPU slowdown | Older dual-core / power-saving laptop |
| **Mobile Baseline** | 393×851 (Pixel 5 / iPhone 13), Standard | 1× | Modern mid-range mobile device |
| **Mobile Constrained** | 393×851 (Pixel 5), Slow 4G (1.6 Mbps ↓, 750 Kbps ↑, 150ms RTT) | 4× CPU slowdown | Constrained mobile network + mid-tier SoC |

## 2. Dataset Scaling Fixtures

| Fixture | Scope | Purpose |
| --- | --- | --- |
| **Small** | 11 characters, 20 weapons, 40 artifacts | New / casual account baseline |
| **Medium** | 50 characters, 100 weapons, 400 artifacts | Mid-game invested account |
| **Large** | 128 characters, 256 weapons, 1,500 artifacts | Full Version 7.2 roster + large inventory |
| **Extreme** | 128 characters, 500 weapons, 3,000 artifacts | Import stress testing & scaling limits |

## 3. Core Web Vitals & Runtime Budgets

| Category | Metric | M11.0 Measured Baseline | M11 Target Budget | Verification Gate |
| --- | --- | --- | --- | --- |
| Loading | **FCP** (Mobile Constrained) | 1,588 ms | `<= 1,400 ms` | Playwright Slow 4G + 4× CPU |
| Loading | **LCP** (Mobile Constrained, Large roster) | 3,388 ms | `<= 2,500 ms` (target `<= 2,200 ms`) | `e2e/performance.spec.ts` |
| Interactivity | **INP** (Budget input / char filter / swaps) | ~120–160 ms+ (4× Mobile) | `<= 200 ms` (interactive `<= 150 ms`) | Playwright Interaction / Telemetry |
| Visual Stability | **CLS** (Empty & seeded landing) | 0.0769 | `<= 0.10` (target `<= 0.05`) | `e2e/performance.spec.ts` |
| Main-Thread Responsiveness | **TBT** (Mobile 4× CPU, Small / Large) | 308 ms (Small) / 575 ms (Large) | `<= 200 ms` | Playwright Long Task / TBT |
| Long Tasks | Post-boot tab switches (>50 ms tasks) | 7 (Small) / 10 (Large, 57–135 ms) | `<= 2` per full cycle | `e2e/performance.spec.ts` |
| Memory | JS Heap (5 full navigation cycles) | Tracked | `< 120 MB` & zero monotonic growth | `e2e/performance.spec.ts` |

## 4. Bundle & Initial Waterfall Budgets

| Category | M11.0 Measured Baseline | M11 Final Budget (M11.9 Hard Gate) | Enforced By |
| --- | --- | --- | --- |
| Initial Entry JS (`index-*.js`) | 50.63 KB raw / 15.03 KB gz | `<= 110 KB raw` / `<= 35 KB gz` | `scripts/check-bundle-size.mjs` |
| Entry CSS (`index-*.css`) | 111.38 KB raw / 16.57 KB gz | `<= 115 KB raw` / `<= 22 KB gz` | `scripts/check-bundle-size.mjs` |
| **Main-Thread Initial Landing (`/` transitive graph: HTML shell + entry + CSS + active tab)** | ~1,999.94 KB raw (with worker 2,002.06 KB wire) | `<= 860 KB raw` / `<= 220 KB gz` | `scripts/check-bundle-size.mjs` |
| **Worker + Worker-Imported Data Chunks (Worker transitive graph)** | `solver-worker` 184.98 KB + `genshin-characters` 837.56 KB + `genshin-weapons` 455.38 KB (`~1,525 KB raw`) | `<= 480 KB raw` / `<= 105 KB gz` | `scripts/check-bundle-size.mjs` |
| `solver-dispatcher-*.js` | < 20 KB raw | `<= 20 KB raw` | `scripts/check-bundle-size.mjs` |
| Lazy Core Character Projection (`core-characters`) | N/A (`genshin-characters`: 837.56 KB raw) | `<= 230 KB raw` / `<= 70 KB gz` | `scripts/check-bundle-size.mjs` |
| Lazy Core Weapon Projection (`core-weapons`) | N/A (`genshin-weapons`: 455.38 KB raw) | `<= 110 KB raw` / `<= 30 KB gz` | `scripts/check-bundle-size.mjs` |
| Forbidden Initial Preloads in `dist/index.html` | `abyss-schedules` preloaded via `storage.ts` | Zero `genshin-characters`, `genshin-weapons`, `genshin-artifacts`, `genshin-rotations`, `abyss-schedules` | `scripts/check-bundle-size.mjs` & `e2e/performance.spec.ts` |

## 5. Engine & Import Calculation Budgets

| Operation (Fixture) | M11.0 Measured Baseline | M11 Target Budget (Node / CI Vitest Gate) | Verified In |
| --- | --- | --- | --- |
| `computeGOODImportDiff` (Extreme: 3,000 artifacts, 500 weapons) | 828.73 ms (`128.23 ms` Vitest small/batch) | `<= 15 ms` Node (`<= 150 ms` parallel CI Vitest) | `perf-engines.mjs` & `solvers.benchmark.test.ts` |
| `evaluateComprehensivePullROI` (Large: 128c / 256w) | 98.68 ms (`63.11 ms` Vitest) | `<= 30 ms` Node (`<= 150 ms` parallel CI Vitest) | `perf-engines.mjs` & `solvers.benchmark.test.ts` |
| `generateBestTeams` (Large: 128c / 256w) | 32.83 ms Vitest | `<= 35 ms` Vitest (cached revisit `< 2 ms`) | `solvers.benchmark.test.ts` |
| `solveAbyssDualTeams` (Large: 128c / 256w) | 121.15 ms Vitest | `<= 1,500 ms` Worker (strict non-regression) | `solvers.benchmark.test.ts` |
| `rankWeaponsForCharacter` (256w) | 0.33 ms | `<= 2 ms` | `solvers.benchmark.test.ts` |
