# Project Celestia — M14 UX Specification, Personas & User Journeys

- **Date:** 2026-12-12
- **Milestone:** **M14 — Product Polish and Controlled Beta (`M14.1`)**
- **Baseline:** `D:\Genshin Personal\project-celestia` (`7ff565b`, Version `7.2`)

---

## 1. Primary User Personas (`4.1.1`)

| Persona | Profile | Primary Needs | Complexity Preference |
| :--- | :--- | :--- | :--- |
| **Beginner Explorer** | New or casual Genshin player unfamiliar with `uRV`, `PMF`, or `gcsim` | Immediate understanding of what Celestia does, safe Demo sandbox vs. UID/GOOD entry, plain-English recommendations, zero jargon overload | **Basic** summaries first; expandable help & glossary on demand |
| **Regular Planner** | Mid-to-late-game player preparing teams, Resin farming, and Abyss/Theater | Fast switching across `Best Teams`, `Artifact Stop`, `Team Optimizer`, `Pull Advisor`, `Endgame Helper`, and `My Roster`; URL reload/back continuity; clear Next Action guidance | **Detailed** view (default for M14 compatibility + clarity): stat targets, slot swaps, ER readiness, Resin ROI |
| **Advanced Theorycrafter** | Min-maxer with large GOOD JSON inventories (`400–3,000+` pieces) | Full mechanical effect attribution, reaction shares, Sheet vs. Combat-buffed target bands, M9 provenance/confidence contracts, `gcsim` `.txt` export, and sanitized diagnostics | **Advanced** progressive-disclosure layer without cluttering beginner defaults |

---

## 2. Primary User Journeys (`4.1.2`)

1. **First-Time Entry:** Lands on `Best Teams` -> sees non-blocking `OnboardingGuideCard` explaining Celestia's 4 core answers + Demo Mode vs. UID Sync vs. GOOD Import -> never blocked by mandatory gates.
2. **Account / Mode Setup:** Toggles `Demo ON/OFF` for isolated sandbox exploration or opens `Data & Privacy` / `Backup & Restore` to inspect local-only `localStorage` rules.
3. **Roster Import:** Uses topbar `Enter UID... -> Sync` (public Enka showcase roster merge) or `My Roster -> Import/Export GOOD JSON` (full artifact + weapon + character import with pre-apply diff & backup).
4. **Character Inspection:** Clicks any character portrait or `Kit Profile` to view Lv.1–15 scaling, constellations, weapon rankings, and rotation profile inside `CharacterDetailModal`.
5. **Equipment Management:** Resolves weapon conflicts via `Armory` modal (`WeaponConflictModal`) or inspects/edits per-slot artifact pieces.
6. **Team Creation:** Browses `Best Teams` (`TeamGeneratorView`), filters by Main Carry, inspects synergy/anti-synergy/comfort scores, and clicks `"Optimize Team Artifacts →"` to jump directly into the Team Optimizer with that 4-character squad.
7. **Build Evaluation:** Evaluates single-character builds in `Artifact Stop` (clearly framed as an isolated stat heuristic `uRV`) and jumps to the 4-character Team Optimizer for team-wide DPS + ER evaluation.
8. **Team-Aware Artifact Optimization:** Configures 4 slots, objective (`Balanced` default), and optional locks/borrowing -> runs async worker search -> inspects `Simulated Proposal` vs. `Currently Equipped`, `Basic / Detailed / Advanced` explanations, M9 reliability banner, and applies safely via `TeamOptimizerApplyModal` with one-click rollback.
9. **Farming Planning:** Reviews `Team-Wide Resin ROI & Stop-Farming Advisor` (shared domains, Strongbox/Elixir/Dust guidance, stop thresholds).
10. **Abyss & Endgame Preparation:** Uses `Endgame Helper` (`Imaginarium Theater` vigor draft + `Spiral Abyss Floor 12` dual teams & shield counters).
11. **Progression / Pull Planning:** Uses `Pull Advisor` (`PullBudgetCard`, Capturing Radiance + 4★ Markov distribution modal, and Wish Assumptions modal).
12. **Returning User Navigation:** Reloads or uses Back/Forward via URL hash routes (`#teams`, `#team-optimizer`, `#artifacts`, `#pulls`, `#endgame`, `#roster`) without losing active workspace context.

---

## 3. Team Optimizer Information Hierarchy (`4.1.4`)

1. **Selected Team & Mode** (4 slots + Saved/Quick Presets)
2. **Proposal vs. Equipped Status** (`Simulated Proposal — Not Yet Applied` vs. `Already Equipped`)
3. **M9 Reliability & Limitations** (`RecommendationReliabilityBanner` + `unsupportedMechanics`)
4. **Optimization Objective & Core Summary** (`Practical Team DPS`, `Rotation ER Sufficiency`, `Team Comfort`, Plain-English Explanation)
5. **Current vs. Proposed Comparison & Apply/Rollback Controls**
6. **Team-Adjusted Stat Targets & Slot Swaps** (`Detailed` + `Basic` summary)
7. **Resin ROI & Multi-Character Domain Synergies**
8. **Advanced Mechanical Breakdowns, Assumptions & `gcsim` Export** (`Advanced` tab)

---

## 4. Friction Reduction & Per-Screen Usability Acceptance Criteria (`4.1.3`, `4.1.5`)

- **Friction Fixes:** Surface `Team Artifact Optimizer` via contextual `"Optimize Team Artifacts →"` CTAs and `#team-optimizer` deep-links; reframe legacy `Roll Value` so it never contradicts team DPS advice; standardize headers/empty-states via shared `src/components/ui/` primitives; fix mobile bottom nav `Roster` badge DOM order (`OBS-M13-02`); separate `Basic / Detailed / Advanced` disclosure defaulting to `Detailed` so existing workflows remain fast and regressions stay zero.
- **Screen Acceptance Criteria:**
  - Every primary screen displays a clear `PageHeader` (purpose + active reliability/context) and actionable empty state when inputs are missing.
  - Proposed builds in `TeamOptimizerResultsPanel` always carry an explicit non-applied badge until committed through `TeamOptimizerApplyModal`.
  - Errors and storage warnings state what happened and provide recovery (`Retry`, `Open Backup & Export`, `Rollback`).
  - Destructive resets (`ResetScope` in `AccountBackupModal`) require explicit confirmation and preserve atomic rollback snapshots where applicable.
