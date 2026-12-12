import React from 'react';

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  icon,
  badge,
  actions,
  className = '',
}) => (
  <header
    className={`bg-gradient-to-r from-[var(--bg-surface)] via-[#191d30] to-[var(--bg-surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] shadow-lg ${className}`.trim()}
  >
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="min-w-0">
        {(eyebrow || badge || icon) && (
          <div className="flex flex-wrap items-center gap-2 text-[var(--gold-hover)] text-xs font-bold tracking-wider uppercase mb-1">
            {icon}
            {eyebrow && <span>{eyebrow}</span>}
            {badge}
          </div>
        )}
        <h1 className="text-2xl font-bold text-[var(--text-main)] font-serif">{title}</h1>
        {subtitle && (
          <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-3xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="shrink-0 min-w-0">{actions}</div>}
    </div>
  </header>
);
