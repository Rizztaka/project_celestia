# Project Celestia — Current Handoff (Phase 5: Launch Readiness Complete)

- **Date:** 2026-12-25
- **Active Branch:** `phase5-launch-readiness` (branched from `master` @ `196de65`, built atop `master` @ `05fd8a4`)
- **App / Game Baseline:** `celestia@2.0.0` (`2.0.0-beta.1`) · Game Data Version `7.2` (`src/data/game-version.ts`; **Version 7.3 live 2026-12-16 — rollover paused per [v7-3-readiness.md](../beta/v7-3-readiness.md)**)
- **Completed Scope:** M0 – M14 (`master @ 05fd8a4`) + **Phase 1 → Phase 5 v2.0 Upgrade Arc**
- **Human-Gated Operations:** **M14.10** (Push PR → CI → Vercel Preview → `projectcelestia.vercel.app`), **M14.11** (5–10 external tester cohort iteration), and **Version 7.3 rollover PR** once missing canonical fields confirm after `2027-01-01`.

---

## 1. Phase 1 → Phase 5 Summary (v2.0 Upgrade Arc)

1. **Phase 1 (`06effc4`) — Truth & Headroom:**
   - Added exact `(mainStatKey, rarity, level)` curves (`src/data/artifact-main-stats.ts`), snapshot/curve fixes, gcsim adapter parity, zero ESLint warnings (`22` → `0`), and major landing bundle reduction (`856.40 KB` → `783.34 KB` raw).
2. **Phase 2 (`7fabfde`) — Opt-In Enka Showcase Gear Enrichment:**
   - Added lazy `EnkaEnrichModal.tsx` + `enka-showcase-parser.ts` preserving `rawAvatarInfoList` in memory only (never auto-persisted), GOOD-precedence non-destructive merge defaults, pre-apply diff preview, atomic `Undo Last Enka Sync` rollback, and Journey `30`.
3. **Phase 3 (`edd3906`) — Theorycrafting Credibility:**
   - Expanded `MECHANICAL_EFFECTS_REGISTRY` (`81` → `144` entries), `CURATED_CHARACTER_HITS` (`13` → `32` chars / `85` hit specs), conditional 4pc sets (`20` → `28` / `37` effects), weapon passives (`10` → `24` / `48` effects), `CHAR_ID_TO_GCSIM` (`25` → `38`), 4 Wave 1 `paramKey` fixes, all 7 core transformative reactions + multi-PECH double-Swirl, and data-driven support ROI.
4. **Phase 4A (`ade27ac`) — Weapon + Artifact Co-Optimization & Unified Progression ROI:**
   - Added read-only `weapon-co-optimizer.ts` (`WeaponWhatIfPanel.tsx`), `unified-progression-roi.ts` (`TeamUpgradePlanPanel.tsx`) with segregated pull what-ifs, worker offloading, and Journey `31`.
5. **Phase 4B (`196de65`) — 8-Character Spiral Abyss Floor 12 Joint Optimizer:**
   - Added `abyss-joint-optimizer.ts`, `abyss-dual-validation.ts`, lazy `AbyssDualOptimizerPanel.tsx`, `#team-optimizer?half1=...&half2=...` deep-link from Endgame Helper, zero duplicate `instanceId` across 40 slots, cross-half weapon conflict audit (`Base Stats Only` honesty label), atomic apply + rollback, and Journey `32`.
