# Project Celestia — Design System Reference (M14.2)

- **Appearance Mode:** Dark-only (`color-scheme: dark` in `src/index.css`) to maintain consistent high-contrast readability across dense character/artifact/chart surfaces.
- **Design Tokens (`src/index.css` `:root`):**
  - Surfaces: `--bg-primary` (`#0a0b0e`), `--bg-inset` (`#0e1019`), `--bg-surface` (`#121420`), `--bg-surface-elevated` (`#1a1e2e`)
  - Borders: `--border-subtle` (`#24293d`), `--border-strong` (`#323954`)
  - Typography: `--font-sans` (`Plus Jakarta Sans`), `--font-serif` (`Cinzel` for primary headings/brand), `--text-main` (`#f0ede6`), `--text-secondary` (`#c4c9d6`), `--text-muted` (`#9ba1b0`)
  - Accent & Focus: `--gold-primary` (`#d4af37`), `--gold-hover` (`#f3cf58`), `--focus-ring` (`#f3cf58`, 2px outline + 2px offset)
  - Status Tokens: `--status-success-*`, `--status-warning-*`, `--status-danger-*`, `--status-info-*` (always paired with explicit text/icons, never color alone)
- **Shared Primitives (`src/components/ui/` — direct file imports, no barrel re-exports to protect M11 bundle isolation):**
  - `PageHeader.tsx`: Standardized top view header with eyebrow, `<h1>`, subtitle, badge slot, and actions slot.
  - `SectionCard.tsx`: Consistent surface card (`rounded-2xl`, `border-subtle`, `p-4 sm:p-5`).
  - `EmptyState.tsx`: Centered actionable empty state with primary/secondary `>= 44px` mobile buttons.
  - `StatusBadge.tsx`: Semantic status pill (`neutral | gold | success | warning | danger | info`).
  - `DetailLevelTabs.tsx`: Accessible `role="tablist"` switcher for `Basic / Detailed / Advanced` progressive disclosure.
- **Accessibility & Motion Rules:**
  - Minimum `44px` mobile tap targets (`36px` desktop compact controls).
  - Visible text in buttons must precede/match accessible name prefixes (WCAG 2.5.3 `label-content-name-mismatch`, e.g., mobile `Navbar` `Roster` badge placed after `{tab.shortLabel}`).
  - `@media (prefers-reduced-motion: reduce)` honored globally in `src/index.css` and `motion-reduce:animate-none`.
