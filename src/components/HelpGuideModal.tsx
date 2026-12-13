import React, { useRef } from 'react';
import { BookOpen, Compass, HelpCircle, Layers, PieChart, ShieldCheck, X } from 'lucide-react';
import { GLOSSARY_TERM_LIST } from '../data/glossary-terms';
import { useModalAccessibility } from '../hooks/useModalAccessibility';

export interface HelpGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FEATURE_GUIDES = [
  {
    name: 'Best Teams',
    icon: Compass,
    what: 'Generates 4-character compositions from your owned roster (or optional theoretical catalog).',
    when: 'Use when deciding who pairs well together before optimizing gear.',
    inputs: 'Owned characters, weapon armory, and optional Main Carry focus.',
    limitations: 'Uses archetype synergy scores (unsimulated DPS); click "Optimize Team Artifacts" for full rotation math.',
  },
  {
    name: 'Team-Aware Artifact Optimizer',
    icon: Layers,
    what: 'Jointly evaluates and optimizes artifacts across all 4 party slots without double-equipping a piece.',
    when: 'Use when tuning builds for real rotation DPS, particle ER, and multi-character domain Resin ROI.',
    inputs: '4 distinct characters, GOOD artifact inventory, weapon armory, and chosen objective (Balanced default).',
    limitations: 'Results are simulated proposals until confirmed via Review & Apply; unmodeled kits fall back to Qualified approximations.',
  },
  {
    name: 'Artifact Stop (Single-Char uRV)',
    icon: PieChart,
    what: 'Estimates binomial slot-upgrade odds for a single character using isolated Roll Value (uRV).',
    when: 'Use for quick single-piece screening or browsing the 64-set Encyclopedia.',
    inputs: 'Equipped/custom 5-slot artifacts and stat weights.',
    limitations: 'Does not model full 4-character rotation energy or teammate buffs; pair with Team Optimizer for final decisions.',
  },
  {
    name: 'Endgame & Pull Advisor',
    icon: ShieldCheck,
    what: 'Plans Spiral Abyss / Imaginarium Theater rosters and simulates banner wish odds up to C6/R1.',
    when: 'Use before pulling on active banners or drafting seasonal endgame teams.',
    inputs: 'Owned roster, pity counters, and Primogem/Fate budget.',
    limitations: 'Schedule confidence follows M9 freshness rules against Version 7.2 canonical data.',
  },
];

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({ isOpen, onClose }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useModalAccessibility({
    isOpen,
    onClose,
    containerRef,
    initialFocusRef: closeRef,
  });

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className="w-full max-w-3xl max-h-[88vh] bg-[#121420] border border-[#2c334d] rounded-2xl shadow-2xl flex flex-col overflow-hidden focus:outline-none"
      >
        <div className="px-5 py-4 border-b border-[#24293d] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#f3cf58] shrink-0">
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="help-guide-modal-title" className="text-base sm:text-lg font-bold text-[#f0ede6] font-serif">
                Celestia Guide &amp; Glossary
              </h2>
              <p className="text-xs text-zinc-300">
                How features connect, how to read recommendations, and canonical theorycrafting terms.
              </p>
            </div>
          </div>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-zinc-300 hover:text-white hover:bg-[#1e2336] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Feature documentation and glossary"
          className="p-5 overflow-y-auto space-y-6 text-xs focus:outline-none focus:ring-2 focus:ring-[#f3cf58]/50"
        >
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#f3cf58] flex items-center gap-2">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>Feature Reference</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FEATURE_GUIDES.map((g) => {
                const Icon = g.icon;
                return (
                  <div
                    key={g.name}
                    className="bg-[#0e1019] border border-[#24293d] rounded-xl p-3.5 space-y-1.5"
                  >
                    <div className="font-bold text-zinc-100 flex items-center gap-1.5">
                      <Icon className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                      <span>{g.name}</span>
                    </div>
                    <p className="text-zinc-200 leading-relaxed">{g.what}</p>
                    <p className="text-zinc-300">
                      <strong className="text-zinc-100">When to use:</strong> {g.when}
                    </p>
                    <p className="text-zinc-300">
                      <strong className="text-zinc-100">Inputs:</strong> {g.inputs}
                    </p>
                    <p className="text-amber-200/90">
                      <strong className="text-amber-200">Limits:</strong> {g.limitations}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#f3cf58]">Canonical Terminology Glossary</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GLOSSARY_TERM_LIST.map((entry) => (
                <div
                  key={entry.key}
                  className="bg-[#0e1019] border border-[#24293d] rounded-xl p-3 space-y-1"
                >
                  <div className="font-bold text-zinc-100">{entry.term}</div>
                  <p className="text-zinc-200">{entry.shortDefinition}</p>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{entry.details}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
