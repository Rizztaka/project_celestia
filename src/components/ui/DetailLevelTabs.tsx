import React from 'react';

export type DetailLevel = 'basic' | 'detailed' | 'advanced';

export interface DetailLevelTabsProps {
  value: DetailLevel;
  onChange: (next: DetailLevel) => void;
  idPrefix?: string;
  className?: string;
}

const OPTIONS: ReadonlyArray<{ id: DetailLevel; label: string; hint: string }> = [
  { id: 'basic', label: 'Basic', hint: 'Summary & plain-English takeaways' },
  { id: 'detailed', label: 'Detailed', hint: 'Build targets, swaps & Resin ROI' },
  { id: 'advanced', label: 'Advanced', hint: 'Mechanical formulas, assumptions & gcsim' },
];

export const DetailLevelTabs: React.FC<DetailLevelTabsProps> = ({
  value,
  onChange,
  idPrefix = 'detail-level',
  className = '',
}) => (
  <div
    role="tablist"
    aria-label="Technical detail level"
    className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] ${className}`.trim()}
  >
    {OPTIONS.map((opt) => {
      const selected = value === opt.id;
      return (
        <button
          key={opt.id}
          id={`${idPrefix}-tab-${opt.id}`}
          type="button"
          role="tab"
          aria-selected={selected}
          title={opt.hint}
          onClick={() => onChange(opt.id)}
          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            selected
              ? 'bg-[var(--gold-primary)] text-[#0a0b0e] shadow-sm'
              : 'text-[var(--text-secondary)] hover:text-white hover:bg-[var(--bg-surface-elevated)]'
          }`}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);
