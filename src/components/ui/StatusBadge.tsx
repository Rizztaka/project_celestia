import React from 'react';

export type StatusBadgeTone = 'neutral' | 'gold' | 'success' | 'warning' | 'danger' | 'info';

export interface StatusBadgeProps {
  tone?: StatusBadgeTone;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  neutral: 'bg-[#1a1e2e] text-zinc-200 border-[#323954]',
  gold: 'bg-[#d4af37]/20 text-[#f3cf58] border-[#d4af37]/45',
  success: 'bg-emerald-950/70 text-emerald-200 border-emerald-400/45',
  warning: 'bg-amber-950/70 text-amber-200 border-amber-400/45',
  danger: 'bg-rose-950/70 text-rose-200 border-rose-400/45',
  info: 'bg-sky-950/70 text-sky-200 border-sky-400/45',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  children,
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold leading-none ${TONE_CLASSES[tone]} ${className}`.trim()}
  >
    {children}
  </span>
);
