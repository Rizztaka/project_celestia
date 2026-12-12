import React from 'react';

export interface SectionCardProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  as?: 'section' | 'article' | 'div';
  ariaLabel?: string;
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  subtitle,
  actions,
  children,
  className = '',
  as: Tag = 'section',
  ariaLabel,
}) => (
  <Tag
    aria-label={ariaLabel}
    className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 shadow-md space-y-4 ${className}`.trim()}
  >
    {(title || subtitle || actions) && (
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)]/80 pb-3">
        <div className="min-w-0">
          {title && (
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)] font-serif">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
    )}
    {children}
  </Tag>
);
