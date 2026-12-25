# Version 7.3 Rollover Readiness Tracker

- **Checked Date:** 2026-12-25 (9 days after Version 7.3 *"The World She Loves"* went live on `2026-12-16`; 7 days before the `2027-01-01` Imaginarium Theater reset)
- **Active App Baseline:** Version `7.2` (`src/data/game-version.ts`, `phase2EndDate: 2026-12-15`)
- **M9 Policy Decision:** **Rollover intentionally paused — zero fabricated fields committed.** Per [version-update-playbook.md](../checklists/version-update-playbook.md) and M9 provenance invariants, a Version 7.3 rollover PR should only land once every required authoritative field below is verified against canonical sources.

## Verified vs Still-Missing Matrix

| Category | Verified / Publicly Reported (as of 2026-12-25) | Still Missing / Needs Authoritative Confirmation Before Commit |
| :--- | :--- | :--- |
| **Game Version & Banner Windows** | v7.3 *"The World She Loves"* launched `2026-12-16`. Phase 1: **Anastasya** (5★ Cryo Bow) & **Danica** (5★ Electro Claymore). Phase 2: `2027-01-05` – `2027-01-26` (reported reruns: Nicole & Varka). | Resolved official `genshin.hoyoverse.com/en/news/detail/...` URLs (not search redirects); Phase 1 exact end timestamp (`2027-01-05`) and featured 4★ roster for Phases 1 & 2; Weapon Banner featured 5★/4★ keys. |
| **New Character Lv.90 Stats** | Community database listings exist: **Danica** (HP `13,042`, ATK `337`, DEF `776`, ATK% `+28.8%` via `yatta.moe`); **Anastasya** (HP `12,736`, ATK `356`, DEF `779`, CRIT Rate `+19.2%` via `gamewith.net`/`icy-veins.com`). | Cross-check both characters directly against in-game/official `genshin-db` or Enka asset tables; confirm exact Ascension 0/90 curves and canonical character IDs (`Anastasya`, `Danica`). |
| **Talent Scaling (Lv.1–15) & C1–C6 Kits** | High-level kit descriptions reported (Danica: *Canon of Cleanliness*, *Scouring Anchor*, *Rite to Cleanse the World*, *Stellar-Conduct* conversion; Anastasya: dual on-field/off-field Cryo Bow kit). | Complete numeric **Lv.1–15 talent scaling arrays** (`src/data/talent-scaling/`), exact **C1–C6** multipliers/energy/CDs, Elemental Burst energy costs, cooldowns, rotation profiles (`src/data/character-rotations.ts`), and `mechanical-effects.ts` entries. |
| **Enka IDs & Icon Assets** | Not yet checked in live Enka metadata repo. | Verified numeric `avatarId` mappings for `ENKA_ID_MAP` (`src/services/enka.ts`), exact weapon `itemId`s, and HoYoverse/Enka icon filenames. |
| **Weapons & Artifacts** | Signature/new weapon names referenced in Phase 1 news/guides. | Exact R1–R5 Base ATK, substat values, passive curves, `itemId`s, and any new v7.3 artifact sets (2pc/4pc bonuses + `artifact-weights.ts` roll calibration). |
| **Spiral Abyss Floor 12 (`cycle-7-3`)** | Lineup reported: 12-1 (Lv.95) *Chimeric Winged Lion* (~4.70M HP) / *Watcher: Fallen Vigil*; 12-2 (Lv.98) *Immortal Construct* (~7.58M HP) / *Battle-Hardened Glacial Wolf*; 12-3 (Lv.100) *Battle-Hardened Chimeric Volkodlak Archer* / *Primo Geovishap (Cryo)*. Partial RES states noted for Lion & Construct. | Complete exact integer **HP** values for all 6 chambers (missing exact HP for 12-1 H2, 12-2 H2, 12-3 H1, 12-3 H2), complete **8-element `baseRes`** tables (`Pyro/Hydro/Anemo/Electro/Dendro/Cryo/Geo/Physical`) for base & stunned states, exact `effectiveStartDate`/`effectiveEndDate`, and Ley Line disorder wording. |
| **Imaginarium Theater (Jan 2027)** | Reset date `2027-01-01`; Elements: **Electro / Cryo / Anemo**; Opening Cast: Yae Miko, Beidou, Sandrone, Charlotte, Yumemizuki Mizuki, Jahoda; Special Guests: Nicole, Durin, Xilonen, Aino (`timesaver.gg`). | Live server confirmation on `2027-01-01` of **Acts 3, 6, 8, and 10 bosses** (currently community-previewed only: *Jadeplume Terrorshroom*, *Chimeric Winged Lion*, *Wavebinder*, *Perpetual Mechanical Array*) plus `THEATER_BOSS_INFO` entries for any new bosses. |

## Freshness Guard Snapshot (2026-12-25)

Run `pnpm run check:freshness` anytime (or `--strict` in a release gate) to inspect days remaining/expired against the active `7.2` SSOT schedules:

- `CURRENT_VERSION_INFO.phase2EndDate`: `2026-12-15` (**10d expired**)
- `BANNER_PHASES` latest (`banner_7_2_phase_2` / `banner_7_2_natlan_chronicled`): `2026-12-15` (**10d expired**)
- `ABYSS_CYCLES` latest (`cycle-7-2`): `2026-12-16` (**9d expired**)
- `THEATER_SEASONS` latest (`season-7-2-dec-pyro-hydro-geo`, half-open): `2027-01-01` (**7d left**)

## Rollover PR Checklist

1. Confirm official HoYoverse article URLs, `genshin-db` / Enka game-data exports, and post-`2027-01-01` live Theater bosses.
2. Update `src/data/game-version.ts`, `banners.ts`, `abyss-schedules.ts`, `theater-seasons.ts`, `characters.ts`, `weapons.ts`, `talent-scaling/`, `character-rotations.ts`, `provenance-registry.ts`, and `src/services/enka.ts` (`ENKA_ID_MAP`).
3. Run `node scripts/sync-core-datasets.mjs`, `pnpm run audit:data`, `pnpm run verify:ssot`, `pnpm run check:freshness -- --strict`, `pnpm run test:win`, `pnpm run build`, and `pnpm run check:budget`.
