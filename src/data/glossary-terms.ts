export type GlossaryTermKey =
  | 'er_requirement'
  | 'rotation_damage'
  | 'practical_vs_theoretical_dps'
  | 'buff_uptime'
  | 'reaction_ownership'
  | 'diminishing_returns'
  | 'resin_roi'
  | 'confidence'
  | 'data_freshness'
  | 'approximation';

export interface GlossaryEntry {
  key: GlossaryTermKey;
  term: string;
  shortDefinition: string;
  details: string;
}

export const GLOSSARY_TERMS: Record<GlossaryTermKey, GlossaryEntry> = {
  er_requirement: {
    key: 'er_requirement',
    term: 'ER Requirement',
    shortDefinition: 'Minimum Energy Recharge needed to cast Burst reliably every rotation.',
    details:
      'Derived from particle generation, elemental catch matching (same, off-element, or clear), Favonius procs, and flat energy refunds across all 4 party slots.',
  },
  rotation_damage: {
    key: 'rotation_damage',
    term: 'Rotation Damage',
    shortDefinition: 'Total damage dealt across one full 4-character skill and Burst cycle.',
    details:
      'Sums each character’s modeled Skill, Burst, Normal/Charged, and reaction hits across the team’s rotation timeline.',
  },
  practical_vs_theoretical_dps: {
    key: 'practical_vs_theoretical_dps',
    term: 'Practical vs. Theoretical DPS',
    shortDefinition: 'Practical DPS penalizes Burst delays from missing ER; Theoretical DPS assumes ideal execution.',
    details:
      'Balanced optimization prioritizes Practical DPS and ER reliability so recommendations hold up in real combat rather than fragile sheet-only setups.',
  },
  buff_uptime: {
    key: 'buff_uptime',
    term: 'Buff Uptime',
    shortDefinition: 'Portion of a rotation where a temporary team buff is active on a hit.',
    details:
      'Models duration, cooldown, snapshot-on-cast vs. dynamic-tick timing, and eligibility conditions (such as VV PECH elements or Chevreuse Pyro/Electro lock).',
  },
  reaction_ownership: {
    key: 'reaction_ownership',
    term: 'Reaction Ownership',
    shortDefinition: 'The character triggering a reaction whose level and EM scale the bonus.',
    details:
      'Determines Vaporize/Melt amplifying multipliers, Aggravate/Spread flat bonuses, and Transformative reaction damage.',
  },
  diminishing_returns: {
    key: 'diminishing_returns',
    term: 'Diminishing Returns',
    shortDefinition: 'Point where adding more of a stat or farming a domain yields smaller DPS gains per Resin.',
    details:
      'Each extra substat roll reduces the probability of finding an upgrade piece while saturated stats contribute progressively less relative damage.',
  },
  resin_roi: {
    key: 'resin_roi',
    term: 'Resin ROI',
    shortDefinition: 'Expected team DPS gain per 1,000 Resin spent in a domain, Strongbox, Elixir, or Dust.',
    details:
      'Combines exact binomial slot upgrade PMFs with team DPS sensitivity and highlights domains shared by 2+ teammates.',
  },
  confidence: {
    key: 'confidence',
    term: 'Confidence & Reliability',
    shortDefinition: 'M9 trust badge showing whether an output is Verified, Estimated/Qualified, Historical, or Unsupported.',
    details:
      'Live-actionable status (isActionable) is true only when supported by current verified schedules and modeled mechanics.',
  },
  data_freshness: {
    key: 'data_freshness',
    term: 'Data Freshness',
    shortDefinition: 'Whether banner, Spiral Abyss, or Theater schedules are active, upcoming, or expired.',
    details:
      'Evaluated strictly against canonical schedule dates and Version 7.2 baseline rules without duplicating expiry dates.',
  },
  approximation: {
    key: 'approximation',
    term: 'Approximation',
    shortDefinition: 'Role-calibrated fallback used when a kit passive or weapon lacks full structured rules.',
    details:
      'Always surfaced in unsupportedMechanics and downgraded to Qualified / non-actionable under M9 contracts.',
  },
};

export const GLOSSARY_TERM_LIST: readonly GlossaryEntry[] = Object.values(GLOSSARY_TERMS);
