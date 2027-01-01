# Project Celestia — Current Handoff (v2.0.0-beta.1 Live)

- **Date:** 2027-01-01
- **Active Branch:** `master` (PR #18 merged via merge commit `4721237`, preserving `2da3cce` and prior PR #17 `e988245` / PR #16 `92f3186` / PR #15 `f982536` / PR #14 `df1be0f` / PR #13 `fbe830a` / PR #12 `e371433` / PR #11 `ff217d7` / PR #10 `87a173c`)
- **Live Beta URL:** `https://projectcelestia.vercel.app`
- **Live Code Release Deployment ID:** `dpl_4BCdV8pkALGErnyqpQ7ANJ6vT3DY` (`READY` at `2027-01-01`, `https://projectcelestia.vercel.app`, `https://projectcelestia-iqhbpchgc-crazy-rizz.vercel.app`, `4721237`)
- **Rollback Target (Prior Live Deployment):** `dpl_CBYbgMePv371Mf4QCGKXQjd9fca9` (`f7fbac3`) — `vercel promote dpl_CBYbgMePv371Mf4QCGKXQjd9fca9 --scope crazy-rizz` *(prior code release `dpl_HdC3GwmRWj8guAr376X5Ff46QiEu` / `e988245`)*
- **App / Game Baseline:** `celestia@2.0.0` (`2.0.0-beta.1`) · Game Data Version `7.3` (*"The World She Loves"*, `131` canonical playable characters including `TravelerCryo`, `259` weapons, `66` master sets / `41` combat sets / `51` `ARTIFACT_SET_EFFECTS`; `44` provenance records; `212` mechanical effects / `60` curated hit maps / `205` curated hits / `68` energy profiles / `61` `gcsim` IDs; `2,252/2,252` verified `200 OK` icon URLs; remaining provisional/held items tracked in [v7-3-readiness.md](../beta/v7-3-readiness.md))
- **Completed Scope:** M0 – M14 (`master @ 05fd8a4`) + **Phase 1 → Phase 5 v2.0 Upgrade Arc** + **PR #9 Live Beta (`ebe5a19`)** + **PR #10 v7.3 Rollover (`87a173c`)** + **PR #11 Worker Headroom & Rich Text (`ff217d7`)** + **PR #12 Cryo Traveler Backfill (`e371433`)** + **PR #13 Phase 7 v7.3/Snezhnaya Combat & Enka Traveler Completeness (`fbe830a`)** + **PR #14 Phase 8 Zero Silent Drift Audit (`df1be0f`)** + **PR #15 Phase 9 Global Icon Health Audit + `Celestial Gift` & `Nefer` Refinement (`f982536`)** + **PR #16 Phase 10 Jan 2027 Theater Rollover + v7.3 Phase II Banner Verification + Encyclopedia Img Dimensions (`92f3186`)** + **PR #17 Phase 11 Energy Math v2 & Wave 3 Combat Coverage (`e988245`)** + **PR #18 Phase 12 Live Jan 2027 Theater & Enka v7.3 ID Verification (`4721237`)**
- **Human-Gated Operations:** **M14.11** (5–10 external tester cohort iteration via [beta-guide.md](../beta/beta-guide.md)), plus `2027-01-05` Phase 2 banner launch (already `verified`) and `2027-01-16` *Crowning Moon* Abyss rollover (`cycle-7-3` remains `provisional` pending direct in-game check).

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

## 6. Cryo Traveler Backfill (`PR #12` · `2026-12-28`)

- **Merge Commit:** `e371433` (`Merge pull request #12 from Rizztaka/data/add-cryo-traveler-and-handoff`, preserving `8a7fff7`).
- **Previous Live Deployment (`isRollbackCandidate: true`):** `dpl_BPh5QRtfc6vFVdKV848Br51eTyC4` (`READY` at `2026-12-28T14:41:02.063Z`, `https://projectcelestia.vercel.app`; followed by handoff commit `1f79343` / `dpl_seBmjdELA3tjwQRvfs3fPVCmvgJ9`).
- **Rollback Target:** `dpl_B1wMq9m1KFcPVBrntbbu69HA5AZb` (`ff217d7`, PR #11 release).
- **Changes & Verified Metrics:**
  - Added **Cryo Traveler** (`TravelerCryo`, `130 → 131` chars, `39 → 41` combat sets / `66` master sets) verified across `EnkaNetwork/API-docs` `store/gi/avatars.json` (`10000005-505` / `10000007-705`), `theBowja/genshin-db` (`id: 705`), and `gi.yatta.moe`.
  - Local verification: `96/96` Vitest files / `970/970` tests, 7/7 audit axes, Landing **`792.28 KB raw / 192.16 KB gz`**, Worker **`412.09 KB raw / 85.75 KB gz`**.
  - **PR #12 CI:** **10/10 PASS** (4 browsers, SonarCloud `0 New issues` / `0 Security Hotspots` / `0.0%` new dupes, Semgrep, Snyk, Vercel).
  - **Live Production Smoke (`dpl_BPh5QRtfc6vFVdKV848Br51eTyC4`):** **PASS** — Roster `Showing 131 of 131 Characters`; `Traveler (Cryo)` modal `10,875 / 212 / 683 / +24.0% ATK`, `19` `<strong>` spans / `0` raw `**` / `0` broken images; Pull Advisor v7.3 P1 (`Anastasya`/`Silverdawn`, `Danica`/`Torrents of Spring`, `Qualified · Advisory Only`) & P2 (`Varka`, `Nicole`/`Angelos' Heptades`, `Preview`); Abyss `cycle-7-3` (`[v7.3] Phase 1: Glistening Moon`, `Qualified · Provisional Data`); `0` console/page errors.

---

## 7. Phase 7 — v7.3 & Snezhnaya Combat + Enka Traveler Completeness (`PR #13` · `2026-12-28`)

- **Merge Commit:** `fbe830a` (`Merge pull request #13 from Rizztaka/feat/phase7-v73-mechanics-and-enka-travelers`, preserving `9f09747`).
- **Previous Live Deployment:** `dpl_4duCNUmDZWuCYpURVq9Tjsq7NUTJ` (`READY` at `2026-12-28T15:16:42.426Z`, followed by handoff commit `6aca5dd` / `dpl_GdhQ1TXabY9PMg5aoicGWKLbWKeZ`).
- **Rollback Target:** `dpl_seBmjdELA3tjwQRvfs3fPVCmvgJ9` (`1f79343`, `isRollbackCandidate: true`) — `vercel promote dpl_seBmjdELA3tjwQRvfs3fPVCmvgJ9 --scope crazy-rizz` *(code release `dpl_BPh5QRtfc6vFVdKV848Br51eTyC4` / `e371433` also rollback candidate)*.
- **Changes & Verified Metrics:**
  - **Dual-`avatarId` Traveler `SkillOrder` (`src/services/enka-showcase-parser.ts`):** Added `KNOWN_SKILL_ORDER_BY_AVATAR_DEPOT` for all 14 Aether (`10000005:502–508`) and Lumine (`10000007:702–708`) forms verified against `EnkaNetwork/API-docs` `store/gi/avatars.json` & `gi.yatta.moe` talent IDs (noting inverted Cryo/Dendro `Skill_E_`/`Skill_S_` icon suffixes), keeping `proudSkillExtraLevelMap` excluded.
  - **Verified v7.3 & Snezhnaya Mechanics & Hit Maps:** `MECHANICAL_EFFECTS_REGISTRY` **`144 → 171`** (`+27`: `139` `verified_data` / `32` `community_reference`), conditional 4pc sets **`28/37 → 32/43`**, weapon passives **`24/48 → 28/54`** (incl. Traveler-gated `ExaiphanesBlade` R2+ `42%` CD & `[3,3,5,5,5]` flat Energy), character passives/constellations **`32/53 → 35/68`** (`Anastasya`, `Danica` + `Shielder`, `TravelerCryo`), `CURATED_CHARACTER_HITS` **`32/85 → 35/96`** (`0` mismatched paramKeys). Added `Epochal Advent` & `Empyrean Sojourn` and fixed stale 2pc/4pc entries on `Disenchantment in Deep Shadow` (`ATK +18%`) and `Heart of the Furnace` (`ATK +18%`) in `src/data/artifact-set-effects.ts`.
  - **M9 Honesty:** All unmodeled Stellar-Conduct / Stellar Swirl / Elevation / Sealed / proc sub-mechanics are explicitly disclosed via `unsupportedMechanics` and keep outputs `qualified` / `isActionable: false`. `CHAR_ID_TO_GCSIM` unchanged (`38`).
  - **Local Verification:** ESLint `0/0`, `tsc -b` `0`, `96/96` Vitest files / **`972/972`** tests, 7/7 audit axes, SSOT clean, Landing **`792.28 KB raw / 192.16 KB gz`** (`+0.00 KB`), Worker **`412.10 KB raw / 85.75 KB gz`** (`+0.01 KB raw / +0.00 KB gz`), Playwright Journeys `01, 16, 28, 30, 31, 32` **`13/13`**, idle-host `performance.spec.ts --workers=1` **`8/8`** (`LCP 1024ms`, `fullTeamsReady 2230ms`, `CLS 0.0205`, `Heap 14.5MB → 14.5MB`, `Cold TBT 205ms`, `Warm TBT 74ms`).
  - **PR #13 CI:** **10/10 PASS** (4 browsers, SonarCloud `0 New issues` / `0 Security Hotspots` / `0.0%` new dupes, Snyk, Semgrep, Vercel, Vercel Preview Comments).
  - **Vercel Preview (`dpl_GFCJFuyxm8BUqYyMrh8zsQYcBKH6`) & Live Production (`dpl_4duCNUmDZWuCYpURVq9Tjsq7NUTJ`) Smoke:** **PASS** — `131` Roster, Team Optimizer (`Anastasya`, `Danica`, `TravelerCryo`, `KaedeharaKazuha`) + Weapon What-If (`Anastasya`, `Danica`, `Traveler (Cryo)`) with honest qualification notices, PWA endpoints `200`, SW `celestia-static-v1` (`3` entries / `0` cross-origin), `0` console/page errors, `0` broken images.
  - **Out-of-Scope Discovery:** Amber (`10000021`) has non-monotonic `SkillOrder: [10041, 10032, 10017]` in `EnkaNetwork/API-docs` `store/gi/avatars.json` (resolved in Phase 8 / PR #14).

---

## 8. Phase 8 — Zero Silent Drift Audit (`PR #14` · `2026-12-29`)

- **Merge Commit:** `df1be0f` (`Merge pull request #14 from Rizztaka/fix/phase8-zero-silent-drift-audit`, preserving `f8e9b9e`).
- **Previous Live Deployment:** `dpl_BPtyVpQjGJw8j2FFpMEFVh5hjN1g` (`READY` at `2026-12-29T15:39:14.839Z`, followed by handoff commit `710e9a5` / `dpl_Dv6RHFTEm8MVJroYL4Usa5Zn6JvX`).
- **Rollback Target:** `dpl_GdhQ1TXabY9PMg5aoicGWKLbWKeZ` (`6aca5dd`) — `vercel promote dpl_GdhQ1TXabY9PMg5aoicGWKLbWKeZ --scope crazy-rizz` *(prior code release `dpl_4duCNUmDZWuCYpURVq9Tjsq7NUTJ` / `fbe830a`)*.
- **Changes & Verified Metrics:**
  - **Enka `SkillOrder` Audit (`126` entries / `14` Traveler depots):** Verified all `126` `ENKA_ID_MAP` entries against `EnkaNetwork/API-docs` `store/gi/avatars.json` (`0` missing, `0` with `>3` skills, `14/14` Traveler depots matching). Added `Amber: [10041, 10032, 10017]` alongside `KamisatoAyaka` in `KNOWN_SKILL_ORDER` (`src/services/enka-showcase-parser.ts`), keeping `proudSkillExtraLevelMap` excluded, with regression tests in `src/services/enka-showcase-parser.test.ts`.
  - **Artifact Set Effects Audit (`50` sets / `41` combat sets):** Verified all `50` `ARTIFACT_SET_EFFECTS` entries against `ARTIFACTS_MASTER` & `MECHANICAL_EFFECTS_REGISTRY`. Fixed `Scarlet Proof` 4pc (`dmgBonus: 36` → `reactionDmgBonus: 40`), `A Day Carved From Rising Winds` 4pc (`critRate_: 15` → `20`), `Silken Moon's Serenade` 4pc (`reactionDmgBonus: 30` → `20`, `8s`, `dealing Elemental DMG`, and `durationSeconds: 12` → `8` on `set_silken_moon_4pc_em` in `src/data/mechanical-effects.ts`), clarified Cinder City 2pc (`modeled as ~10% ER eq.`), tightened 7 v7.x descriptions without balance drift, and locked keys + 2pc bonuses + Phase 8 4pc fixes in `src/data/data-integrity.test.ts`.
  - **Curated Hit Labels Audit (`35` chars / `96` hits):** `0` mismatches against `src/data/talent-scaling/data/*.json` (Kinich `Scalespiker Cannon` legitimately `12.37392`). Exported `CURATED_CHARACTER_HITS` and locked label, non-damage row ban, `scalingStat`, `attackType`, monotonicity, and `<= 15.0` range checks in `src/data/talent-action-map.test.ts`.
  - **v7.x Icon Sanity Check (Out-of-Scope Logged):** `5/5` v7.x `enka.network/ui/` weapons and `2/2` v7.3 artifact sets (`15049`, `15050`) returned `200 OK`; sets `15040`–`15048` currently return `404` on `upload-os-bbs.mihoyo.com` while returning `200 OK` on `enka.network/ui/` (logged as follow-up alongside `Celestial Gift` `15045` and `Nefer.nefer_shadow_dance_ca` *Phantasm Performance* modeling).
  - **Local Verification:** ESLint `0/0`, `tsc -b` `0`, `96/96` Vitest files / **`976/976`** tests (`+4`), `7/7` audit axes, SSOT clean, Landing **`792.28 KB raw / 192.17 KB gz`** (`+0.00 KB raw / +0.01 KB gz`), Worker **`412.10 KB raw / 85.75 KB gz`** (`+0.00 KB`), Playwright Journeys `01, 16, 28, 30, 31, 32` **`13/13`**, idle-host `performance.spec.ts --workers=1` **`8/8`** (`LCP 1004ms`, `fullTeamsReady 2143ms`, `CLS 0.0205`, `Heap 15.4MB → 15.4MB`, `Cold TBT 122ms`, `Warm TBT 0ms`).
  - **PR #14 CI:** **10/10 PASS** (run `52552675119`: Static Analysis + 4 browsers, SonarCloud `0 New issues` / `0 Security Hotspots` / `0.0%` new dupes, Snyk, Semgrep, Vercel, Vercel Preview Comments).
  - **Vercel Preview (`dpl_8bq7JUXQCRk3uaHPPzN7bdD44o6J`) & Live Production (`dpl_BPtyVpQjGJw8j2FFpMEFVh5hjN1g`) Smoke:** **PASS** — PWA endpoints `200` with valid content types, SW `celestia-static-v1` active (`20` entries / `0` cross-origin), `Showing 131 of 131 Characters` with `Amber` visible, all 4 Phase 8 bundle markers live, `0` console/page errors, `0` failed requests, `0` broken/non-2xx images.
  - **Next Dated Milestone:** `2027-01-01` Imaginarium Theater rollover (`season-7-2-dec-pyro-hydro-geo`).

---

## 9. Phase 9 — Global Icon Health Audit (`404` → `200 OK`) + `Celestial Gift` & `Nefer` Refinement (`PR #15` · `2026-12-30`)

- **Merge Commit:** `f982536` (`Merge pull request #15 from Rizztaka/fix/phase9-icon-health-and-nefer-refinement`, preserving `c0f4599`).
- **Previous Live Deployment:** `dpl_9nYcPusgufGHKFxVxF8EFgm7HVht` (`READY` at `2026-12-30T15:32:26Z`, followed by handoff commit `7478aae` / `dpl_67j9nRsoNev95mCwnmCbDfmAsAfM`).
- **Rollback Target:** `dpl_Dv6RHFTEm8MVJroYL4Usa5Zn6JvX` (`710e9a5`) — `vercel promote dpl_Dv6RHFTEm8MVJroYL4Usa5Zn6JvX --scope crazy-rizz` *(prior code release `dpl_BPtyVpQjGJw8j2FFpMEFVh5hjN1g` / `df1be0f`)*.
- **Changes & Verified Metrics:**
  - **Global Icon Health Audit (`2,252` unique URLs via polite HEAD, concurrency `6`, `5s` timeout, retry once):** Replaced **all `188` confirmed `404` `upload-os-bbs.mihoyo.com` URLs** with verified **`200 OK` `enka.network/ui/`** URLs (`0` broken remaining):
    - **Artifacts (`66` sets / `309` unique URLs):** `90` unique `404`s (`108` occurrences) across **18** sets `15031`–`15048` (*Marechaussee Hunter* through *Heart of the Furnace*) → `90/90` `200 OK`.
    - **Weapons (`259` weapons / `258` unique URLs):** `98` unique `404`s (`99` occurrences, incl. `PrizedIsshinBlade`/`PrizedIsshinBlade2`) → `98/98` `200 OK` (synced to `src/data/weapons-core.ts`).
    - **Characters (`131` chars / `1,685` unique URLs):** `248` avatar primary/side + `1,437` talent/constellation URLs → `0` `404`s (`1,685/1,685` `200 OK`).
  - **`Celestial Gift` (`15045`) Alignment:** Added to `ARTIFACT_SET_EFFECTS` (`50 → 51` sets locked in `src/data/data-integrity.test.ts`: 2pc `{ enerRech_: 20 }`, 4pc conservative `{ teamDmgBonus: 20 }` *Light's Guidance* w/ *Witch's Homework* & *Hexerei: Secret Rite* *Mortal Hymn* `+40%` prose); intentionally omitted from `MECHANICAL_EFFECTS_REGISTRY` and disclosed via `PARTIAL_SET_MECHANIC_NOTES['Celestial Gift']`.
  - **`Nefer` *Phantasm Performance* Refinement:** Replaced `normal.param5` (*Slither* CA) with 4 direct ATK+EM *Phantasm Performance* hits (`skill.param5`–`param8`, `canReact: true` on ATK rows only to avoid double-counting Spread; **`96 → 99`** curated hits across `35` chars). Excluded Shades' 1/2/3-Hit Lunar-Bloom reaction DMG (`skill.param9`–`param11`), C1/C6 conversions, and Veil of Falsehood Burst scaling, explicitly disclosed via `PARTIAL_STELLAR_MECHANIC_NOTES['Nefer']` (now evaluated regardless of registry passives).
  - **Local Verification:** ESLint `0/0`, `tsc -b` `0`, `96/96` Vitest files / **`978/978`** tests (`+2`), `7/7` audit axes, `verify:ssot` clean (ledger preserved), `check:freshness` expected (`IT` `2d left`), Landing **`792.28 KB raw / 192.15 KB gz`** (`+0.00 KB raw / -0.02 KB gz`), Worker **`408.71 KB raw / 85.83 KB gz`** (**`-3.39 KB raw`** vs Phase 8), Playwright Journeys `01, 11, 16, 28, 30, 31, 32` **`24/24`**, idle-host `performance.spec.ts --workers=1` **`8/8`** (`LCP 1012ms`, `fullTeamsReady 2170ms`, `CLS 0.0205`, `Heap 14.5MB → 14.5MB`, `Cold TBT 234ms`, `Warm TBT 7ms`).
  - **PR #15 CI:** **10/10 PASS** (run `52780001000`: Static Analysis `1m29s`, Desktop Chromium `3m19s`, Desktop Firefox `4m6s`, Mobile Chromium `3m32s`, Mobile WebKit `6m9s`, SonarCloud `47s` — `0` New issues / `0` Security Hotspots / `0.0%` Duplication, Snyk, Semgrep `1m54s`, Vercel, Vercel Preview Comments).
  - **Vercel Preview (`dpl_43gkSSVPVHqrCQqxUAkh5GgkymDz`) & Live Production (`dpl_9nYcPusgufGHKFxVxF8EFgm7HVht`) Smoke:** **PASS** — PWA endpoints `/`, `/manifest.webmanifest`, `/icon.svg`, `/sw.js` HTTP `200` with valid content types, SW `celestia-static-v1` activated (`3–4` same-origin entries / `0` cross-origin), Preview `#artifacts?sub=encyclopedia` `363` `<img>` (`66/66` sets, `15031`–`15048` on `enka.network/ui/`, `Celestial Gift` `15045` clean) `0` broken images / `0` console errors / `0` HTTP `>= 400`, Live Production individual-filter DOM audit confirmed `15032`, `15035`, `15040`–`15048` all `complete: true` (`256×256`), `#artifacts?sub=optimizer` `0` broken images, `0` console/page errors, `0` failed requests.
  - **Next Dated Milestone:** `2027-01-01` Imaginarium Theater rollover (`season-7-2-dec-pyro-hydro-geo`).

---

## 10. Phase 10 — Jan 2027 Imaginarium Theater Rollover + v7.3 Phase II Verification + Encyclopedia Img Dimensions (`PR #16` · `2026-12-31`)

- **Merge Commit:** `92f3186` (`Merge pull request #16 from Rizztaka/data/phase10-theater-jan-2027`, preserving `a456b0a`).
- **Previous Live Code Release:** `dpl_Fs2HjjpCfbiUsdyfe4JufMUv8SGw` (`READY` at `2026-12-31T15:22:22Z`, followed by handoff commit `577f0a6` / `dpl_3fSGdGLiWonMjdnykwRfZupFrXio`).
- **Rollback Target:** `dpl_67j9nRsoNev95mCwnmCbDfmAsAfM` (`7478aae`) — `vercel promote dpl_67j9nRsoNev95mCwnmCbDfmAsAfM --scope crazy-rizz` *(prior code release `dpl_9nYcPusgufGHKFxVxF8EFgm7HVht` / `f982536`)*.
- **Changes & Verified Metrics:**
  - **Imaginarium Theater Jan 2027 (`season-7-3-jan-electro-cryo-anemo`, `provisional`):** Added half-open `[2027-01-01, 2027-02-01)` season in `src/data/theater-seasons.ts` (preserving `season-7-2-dec-pyro-hydro-geo` and all prior seasons) and registered it in `src/data/provenance-registry.ts` (`43 → 44` canonical datasets; zero `effectiveEndDate` on `DataProvenance`). Verified elements (`Electro / Cryo / Anemo`), 6 Opening Cast (`YaeMiko`, `Beidou`, `Sandrone`, `Charlotte`, `YumemizukiMizuki`, `Jahoda`), and 4 Special Guests (`Nicole`, `Durin`, `Xilonen`, `Aino`) via HoYoverse `#168359`; added `THEATER_BOSS_INFO` entries for real world bosses `Chimeric Winged Lion`, `Wavebinder`, and `Perpetual Mechanical Array` (reusing `Jadeplume Terrorshroom`); marked `status: 'provisional'` (`verifiedFields` omits `'bosses'`, zero fabricated Brilliant Blessing multipliers) because UTC is `2026-12-31` prior to `2027-01-01 04:00` server resets.
  - **Version 7.3 Phase II Banner (`banner_7_3_phase_2`, `provisional → verified`):** Verified official HoYoLAB notice `#48001187` (`Genshin Impact Official`, `uid: 1015537`, published `2026-12-31T08:00:06Z`), added `featured4StarIds: ['Prune', 'Thoma', 'Noelle']`, removed `(Provisional)` from `phaseName`, and updated `sourceUrl` + `verifiedAt: '2026-12-31'`.
  - **Artifact Encyclopedia Image Polish (`src/components/ArtifactStopView.tsx`):** Confirmed live that all `363/363` `<img>` tags already carried `loading="lazy" decoding="async"` (`35` initial `enka.network` requests at `1280×720`, not `318`). Added explicit `width`/`height` attributes (`48×48`, `16×16`, `36×36`) across the three `EncyclopediaSetCard` `<img>` tags for zero-CLS layout reservation, locked by unit test in `src/components/ArtifactStopView.test.tsx`.
  - **Local Verification:** ESLint `0/0`, `tsc -b` `0`, `96/96` Vitest files / **`979/979`** tests (`+1`), `7/7` audit axes (`44` provenance records), `verify:ssot` clean (ledger preserved), `check:freshness` (`2026-12-31` UTC) **all `ACTIVE`** (`IT` `32d left`), Landing **`795.59 KB raw / 193.16 KB gz`** (`+3.31 KB raw / +1.01 KB gz`), Worker **`412.02 KB raw / 86.81 KB gz`** (`+3.31 KB raw / +0.98 KB gz`), Playwright Journeys `01, 07, 11, 14, 16, 19, 23, 28, 30, 31, 32` **`29/29`**, idle-host `performance.spec.ts --workers=1` **`8/8`** (`LCP 1016ms`, `fullTeamsReady 2006ms`, `CLS 0.0205`, `Heap 14.5MB → 14.5MB`, `128-card 20ms`, `cold/warmLongTasks=0`).
  - **PR #16 CI:** **10/10 PASS** (run `52986011453`: Static Analysis `1m0s`, Desktop Chromium `3m1s`, Desktop Firefox `5m0s`, Mobile Chromium `3m37s`, Mobile WebKit `23m18s`, SonarCloud `36s` — `0` New issues / `0` Security Hotspots / `0.0%` Duplication / all **A**, Snyk, Semgrep `1m37s`, Vercel `dpl_Hf5RZA6cEkSTueqx38WwLzKXnhPo`, Vercel Preview Comments).
  - **Vercel Preview (`dpl_Hf5RZA6cEkSTueqx38WwLzKXnhPo`) & Live Production (`dpl_Fs2HjjpCfbiUsdyfe4JufMUv8SGw`) Smoke:** **PASS** — Live clock (`2026-12-31`) keeps `season-7-2-dec-pyro-hydro-geo` active with `season-7-3-jan-electro-cryo-anemo` selectable; at `2027-01-01T05:00:00Z` defaults to `season-7-3-jan-electro-cryo-anemo` with all 4 bosses, `hasProvisional: true`, `27/27` portraits `200 OK`; `#artifacts?sub=encyclopedia` `66` sets, `363/363` `loading="lazy" decoding="async"` + `width`/`height`, `35` initial `enka.network` reqs, `0` broken images; `#pulls` @ `2027-01-10` selects verified `7.3 P2: Nicole & Varka` with `Prune`/`Thoma`/`Noelle`; PWA endpoints HTTP `200` + `celestia-static-v1` (`3` same-origin entries / `0` cross-origin); `0` console/page/network errors.

---

## 11. Phase 11 — Energy Math v2 & Wave 3 Combat Coverage (`PR #17` · `2027-01-01`)

- **Merge Commit:** `e988245` (`Merge pull request #17 from Rizztaka/feat/phase11-energy-math-v2-and-wave3`, preserving `ae101c8`).
- **Previous Live Deployment:** `dpl_HdC3GwmRWj8guAr376X5Ff46QiEu` (`READY` at `2027-01-01`, `https://projectcelestia.vercel.app`, `https://projectcelestia-8jylayklj-crazy-rizz.vercel.app`, `29s` build; followed by handoff commit `f7fbac3` / `dpl_CBYbgMePv371Mf4QCGKXQjd9fca9`).
- **Rollback Target:** `dpl_3fSGdGLiWonMjdnykwRfZupFrXio` (`577f0a6`) — `vercel promote dpl_3fSGdGLiWonMjdnykwRfZupFrXio --scope crazy-rizz` *(prior code release `dpl_Fs2HjjpCfbiUsdyfe4JufMUv8SGw` / `92f3186`)*.
- **Changes & Verified Metrics:**
  - **Energy Math v2 (`src/engines/team-energy-evaluator.ts`, `src/engines/character-build-resolver.ts`):**
    - Expanded `ENERGY_KIT_PROFILES` **`20 → 68`** characters verified directly against `genshinsim/gcsim` `internal/characters/*/skill.go` + KQM/Wiki (leaving `Anastasya`/`Danica` honestly on `community_reference` fallback).
    - Fixed `burstEnergyCost: ?? 60` fallback via `ZERO_ENERGY_SPECIAL_BURST_IDS` (`Mavuika`, `Skirk`): strictly `effectiveCost = 0`, `isSufficient = true`, `requiredErPct = 100`, `burstUptimeFactor = 1` — even with *Shimenawa's Reminiscence* 4pc.
    - Added C1 extra E particles (`Yelan`, `Xiao`, `Shenhe`, `Sucrose`, `Xianyun`, `KaedeharaKazuha`), `Venti` A4 (`+15` flat Energy to self + PECH-priority infused allies), verified flat Energy refunds (`Jean` A4, `Durin` E, `YaeMiko` C1, `Diona` C1, `Thoma` C4, `Rosaria` C4, `Kaeya` C6, `Albedo` C1, `Arlecchino` C4, `Chevreuse` C1, `Furina` C4, `Navia` C1, `Citlali` C4, `Kinich` C4, `Mualani` C4, `Varesa` C2, `Ganyu` C1, `Faruzan` C4, `KujouSara` A4, `Cyno` C4, `Danica` C1, `Aino` C4, CR-weighted `Escoffier` C4; `TravelerCryo` C1 honestly omitted).
    - Added **CRIT-weighted Favonius math** (`p = 1 - (1 - CR * refBaseChance)^hits`, `R1..R5` `60/70/80/90/100%`, CD `12/10.5/9/7.5/6s`) and **refinement- & multi-hit-exact Sacrificial math** (`R1..R5` `40/50/60/70/80%`, CD `30/26/22/19/16s` replacing hardcoded `*= 1.5`).
  - **Wave 3 Verified Combat Coverage (`mechanical-effects.ts`, `talent-action-map.ts`, `mechanical-effects-resolver.ts`, `team-combat-evaluator.ts`, `gcsim-adapter.ts`):**
    - `MECHANICAL_EFFECTS_REGISTRY` **`171 → 212`** (`+41`: `166` `verified_data` / `46` `community_reference`; **`35 → 58` unique chars** — added **23** new chars + `Zhongli` A4 Burst; `Tartaglia` omitted honestly).
    - Fixed `flatDamageAdd` element-filter leakage in `team-combat-evaluator.ts` (`Shenhe` *Icy Quills* scoped strictly to Cryo teammates); added attack-type scopes (`char_aino_a4_burst`, `char_cyno_a4_na`, `char_xianyun_a4_plunge`, `char_zhongli_a4_burst`) and non-snapshotting guards (`char_skirk_c2_atk`, `char_shenhe_e_quill`, `char_emilie_a4_dmg`, `char_escoffier_c1_cryo_cd`, `char_xianyun_a4_plunge`).
    - `CURATED_CHARACTER_HITS` **`35 → 60` chars (`99 → 205` hits, `+106`)** with `0` mismatched `paramKey`s (extended `talent-action-map.test.ts` for dual ATK+DEF `Chiori` and `Wreath Arrow`/`Clusterbloom` `Tighnari`).
    - `CHAR_ID_TO_GCSIM` **`38 → 61`** (`+23` verified against `genshinsim/gcsim` `pkg/shortcut/character.dm.go`).
    - Updated [m13-mechanical-coverage.md](../reports/m13-mechanical-coverage.md).
  - **Local Verification:** ESLint `0/0`, `tsc -b` `0`, `96/96` Vitest files / **`985/985`** tests (`+6`), `7/7` audit axes (`44` provenance records), `verify:ssot` clean, `check:freshness` (`2027-01-01` UTC) **all 4 `ACTIVE`** (`IT` `31d left`), Landing **`795.59 KB raw / 193.16 KB gz`** (`+0.00 KB`), Worker **`412.02 KB raw / 86.80 KB gz`** (`+0.00 KB raw / -0.01 KB gz`), Playwright Journeys `01, 16, 28, 30, 31, 32` **`13/13`** (`37.6s`), idle-host `performance.spec.ts --workers=1` **`8/8`** (`46.1s`; `LCP 1116ms`, `CLS 0.0205`, `Heap 17.4MB → 17.4MB`, `cold/warmLongTasks=0`, `128-card 32ms`).
  - **PR #17 CI:** **10/10 PASS** (run `53132757984`: Static Analysis `1m12s`, Desktop Chromium `3m23s`, Mobile Chromium `3m24s`, Desktop Firefox `4m3s`, Mobile WebKit `8m33s`, SonarCloud `32s` — `0` New issues / `0` Security Hotspots / `0.0%` Duplication / Reliability·Security·Maintainability all **A**, Snyk, Semgrep `1m42s`, Vercel `dpl_72Co73sx3mB2TDUPc2utimV2AdZT`, Vercel Preview Comments).
  - **Vercel Preview (`dpl_72Co73sx3mB2TDUPc2utimV2AdZT`) & Live Production (`dpl_HdC3GwmRWj8guAr376X5Ff46QiEu`) Smoke:** **PASS** — PWA endpoints `/manifest.webmanifest`, `/icon.svg`, `/sw.js` HTTP `200` (same-origin + `response.type === 'basic'`); Demo Mode ON `48/48` visible images `0` broken (`10/10` `enka.network` `200` on prod, `88/88` on preview); `#team-optimizer` + `Weapon What-If` (`12` candidate rows incl. `Favonius Lance`) computed cleanly with `0` console/page/HTTP `>= 400` errors.
  - **Next Dated Milestones:** Live boss confirmation for `season-7-3-jan-electro-cryo-anemo` (`provisional → verified`, completed in Phase 12 / PR #18), `2027-01-05` Phase II banner launch, and `2027-01-16` Spiral Abyss *Crowning Moon* rollover (`cycle-7-3` → `cycle-7-3-p2`).

---

## 12. Phase 12 — Live Jan 2027 Imaginarium Theater & Enka v7.3 ID Verification (`PR #18` · `2027-01-01` — Current Live)

- **Merge Commit:** `4721237` (`Merge pull request #18 from Rizztaka/data/phase12-verify-jan-2027-theater`, preserving `2da3cce`).
- **Live Deployment:** `dpl_4BCdV8pkALGErnyqpQ7ANJ6vT3DY` (`READY` at `2027-01-01`, `https://projectcelestia.vercel.app`, `https://projectcelestia-iqhbpchgc-crazy-rizz.vercel.app`).
- **Rollback Target:** `dpl_CBYbgMePv371Mf4QCGKXQjd9fca9` (`f7fbac3`) — `vercel promote dpl_CBYbgMePv371Mf4QCGKXQjd9fca9 --scope crazy-rizz` *(prior code release `dpl_HdC3GwmRWj8guAr376X5Ff46QiEu` / `e988245`)*.
- **Changes & Verified Metrics:**
  - **Imaginarium Theater Jan 2027 (`season-7-3-jan-electro-cryo-anemo`, `provisional → verified`):** Confirmed live across HoYoverse `#168359`, HoYoLAB Official `#47807626`, Genshin Impact Wiki (`Imaginarium Theater/Seasons/2027-01-01`, rev `2027-01-01T02:41:59Z`), `allthings.how`, `insider-gaming.com`, `bittopup.com`, `genshin-build.com`, and HoYoLAB `#48016946`. Confirmed Elements (`Electro / Cryo / Anemo`), 6 Opening Cast (`YaeMiko`, `Beidou`, `Sandrone`, `Charlotte`, `YumemizukiMizuki`, `Jahoda`; `+20% Max HP/ATK/DEF`), 4 Special Guests (`Nicole`, `Durin`, `Xilonen`, `Aino`), and Act 3/6/8/10 bosses (**Jadeplume Terrorshroom Lv.90**, **Chimeric Winged Lion Lv.92**, **Wavebinder Lv.95**, **Perpetual Mechanical Array Lv.100**). Updated `blessingSummary` with the 3 reaction pairings (**Superconduct** / *Stellar-Conduct*, **Stormgale** Electro Swirl / *Stellar Swirl*, **Frostsquall** Cryo Swirl / *Stellar Swirl*) with **zero fabricated multipliers** (numeric values omitted until Wiki `Events` reconciles Stellar wording). Added `'bosses'` to `verifiedFields`, `verifiedAt: '2027-01-01'`, `verificationMethod: 'theorycraft_consensus'`, and removed `· Provisional Bosses` from `name`.
  - **Enka v7.3 Registry (`enka_id_map_v7_3`, `provisional → verified`):** Directly confirmed `10000147` (`Danica`, Electric/Claymore, `SkillOrder: [11471, 11472, 11475]`) and `10000149` (`Anastasya`, Ice/Bow, `SkillOrder: [11491, 11492, 11495]`) in `EnkaNetwork/API-docs` `store/gi/avatars.json` (commit `6e70e46`, `2026-12-16`, `"GI 7.3"`; noting legacy `store/characters.json` stopped at v6.2 `a620e45`). Updated `sourceUrl` to the GitHub blob URL and `verifiedAt: '2027-01-01'`.
  - **Unchanged Items:** `banner_7_3_phase_2` (`2027-01-05`) already `verified` (`HoYoLAB #48001187`); `cycle-7-3` Spiral Abyss F12 remains `provisional` pending direct in-game check before `2027-01-16` *Crowning Moon* rollover. Updated `docs/beta/v7-3-readiness.md`, `src/services/data-freshness.test.ts`, and `src/services/recommendation-reliability.test.ts`.
  - **Local Verification:** ESLint `0/0`, `tsc -b` `0`, `96/96` Vitest files / **`985/985`** tests (`44.25s`), `7/7` audit axes (`44` provenance records, zero `effectiveEndDate`), `verify:ssot` clean (zero content diff, ledger preserved), `check:freshness` (`2027-01-01` UTC) **all 4 `ACTIVE`** (`IT` `31d left`), Landing **`796.40 KB raw / 193.60 KB gz`** (`+0.81 KB` from verified evidence/blessing prose), Worker **`412.83 KB raw / 87.21 KB gz`** (`+0.81 KB`), Playwright (`Desktop Chromium`, Journeys `07`, `19`, `23`) **`4/4`** (`13.2s`).
  - **PR #18 CI:** **10/10 PASS** (run `53139422288`: Static Analysis `1m13s`, Desktop Chromium `3m4s`, Mobile Chromium `3m40s`, Desktop Firefox `4m19s`, Mobile WebKit `5m50s`, SonarCloud `33s` — `0` New issues / `0` Security Hotspots / `0.0%` Duplication / Reliability·Security·Maintainability all **A**, Snyk, Semgrep `1m31s`, Vercel `dpl_9FzDHB9KmEpZYgAwDgaj9XuvocU6`, Vercel Preview Comments).
  - **Vercel Preview (`dpl_9FzDHB9KmEpZYgAwDgaj9XuvocU6`) & Live Production (`dpl_4BCdV8pkALGErnyqpQ7ANJ6vT3DY`) Smoke:** **PASS** — PWA endpoints `/`, `/manifest.webmanifest`, `/icon.svg`, `/sw.js` HTTP `200` with valid content types, SW `celestia-static-v1` (`16` entries / `0` cross-origin); `#endgame` defaults to `season-7-3-jan-electro-cryo-anemo` (`Version 7.3 · January 2027 (Electro / Cryo / Anemo)` without `Provisional Bosses`), `Verification: Verified` (`2027-01-01`, incl. `bosses`), all 4 bosses + all 3 Brilliant Blessing reaction pairings rendered live with Demo Mode ON, `40/40` images `0` broken, `0` console/page/HTTP `>= 400` errors.
  - **Next Dated Milestones:** `2027-01-05` Phase II banner launch (`banner_7_3_phase_2`, already `verified`) and `2027-01-16` Spiral Abyss *Crowning Moon* rollover (`cycle-7-3` → `cycle-7-3-p2`).
