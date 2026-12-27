# Version 7.3 Rollover Readiness Tracker

- **Updated Date:** 2026-12-26 (10 days after Version 7.3 *"The World She Loves"* went live on `2026-12-16`; 6 days before the `2027-01-01` Imaginarium Theater reset)
- **Active App Baseline:** Version `7.3` (`src/data/game-version.ts`, `releaseDate: 2026-12-16`, `phase1EndDate: 2027-01-05`, `phase2EndDate: 2027-01-26`)
- **M9 Policy Status:** **Version 7.3 live rollover executed with zero fabricated fields.** Items still awaiting live confirmation (Phase 2 notice/4★ roster, direct in-game check of `cycle-7-3` Local Legend variants, `EnkaNetwork/API-docs` v7.3 merge, and Jan 1 Imaginarium Theater bosses) are explicitly marked `provisional` or held pending confirmation.

## Post-Rollover Verified vs Remaining Matrix

| Category | Status | Rollover State / Details | Primary Sources |
| :--- | :--- | :--- | :--- |
| **Game Version (`7.3`)** | **Verified** | *"The World She Loves"* (`2026-12-16`, P1 end `2027-01-05`, P2 end `2027-01-26`) committed in `src/data/game-version.ts`. | HoYoverse [`#168359`](https://genshin.hoyoverse.com/en/news/detail/168359), [`#168308`](https://genshin.hoyoverse.com/en/news/detail/168308) |
| **Phase 1 Banners (`banner_7_3_phase_1`)** | **Verified** | `2026-12-16` – `2027-01-05`: **Anastasya** (`Silverdawn`), **Danica** (`TorrentsOfSpring`), 4★ **Alyosha / Layla / Sucrose**. | HoYoverse [`#168308`](https://genshin.hoyoverse.com/en/news/detail/168308) |
| **Phase 2 Banners (`banner_7_3_phase_2`)** | **Provisional** | `2027-01-05` – `2027-01-26`: **Nicole** (`AngelosHeptades`) & **Varka** (`GestOfTheMightyWolf`) reruns added as `status: 'provisional'`. Pending official Phase II Event Wish notice & featured 4★ roster. | HoYoverse Special Program [`#167569`](https://genshin.hoyoverse.com/en/news/detail/167569), community trackers (`prydwen.gg`, `gamingonphone.com`) |
| **New Characters (`128` → `130`)** | **Verified** | **Anastasya** (`10000149`, 5★ Cryo Bow: `12,736 HP / 356 ATK / 779 DEF / +38.4% CRIT DMG`, *Frostcrown Revival*) and **Danica** (`10000147`, 5★ Electro Claymore: `13,042 HP / 337 ATK / 776 DEF / +28.8% ATK`, *Winter Palace's Attendant Shadow*) — complete talents, C1–C6, Lv.1–15 scaling JSONs, rotations, and live `enka.network/ui/` icons (`200 OK`). Prior `+19.2% CRIT Rate` Anastasya conflict rejected. | `theBowja/genshin-db` v7.3, `gi.yatta.moe`, HoYoverse `#168359`/`#168308`, Genshin Impact Wiki, `prydwen.gg` |
| **New Weapons (`256` → `259`)** | **Verified** | **Silverdawn** (`15517`, 5★ Bow, `674 / 44.1% CD`), **Torrents of Spring** (`12517`, 5★ Claymore, `741 / 16.5% ATK`), and **Blazing Lionfang** (`12438`, 4★ event Claymore, `510 / 45.9% ER`) — complete R1–R5 passives and `enka.network/ui/` icons (`200 OK`). | `theBowja/genshin-db` v7.3, `gi.yatta.moe`, HoYoverse `#168359`, `icy-veins.com` |
| **New Artifact Sets (`64` → `66`)** | **Verified** | **Epochal Advent** (`15049`) & **Empyrean Sojourn** (`15050`) from Domain *Shadow-Tarnished Scars* — verbatim 2pc/4pc bonuses, all 5 pieces, and `enka.network/ui/` icons (`200 OK`). Combat sets: `37` → `39`. *(Note: conditional 4pc entries in `mechanical-effects.ts` remain a separate future modeling task.)* | HoYoverse `#168359`, `theBowja/genshin-db` v7.3, `gi.yatta.moe` |
| **Enka IDs (`124` → `126`)** | **Provisional** | `10000147: 'Danica'` & `10000149: 'Anastasya'` added to `ENKA_ID_MAP` (matching vacant slots around `10000148: 'Alyosha'` and `10000150: 'Odette'`). Marked `provisional` until `EnkaNetwork/API-docs` merges v7.3. | `theBowja/genshin-db` v7.3, `gi.yatta.moe` |
| **Spiral Abyss Floor 12 (`cycle-7-3`)** | **Provisional** | Active `2026-12-16` – `2027-01-16` (**Glistening Moon**; H1 Stellar Glimmer DMG +75%, H2 Active Anemo DMG +75%). Exact Ley Line/dates verified via `#167187`; lineup via Wiki; HPs via GenshinLab/LunaBase/`yatta.moe` curve (`64.524` exact constant); `Watcher: Fallen Vigil` (`5,178,868`) derived from `hp_ratio=24 × curve × 64.524` (`15 × 345,258`); `Battle-Hardened Chimeric Volkodlak Archer` RES (`-20% Pyro / 40% Cryo,Geo,Dendro / 10% others`) via `gcsim.app`. Marked `provisional` pending direct in-game confirmation. Next cycle (`Crowning Moon`) starts `2027-01-16` (`#168359`). | HoYoverse [`#167187`](https://genshin.hoyoverse.com/en/news/detail/167187), Wiki, `yatta.moe`, `genshinlab.com`, `gcsim.app` |
| **Imaginarium Theater (`2027-01-01`)** | **Held (Active Dec Season Kept)** | `season-7-2-dec-pyro-hydro-geo` stays active through `2026-12-31` (`2027-01-01` half-open, NOT expired). Official `2027-01-01` reset confirmed via `#168359`: **Electro / Cryo / Anemo**; Opening Cast: **Yae Miko, Beidou, Sandrone, Charlotte, Yumemizuki Mizuki, Jahoda**; Special Guests: **Nicole, Durin, Xilonen, Aino**. Acts 3/6/8/10 bosses are NOT in `#168359` — add season on `2027-01-01` after live confirmation. | HoYoverse [`#168359`](https://genshin.hoyoverse.com/en/news/detail/168359) |

## Freshness Guard Snapshot (2026-12-26)

- `CURRENT_VERSION_INFO.phase2EndDate`: `2027-01-26` (**31d left · ACTIVE**)
- `BANNER_PHASES` latest (`banner_7_3_phase_2`): `2027-01-26` (**31d left · ACTIVE**)
- `ABYSS_CYCLES` latest (`cycle-7-3`): `2027-01-16` (**21d left · ACTIVE**)
- `THEATER_SEASONS` latest (`season-7-2-dec-pyro-hydro-geo`, half-open): `2027-01-01` (**6d left · SOON**)

## Remaining Follow-Ups

1. **On `2027-01-01`:** Verify live Imaginarium Theater Acts 3/6/8/10 bosses (Electro/Cryo/Anemo) and add `season-7-3-jan-electro-cryo-anemo` (plus any new `THEATER_BOSS_INFO` records).
2. **On `2027-01-05`:** Upgrade `banner_7_3_phase_2` provenance to `verified` with HoYoverse's Phase II Event Wish URL and featured 4★ characters.
3. **When `EnkaNetwork/API-docs` updates:** Confirm `10000147` / `10000149` and promote `enka_id_map_v7_3` to `verified`.
4. **On `2027-01-16`:** Roll `cycle-7-3` → `cycle-7-3-p2` (*Crowning Moon*, F12 H1 Superconduct +200% / Stellar-Conduct +75%, H2 Swirl +75% elemental DMG per `#168359`) once monster lineup publishes.
5. **Future Theorycrafting Pass:** Add conditional 4pc entries for `Epochal Advent` / `Empyrean Sojourn` and Anastasya/Danica weapon/kit rules into `src/data/mechanical-effects.ts` + `artifact-weights.ts`.
