# Project Celestia — Canonical Terminology Glossary

| Term | Plain-Language Meaning | Technical / Formula Context |
| :--- | :--- | :--- |
| **ER Requirement** | Minimum Energy Recharge needed so every teammate reliably casts Burst on cooldown every rotation. | Computed from particle generation, element catch ratios (same/off-element/clear), Favonius procs, and flat energy refunds (`team-energy-evaluator.ts`). |
| **Rotation Damage / Practical DPS** | Expected team damage per second over one complete 4-character skill/burst cycle, accounting for ER reliability. | Blends theoretical rotation DPS with ER shortfall penalties and buff uptime windows (`team-combat-evaluator.ts`). |
| **Theoretical Peak DPS** | Ceiling damage per second assuming ideal execution without comfort or ER penalties. | Shown alongside Practical DPS so players see trade-offs between glass-cannon and reliable builds. |
| **Buff Uptime** | Fraction of a rotation during which a temporary buff (e.g., Bennett ATK, Noblesse, Viridescent Shred) applies to a hit. | Modeled on the deterministic action timeline with snapshot-on-cast vs. dynamic-tick rules (`mechanical-effects-resolver.ts`). |
| **Reaction Ownership** | Which character triggers Vaporize, Melt, Quicken, Bloom, or Swirl and supplies the Elemental Mastery & level multiplier. | Determines whether EM and reaction DMG bonuses scale a hit (`combat-formulas.ts`). |
| **Diminishing Returns** | Point where stacking more of a stat (or farming the same domain) yields smaller relative DPS gains per Resin spent. | Shown on both the single-character PMF curve and Team-Adjusted Stat Target `DR` bands. |
| **Resin ROI** | Expected team DPS improvement per 1,000 Resin invested in a domain, Strongbox, Elixir, or Dust reshape. | Combines slot upgrade probability PMFs with marginal team DPS sensitivity (`team-resin-roi.ts`). |
| **Single-Char Stat Heuristic (uRV)** | Useful Roll Value — counts weighted substat rolls on one character's artifacts in isolation. | Helpful for quick piece screening, **not** a substitute for 4-character Team Optimizer DPS + ER checks. |
| **Confidence / Reliability** | M9 trust classification (`Verified`, `Estimated / Qualified`, `Historical`, `Unsupported`) backed by provenance data. | Governed strictly by `recommendation-reliability.ts` (`isActionable` = safe for live-game action today). |
| **Data Freshness** | Whether banner, Abyss, or Theater schedule data is currently active, upcoming, expired, or version-bound. | Resolved from canonical schedules against `CURRENT_GAME_VERSION` (`data-freshness.ts`). |
| **Approximation** | Calculation using role-calibrated defaults because a kit/weapon passive lacks full structured mechanical rules. | Always flagged via `unsupportedMechanics` and M9 `qualified` / `isActionable: false` status. |
