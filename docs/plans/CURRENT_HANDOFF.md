# Project Celestia — Current Handoff (v2.0.0-beta.1 Live)

- **Date:** 2026-12-28
- **Active Branch:** `master` (PR #12 merged via merge commit `e371433`, preserving `8a7fff7` and PR #11 `ff217d7` / PR #10 `87a173c`)
- **Live Beta URL:** `https://projectcelestia.vercel.app`
- **Live Code Release Deployment ID:** `dpl_BPh5QRtfc6vFVdKV848Br51eTyC4` (`READY` at `2026-12-28T14:41:02.063Z`, `https://projectcelestia.vercel.app`, `e371433`)
- **Rollback Target (PR #11 Worker Headroom & Rich Text):** `dpl_B1wMq9m1KFcPVBrntbbu69HA5AZb` (`ff217d7`, `isRollbackCandidate: true`) — `vercel promote dpl_B1wMq9m1KFcPVBrntbbu69HA5AZb --scope crazy-rizz` *(prior PR #10 v7.3 release `dpl_FoPNSAXFahx67yQq3aXu4uqwV6v6` / `87a173c` also noted below)*
- **App / Game Baseline:** `celestia@2.0.0` (`2.0.0-beta.1`) · Game Data Version `7.3` (*"The World She Loves"*, `131` canonical playable characters including `TravelerCryo`, `259` weapons, `66` master sets / `41` combat sets; remaining provisional/held items tracked in [v7-3-readiness.md](../beta/v7-3-readiness.md))
- **Completed Scope:** M0 – M14 (`master @ 05fd8a4`) + **Phase 1 → Phase 5 v2.0 Upgrade Arc** + **PR #9 Live Beta (`ebe5a19`)** + **PR #10 v7.3 Rollover (`87a173c`)** + **PR #11 Worker Headroom & Rich Text (`ff217d7`)** + **PR #12 Cryo Traveler Backfill (`e371433`)**
- **Human-Gated Operations:** **M14.11** (5–10 external tester cohort iteration via [beta-guide.md](../beta/beta-guide.md)), plus Jan 1 Imaginarium Theater bosses, Jan 5 Phase 2 banner confirmation, and Jan 16 *Crowning Moon* Abyss rollover.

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

## 3. Launch Verification & Next Operations (`M14.10` Complete / `M14.11` & `v7.3`)

- **Pre-merge hardening (`PR #9`):**
  - `72d0e48` — `public/sw.js` offline SWR branch returns `Response.error()` instead of `undefined` when uncached.
  - `1262dd0` — Resolved SonarCloud `S2871` (`enka-showcase-parser.ts:548`) and `S9383` (`CharacterDetailModal.tsx:325`) bugs (**Reliability D → A, `0` open bugs**); reused `buildAllocationsFromSelection` across `joint-artifact-optimizer.ts` and `abyss-joint-optimizer.ts`. *(Remaining SonarCloud `6.6%` duplication is declarative data tables `492` lines + tests `224` lines + `66` lines engine boundary setup.)*
- **CI & Live Beta Verification (`2026-12-26`):**
  - GitHub Actions `Quality Gate` run `51957778257` passed all 5 jobs (`Static Analysis, Unit Tests & Build` + 4 E2E browser projects), Snyk passed (`4/4`), Semgrep passed.
  - Vercel Preview smoke checks verified opt-in Enka flow, Team Optimizer (Upgrade Plan + Weapon What-If), and 8-char Abyss Dual Optimizer deep-link with `0` console/page errors: `dpl_8Ny4FcTEDPpik5brNMS7f7NBznKU` (`72d0e48`, interactive smoke) and `dpl_9mGP3vSDTbaL99cL3kBtyu51sRCt` (`1262dd0`, final CI/Sonar build).
  - Live production read-only smoke check (`https://projectcelestia.vercel.app`, `dpl_e6ZEWnrHnpCQk7Qbu298y8XdHJGM`): `/`, `/manifest.webmanifest`, `/icon.svg`, and `/sw.js` return `200` with valid content types, `sw.js` contains the `Response.error()` patch & same-origin guard, `celestia-static-v1` activated (`3` same-origin entries, `0` cross-origin / `0` `enka.network` / `allorigins` / CDN entries), and `0` page/console errors.
- **Next Steps:**
  1. Invite 5–10 beta testers with [beta-guide.md](../beta/beta-guide.md) (`M14.11`) and triage sanitized feedback (`FeedbackModal`).
  2. Roll back if needed via `vercel promote dpl_e6ZEWnrHnpCQk7Qbu298y8XdHJGM --scope crazy-rizz` (`ebe5a19`, v7.2 / PR #9) or `vercel promote dpl_9H1LcmrMPLoRmsFBdXeY7v79Dra6 --scope crazy-rizz` (`786ebf5`).
  3. Follow the remaining dated checklist in [v7-3-readiness.md](../beta/v7-3-readiness.md) (`2027-01-01` Theater bosses, `2027-01-05` Phase 2 notice, `EnkaNetwork/API-docs` merge, `2027-01-16` *Crowning Moon* Abyss).

---

## 4. Version 7.3 Live Rollover (`PR #10` · `2026-12-27`)

- **Commits (`87a173c`):** `cd65163` (v7.3 data, Anastasya & Danica `128 → 130`, `259` weapons, `66` master sets / `39` combat, `43` provenance records), `ae7d711` (`sonar-project.properties` + docs), `5ab412d` (`.sonarcloud.properties` `0.0%` new dupes / all **A**, Phase 2 icons, stale `128` copy, C4 asterisks).
- **Previous Live Release (`dpl_FoPNSAXFahx67yQq3aXu4uqwV6v6`):** PR #10 CI **10/10 PASS**; Worker `473.59 KB / 104.90 KB gz`, Landing `790.66 KB / 191.82 KB gz`; read-only live smoke **PASS** (`0` console/page errors, `0` non-2xx images).

---

## 5. Worker Headroom & Inline Rich Text (`PR #11` · `2026-12-27`)

- **Merge Commit:** `ff217d7` (`Merge pull request #11 from Rizztaka/polish/worker-headroom-and-rich-text`, preserving `a118374` & `b96ff0b`).
- **Previous Live Deployment (`isRollbackCandidate: true`):** `dpl_B1wMq9m1KFcPVBrntbbu69HA5AZb` (`READY` at `2026-12-27T15:33:41.864Z`).
- **Changes & Verified Metrics:** Trimmed **Worker Transitive Graph** to **`409.82 KB raw / 85.29 KB gz`** (down from `473.59 KB / 104.90 KB gz`), rendered inline `**bold**` safely in `CharacterDetailModal`; PR #11 CI **10/10 PASS** (4 browsers, SonarCloud `0.0%` new dupes / all **A**, Snyk, Semgrep, Vercel).

---

## 6. Cryo Traveler Backfill (`PR #12` · `2026-12-28` — Current Live)

- **Merge Commit:** `e371433` (`Merge pull request #12 from Rizztaka/data/add-cryo-traveler-and-handoff`, preserving `8a7fff7`).
- **Live Deployment:** `dpl_BPh5QRtfc6vFVdKV848Br51eTyC4` (`READY` at `2026-12-28T14:41:02.063Z`, `https://projectcelestia.vercel.app`).
- **Rollback Target:** `dpl_B1wMq9m1KFcPVBrntbbu69HA5AZb` (`ff217d7`, PR #11 release).
- **Changes & Verified Metrics:**
  - Added **Cryo Traveler** (`TravelerCryo`, `130 → 131` chars, `39 → 41` combat sets / `66` master sets) verified across `EnkaNetwork/API-docs` `store/gi/avatars.json` (`10000005-505` / `10000007-705`), `theBowja/genshin-db` (`id: 705`), and `gi.yatta.moe`.
  - Local verification: `96/96` Vitest files / `970/970` tests, 7/7 audit axes, Landing **`792.28 KB raw / 192.16 KB gz`**, Worker **`412.09 KB raw / 85.75 KB gz`**.
  - **PR #12 CI:** **10/10 PASS** (4 browsers, SonarCloud `0 New issues` / `0 Security Hotspots` / `0.0%` new dupes, Semgrep, Snyk, Vercel).
  - **Live Production Smoke (`dpl_BPh5QRtfc6vFVdKV848Br51eTyC4`):** **PASS** — Roster `Showing 131 of 131 Characters`; `Traveler (Cryo)` modal `10,875 / 212 / 683 / +24.0% ATK`, `19` `<strong>` spans / `0` raw `**` / `0` broken images; Pull Advisor v7.3 P1 (`Anastasya`/`Silverdawn`, `Danica`/`Torrents of Spring`, `Qualified · Advisory Only`) & P2 (`Varka`, `Nicole`/`Angelos' Heptades`, `Preview`); Abyss `cycle-7-3` (`[v7.3] Phase 1: Glistening Moon`, `Qualified · Provisional Data`); `0` console/page errors.