6. **Phase 5 (`phase5-launch-readiness`) — Final Craft, Safe PWA Shell, Freshness Guard & Launch Readiness:**
   - **Carry-First Seed (`joint-artifact-optimizer.ts`):** Seeded `beam_coordinate` with a deterministic carry-first allocation pass (locked members first, then descending baseline damage share, smart `scorePieceForMember`/`assembleSlotCombo` fallback when a support's pool is exhausted by higher-priority claims) + regression test proving supports cannot starve the carry of contested ER/Emblem pieces.
   - **Minimal Cache-Safe PWA Shell:** Added `public/manifest.webmanifest`, `public/icon.svg`, and zero-dependency `public/sw.js` (network-first HTML, cache-first `/assets/*`, SWR manifest/icon; strictly same-origin, never caches `enka.network`, `api.allorigins.win`, or CDNs, never mutates `localStorage`; prod non-localhost registration in `src/main.tsx`).
   - **Freshness Guard & v7.3 Audit:** Added `scripts/check-freshness.mjs` + `pnpm run check:freshness` (`--strict` exits `1`; informational in CI), fixed `.github/workflows/quality-gate.yml` label (`"5-Axis"` → `"7-Axis Game Data Integrity Audit"`), and authored [v7-3-readiness.md](../beta/v7-3-readiness.md) adhering to M9 no-fabrication rules.
   - **Accessibility & Cross-Browser Fixes:** Enlarged `#team-opt-allow-steal` and `WeaponWhatIfPanel` checkboxes to `24×24px` (fixing WCAG 2.2 AA `target-size` on `Mobile Chromium (Pixel 5)`) and replaced `<option>.allInnerTexts()` (Gecko crash on `Desktop Firefox`) with `HTMLSelectElement.options.length` in Journey `31`.

---

## 2. Verified Phase 5 Metrics

- **Lint / Typecheck:** ESLint `0` errors / `0` warnings · `tsc -b` `0` errors
- **Vitest (`pnpm run test:win`):** **`96/96` test files · `965/965` tests passed** (`170.89s`)
- **7-Axis Audit & SSOT:** Passed (`128` chars, `256` weapons, `64` master sets, `124` Enka IDs, `36` provenance records)
- **Bundle Budget (`check:budget`):** Shell `492.54 KB / 128.56 KB gz` · Landing (`16` files) **`783.34 KB / 190.83 KB gz`** (`< 800 KB` raw) · Worker (`5` files) **`462.09 KB / 102.43 KB gz`**
- **Playwright E2E (Journeys `01–32`):**
  - `Desktop Chromium` (`01, 05, 16, 18, 21, 24, 26, 28, 29, 30, 31, 32`): **`28/28` passed** (+ `31` re-verified `2/2` post-fix)
  - Cross-browser matrix (`01, 28, 29, 30, 31, 32`): `Mobile Chromium (Pixel 5)` **`11/11`** (after `24×24px` checkbox fix), `Mobile WebKit (iPhone 13)` **`11/11`**, `Desktop Firefox --timeout=90000` **`11/11`** (after Journey `31` Gecko fix) — zero critical/serious Axe violations and zero horizontal overflow
  - `e2e/performance.spec.ts --workers=1`: **`8/8` verified** (`7/8` + `1/1` solo retry; `LCP 1116ms`, `fullTeamsReady 2277ms`, `CLS 0.0205`, `Heap 16.3MB → 16.3MB`, `warmLongTasks=0`, `Cold TBT 229ms`, `Warm TBT 159ms`)
- **Windows Vitest Note:** Always use `pnpm run test:win` (`vitest run --maxWorkers=2`) on Windows hosts.

---

## 3. Next Operations (`M14.10` / `M14.11` & `v7.3`)

1. Commit & open PR for `phase5-launch-readiness` → `master` and verify GitHub Actions `quality-gate.yml` passes green.
2. Deploy Vercel Preview smoke test (confirm `/manifest.webmanifest`, `/sw.js`, no cross-origin caching, Enka opt-in flow, Abyss 8-char optimizer) → promote to `projectcelestia.vercel.app` (rollback target: `dpl_2Y47ajWX6hFKtoDVqQ6wcFRw4tYK`).
3. Invite 5–10 beta testers with [beta-guide.md](../beta/beta-guide.md) (`M14.11`) and track [v7-3-readiness.md](../beta/v7-3-readiness.md) for post-`2027-01-01` rollover confirmation.
