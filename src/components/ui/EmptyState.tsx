import React from 'react';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: React.ReactNode;
}

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  className = '',
}) => (
  <section
    aria-label={title}
    className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-md ${className}`.trim()}
  >
    <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--gold-hover)]">
      {icon}
    </div>
    <div className="space-y-1.5 max-w-lg mx-auto">
      <h2 className="text-base font-bold text-[var(--text-main)] font-serif">{title}</h2>
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{description}</p>
    </div>
    {(primaryAction || secondaryAction) && (
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {primaryAction && (
          <button
            type="button"
            onClick={primaryAction.onClick}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[var(--gold-primary)] hover:bg-[var(--gold-hover)] text-[#0a0b0e] font-bold text-xs transition-colors shadow-md cursor-pointer inline-flex items-center gap-2"
          >
            {primaryAction.icon}
            <span>{primaryAction.label}</span>
          </button>
        )}
        {secondaryAction && (
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[var(--bg-surface-elevated)] hover:bg-[#252b42] text-[var(--text-main)] border border-[var(--border-strong)] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2"
          >
            {secondaryAction.icon}
            <span>{secondaryAction.label}</span>
          </button>
        )}
      </div>
    )}
  </section>
);
