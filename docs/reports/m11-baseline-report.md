# Project Celestia — M11 Performance Readiness Audit & Baseline Report (M11.0)

**Date:** 2026-11-30  
**Baseline Commit:** `c26976d49534504a376667f4e8652619ad6f5a41` (`master`, post-M10 closure)  
**Active Dataset Scope:** Genshin Impact Version `7.2` (128 canonical characters, 256 weapons, 64 master artifact sets / 37 combat sets, 36 canonical provenance datasets)

---

## 1. Purpose & Audit Scope
M11.0 measured the unoptimized post-M10 production build (`pnpm run build` + `vite preview`) across desktop and constrained mobile environments before changing any application code. All measurements followed the rule **measure first, identify bottlenecks, optimize second, and measure again**.

---

## 2. Baseline Measurements Summary

### A. Initial Bundle & Transitive Waterfall
| Metric | M11.0 Measured Baseline | Root Cause |
| :--- | :--- | :--- |
| Total Landing Wire Transfer (`/` w/ worker) | `~2,002.06 KB` raw (22 requests) | Static `characters.ts` + `weapons.ts` + `abyss-schedules.ts` coupling |
| Main-Thread Initial Landing Graph | `~1,888 KB` raw (`1,999.94 KB` total) | `abyss-schedules` preloaded in `dist/index.html` via `storage.ts` |
| Worker Transitive Graph | `~1,525.04 KB` raw | `solver-worker` imported full `genshin-characters` (`837.56 KB` raw) and `genshin-weapons` (`455.38 KB` raw) prose/refinements |
| Initial Entry JS / CSS | `50.63 KB` raw (`15.03 KB` gz) / `111.38 KB` raw (`16.57 KB` gz) | Within shell limits, but transitive modulepreloads dominated cold 4G boot |

### B. Runtime, Core Web Vitals & Scaling Baselines
| Metric / Operation | M11.0 Measured Baseline | Environment |
| :--- | :--- | :--- |
| Mobile Constrained Cold FCP (Slow 4G + 4× CPU) | `1,588 ms` | Pixel 5 emulation |
| Mobile Constrained Cold LCP (Slow 4G + 4× CPU, Large roster) | `3,388 ms` | Pixel 5 emulation |
| Seeded Desktop Slow 4G CLS (`TeamGeneratorView` solve transition) | `0.1309` (`0.0769` empty) | Chromium CDP (`0.1269` footer shift on team render) |
| Mobile 4× CPU TBT (Small / Large) | `308 ms` / `575 ms` | 4× CPU throttling |
| Post-boot Tab Switch Long Tasks (`>50 ms`) | `7` (Small) / `10` (Large, `57–135 ms`) | Desktop Chromium |
| `computeGOODImportDiff` (Extreme: 3,000 artifacts, 500 weapons) | `828.73 ms` (`128.23 ms` Vitest small batch) | Desktop Node ($O(A^2)$ signature filter) |
| `evaluateComprehensivePullROI` (Large: 128c / 256w) | `98.68 ms` (`63.11 ms` Vitest) | Desktop Node (repeated `getWeaponByKey` + inventory scans) |
| `solveAbyssDualTeams` (Large: 128c / 256w) | `121.15 ms` Vitest (`>1.2s` worker scaling) | Desktop Node (`getSavedWeapons()` inside inner loop) |

---

## 3. Prioritized Bottleneck Register

| ID | Affected Area | Measured Baseline | Root Cause | Planned Remediation |
| :--- | :--- | :--- | :--- | :--- |
| **PERF-01** | Initial & Worker Bundles | `~2.0 MB` wire / `1,525 KB` worker | Full `characters.ts` / `weapons.ts` prose + `abyss-schedules` statically bundled | Derive `characters-core.ts` / `weapons-core.ts` via SSOT generator; decouple `abyss-cycle-ids.ts` & lazy `demo-artifacts` (`M11.2`) |
| **PERF-02** | Initial Tabs (`TeamGeneratorView`, `EndgameView`) | Unneeded eager engine/catalog loads | `team-swap-helper`, `swapAbyssDualHalves`, and `AbyssDualTeamView` statically coupled | Extract `team-swap-helper.ts` & `abyss-swap.ts`; lazy-load `AbyssSubtabSection` (`M11.3`) |
| **PERF-03** | `computeGOODImportDiff` & `mergeWeapons` | `828.73 ms` (3,000 artifacts) | $O(A^2)$ `.filter(...some(...))` and $O(W^2)$ array scans | Linearize with `Set<string>` signatures & `Map<string, number>` index (`M11.7`) |
| **PERF-04** | Seeded Slow 4G Landing CLS | `0.1309` Desktop CLS | `TeamGeneratorView` solving placeholder shorter than solved grid (`<footer>` jump) | Add 2 solving team skeleton cards + `min-h-[960px]` `TeamsSkeleton` (`M11.8`) |
| **PERF-05** | `storage.ts` & `CHARACTERS.find` | Repeated `JSON.parse` + validation per call | Render-body `getSavedArtifacts()` + linear `CHARACTERS.find` scans | Raw-string keyed `rawStringReadCache` w/ deep cloning + $O(1)$ `CHARACTER_CORE_BY_ID` (`M11.4`, `M11.5`) |
| **PERF-06** | `evaluateComprehensivePullROI` | `98.68 ms` (Large) | 5,776 `getWeaponByKey` calls + uncached Markov PMF recomputation on pull slider | `BoundedLruCache` pull-independent PMFs + pre-indexed weapon `Set`/`Map` (`M11.5`, `M11.7`) |
| **PERF-07** | Tab Revisits & `ArtifactStopView` | Re-dispatch / re-render on tab switch | Deep object canonicalization + no view result cache + eager 64-set Encyclopedia | 4-entry `BoundedLruCache` with `canonicalDigest` + lazy Encyclopedia recommenders (`M11.4`, `M11.5`) |
| **PERF-08** | `SOLVE_THEATER` Worker IPC | Cloned full `Character[]` prose over `postMessage` | Full objects serialized across worker boundary | Compact `EligibleCharacterOverride` hydrated from `CHARACTER_CORE_BY_ID` (`M11.6`) |
| **PERF-09** | `RosterView` & Encyclopedia DOM | Large upfront DOM burst on filter/open | Rendering 128 cards / 64 sets synchronously without card memoization | `React.memo` cards + progressive rAF batching on `RosterView` & `TeamGeneratorView` (`M11.4`, `M11.8`) |
| **PERF-10** | `PullAdvisorView` Typing & Abyss Inner Calls | Sync `localStorage` write per keystroke; 13x storage reads | Unthrottled `savePullBudget`; `getSavedWeapons()` inside `computeBestTeamsInternal` | 150ms namespace-pinned debounce + forward `ownedWeapons` cleanly (`M11.4`, `M11.7`) |
