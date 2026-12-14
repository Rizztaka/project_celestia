import React from 'react';
import { CheckCircle2, Circle, HardDrive, Layers, Sparkles, Users, X } from 'lucide-react';
import type { OnboardingState } from '../services/onboarding';

export interface OnboardingGuideCardProps {
  ownedCount: number;
  state: OnboardingState;
  onDismiss: () => void;
  onEnableDemoMode: () => void;
  onOpenRoster: () => void;
  onOpenOptimizer: () => void;
  onOpenBackup: () => void;
}

export const OnboardingGuideCard: React.FC<OnboardingGuideCardProps> = ({
  ownedCount,
  state,
  onDismiss,
  onEnableDemoMode,
  onOpenRoster,
  onOpenOptimizer,
  onOpenBackup,
}) => {
  const steps = [
    {
      id: 'rosterReady',
      done: state.completedSteps.rosterReady || ownedCount >= 4,
      label: 'Populate 4+ characters (UID Sync, GOOD JSON, or Demo)',
    },
    {
      id: 'firstTeamViewed',
      done: state.completedSteps.firstTeamViewed || ownedCount >= 4,
      label: 'Review personalized team recommendations',
    },
    {
      id: 'optimizerVisited',
      done: state.completedSteps.optimizerVisited,
      label: 'Try the 4-Character Team Optimizer',
    },
    {
      id: 'backupChecked',
      done: state.completedSteps.backupChecked,
      label: 'Review local-only storage & export a backup',
    },
  ];

  return (
    <section
      aria-label="Getting Started Guide"
      className="mb-6 bg-gradient-to-r from-[var(--bg-surface)] via-[#171c2e] to-[var(--bg-surface)] border border-[#d4af37]/35 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--gold-hover)]">
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Quick Start Guide</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)] font-serif">
            Welcome to Celestia
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-3xl leading-relaxed">
            Plan teams, simulate gacha odds, prepare Spiral Abyss / Imaginarium Theater, and optimize artifacts across all 4 party slots—100% locally in your browser with zero login required.
          </p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[var(--bg-surface-elevated)] hover:bg-[#252b42] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Dismiss Guide</span>
        </button>
      </div>

      {/* Three entry paths */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3 flex flex-col justify-between gap-2.5">
          <div>
            <div className="font-bold text-[var(--text-main)]">1. Instant Sandbox</div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Explore immediately with a pre-built demo roster, weapons, and artifacts without touching your real account.
            </p>
          </div>
          <button
            type="button"
            onClick={onEnableDemoMode}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--gold-primary)] hover:bg-[var(--gold-hover)] text-[#0a0b0e] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Try Demo Mode</span>
          </button>
        </div>

        <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3 flex flex-col justify-between gap-2.5">
          <div>
            <div className="font-bold text-[var(--text-main)]">2. Bring Your Account</div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Use UID Sync in the top bar for showcase characters, or import full GOOD JSON artifacts &amp; weapons in Roster.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRoster}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--bg-surface-elevated)] hover:bg-[#252b42] border border-[var(--border-strong)] text-[var(--text-main)] font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Users className="w-3.5 h-3.5 text-[var(--gold-primary)]" aria-hidden="true" />
            <span>Import Roster / GOOD JSON</span>
          </button>
        </div>

        <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3 flex flex-col justify-between gap-2.5">
          <div>
            <div className="font-bold text-[var(--text-main)]">3. Optimize 4-Char Teams</div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Jump into the Team Artifact Optimizer for rotation DPS, energy sufficiency, and Resin ROI stop-points.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={onOpenOptimizer}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--bg-surface-elevated)] hover:bg-[#252b42] border border-[var(--border-strong)] text-[var(--text-main)] font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              <span>Team Optimizer</span>
            </button>
            <button
              type="button"
              onClick={onOpenBackup}
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-elevated)] hover:bg-[#252b42] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-white font-semibold text-xs inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              title="Review Privacy & Backup Controls"
            >
              <HardDrive className="w-3.5 h-3.5 text-purple-300" aria-hidden="true" />
              <span>Data</span>
            </button>
          </div>
        </div>
      </div>

      {/* Optional Setup Checklist */}
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-[11px]">
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-inset)]/80 border border-[var(--border-subtle)] text-[var(--text-secondary)]"
          >
            {step.done ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
            )}
            <span className={step.done ? 'text-emerald-100' : ''}>{step.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};
