import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  DEFAULT_ONBOARDING_STATE,
  loadOnboardingState,
  dismissOnboarding,
  reopenOnboarding,
  markOnboardingStep,
  shouldAutoShowOnboarding,
} from './onboarding';

describe('M14.4 Onboarding State & Persistence', () => {
  let store: Record<string, string> = {};

  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k: string) => store[k] ?? null),
      setItem: vi.fn((k: string, v: string) => {
        store[k] = v;
      }),
      removeItem: vi.fn((k: string) => {
        delete store[k];
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('auto-shows only for genuine first-time non-demo users with < 4 owned characters', () => {
    expect(
      shouldAutoShowOnboarding({
        ownedCount: 0,
        isDemoMode: false,
        storageAvailable: true,
        state: DEFAULT_ONBOARDING_STATE,
      }),
    ).toBe(true);

    expect(
      shouldAutoShowOnboarding({
        ownedCount: 8,
        isDemoMode: false,
        storageAvailable: true,
        state: DEFAULT_ONBOARDING_STATE,
      }),
    ).toBe(false);

    expect(
      shouldAutoShowOnboarding({
        ownedCount: 0,
        isDemoMode: true,
        storageAvailable: true,
        state: DEFAULT_ONBOARDING_STATE,
      }),
    ).toBe(false);
  });

  it('persists dismissal and reopen state without blocking when localStorage throws', () => {
    dismissOnboarding();
    expect(loadOnboardingState().dismissed).toBe(true);

    reopenOnboarding();
    expect(loadOnboardingState().dismissed).toBe(false);

    markOnboardingStep('optimizerVisited');
    expect(loadOnboardingState().completedSteps.optimizerVisited).toBe(true);

    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => {
        throw new Error('SecurityError');
      }),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceededError');
      }),
    });

    expect(() => loadOnboardingState()).not.toThrow();
    expect(
      shouldAutoShowOnboarding({
        ownedCount: 0,
        isDemoMode: false,
        storageAvailable: false,
        state: loadOnboardingState(),
      }),
    ).toBe(false);
  });
});
