# Project Celestia — Information Architecture & Navigation Specification (M14.3)

## 1. Feature Grouping & Primary Navigation
| Primary Tab | Hash Route | Contained Features |
| :--- | :--- | :--- |
| **Best Teams** | `#teams` (alias `#overview`) | Instant 4-character synergy recommendations, inline Getting Started checklist (`OnboardingGuideCard`), weapon swap helper, and direct `"Optimize Team Artifacts →"` handoff |
| **Pull Advisor** | `#pulls` | Account-aware banner ROI, Wish Budget & pity state, Capturing Radiance + 4★ Markov distribution modal, Wish Model Assumptions modal |
| **Endgame Helper** | `#endgame` | Imaginarium Theater (Visionary) vigor draft & Spiral Abyss Floor 12 dual-team solver |
| **Artifact Stop** | `#artifacts`, `#team-optimizer`, `#artifacts?sub=encyclopedia` | Single-Character Resin & Roll Value heuristic (`optimizer`), **Team-Aware 4-Character Artifact Optimizer** (`team_optimizer`), and Master 64-Set Encyclopedia (`encyclopedia`) |
| **My Roster** | `#roster` (alias `#account`) | 128-character ownership, GOOD JSON import/export, Armory quick access, empty-state import guide |

## 2. Contextual Cross-Feature Links & Browser History
- **Best Teams → Team Optimizer:** Each 4-character recommendation card exposes `"Optimize Team Artifacts →"`, deep-linking to `#team-optimizer?team=ID1,ID2,ID3,ID4` and preloading those 4 characters in `TeamOptimizerView`.
- **Single-Char Artifact Stop → Team Optimizer:** The `ArtifactStopView` header & stat-heuristic card link directly to the 4-character Team Optimizer so players do not treat isolated Roll Value (`uRV`) as team DPS truth.
- **Browser Back/Forward & Invalid Routes:** `App.tsx` synchronizes `hashchange` events via `parseNavigationHash()`, validating `team=` IDs against `CANONICAL_CHARACTER_IDS` and falling back safely to `#teams` for unrecognized hashes.
