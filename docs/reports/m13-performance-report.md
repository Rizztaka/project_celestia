# Project Celestia — M13 Performance & Bundle Budget Report

- **Date:** 2026-12-09
- **Milestone:** **M13 — Team-Aware Artifact Optimizer (`M13.6`, `M13.9`, `M13.10`)**

---

## 1. Bundle & Lazy-Isolation Verification (`pnpm run check:budget`)

Measured from production build (`vite build` + `node scripts/check-bundle-size.mjs`):

| Metric | Measured Output | M11 Hard Budget | Status |
| :--- | :--- | :--- | :--- |
| **HTML Initial Shell (6 files)** | `467.99 KB` raw / `122.88 KB` gzip | `<= 135 KB` gzip | **Passed** |
| **Default `"/"` Landing Graph (18 files)** | `841.31 KB` raw / `196.29 KB` gzip | `<= 860 KB` raw / `<= 220 KB` gzip | **Passed** |
| **Worker Transitive Graph (5 files)** | `457.83 KB` raw / `101.34 KB` gzip | `<= 480 KB` raw / `<= 105 KB` gzip | **Passed** |
| **Lazy `TeamOptimizerView` Chunk** | `37.13 KB` raw / `10.76 KB` gzip | Loaded on sub-tab click only | **Isolated** |
| **Lazy `joint-artifact-optimizer` Chunks** | `148.09 KB` worker / `113.88 KB` (`29.99 KB` gz) main | Dynamic `await import(...)` only | **Isolated** |

M13 preserves 100% of M11 guarantees: neither `genshin-characters`, `genshin-weapons`, nor M13 evaluation chunks enter the initial landing route or static worker boot graph.

---

## 2. Joint Search Scaling Benchmarks (`solvers.benchmark.test.ts`)

Measured in headless Node/Vitest against full 4-character Raiden National builds across validated GOOD inventories:

| Inventory Size | Search Strategy | Measured Wall Time | Budget Gate |
| :--- | :--- | :--- | :--- |
| **40 Artifacts** | `exhaustive` / Pareto-pruned | `437.8 ms` | `< 1,500 ms` |
| **400 Artifacts** | Pareto-pruned joint search | `210.3 ms` | `< 1,500 ms` |
| **1,500 Artifacts** | Pareto-pruned joint search | `521.5 ms` | `< 1,500 ms` |
| **3,000 Artifacts** | Pareto-pruned joint search | `530.2 ms` (`truncated: false`, zero duplicate IDs) | `< 1,500 ms` |

`compileTeamCombatModel` loads lazy talent curves and rotation timings once per run and exposes a synchronous `evaluate()` hot path, keeping even 3,000-artifact joint optimization well under `600 ms` alongside event-loop yielding and `AbortSignal` worker cancellation.
