import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { OnboardingGuideCard } from './OnboardingGuideCard';
import { DEFAULT_ONBOARDING_STATE } from '../services/onboarding';

describe('M14.4 OnboardingGuideCard SSR', () => {
  it('renders clear first-time choices (UID Sync, GOOD Import, Demo Mode) and setup checklist', () => {
    const html = renderToString(
      <OnboardingGuideCard
        ownedCount={2}
        state={DEFAULT_ONBOARDING_STATE}
        onDismiss={vi.fn()}
        onEnableDemoMode={vi.fn()}
        onOpenRoster={vi.fn()}
        onOpenOptimizer={vi.fn()}
        onOpenBackup={vi.fn()}
      />,
    );
    expect(html).toContain('Welcome to Celestia');
    expect(html).toContain('Try Demo Mode');
    expect(html).toContain('Import Roster / GOOD JSON');
    expect(html).toContain('Team Optimizer');
    expect(html).toContain('Dismiss Guide');
  });
});
