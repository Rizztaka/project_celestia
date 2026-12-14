export const ONBOARDING_STORAGE_KEY = 'celestia_v2_onboarding_v1';

export type OnboardingStepKey =
  | 'rosterReady'
  | 'firstTeamViewed'
  | 'optimizerVisited'
  | 'backupChecked';

export interface OnboardingState {
  dismissed: boolean;
  completedSteps: Record<OnboardingStepKey, boolean>;
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  dismissed: false,
  completedSteps: {
    rosterReady: false,
    firstTeamViewed: false,
    optimizerVisited: false,
    backupChecked: false,
  },
};

function cloneDefaultState(): OnboardingState {
  return {
    dismissed: false,
    completedSteps: { ...DEFAULT_ONBOARDING_STATE.completedSteps },
  };
}

export function loadOnboardingState(): OnboardingState {
  try {
    if (typeof localStorage === 'undefined') return cloneDefaultState();
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return cloneDefaultState();
    const parsed = JSON.parse(raw) as Partial<OnboardingState> | null;
    if (!parsed || typeof parsed !== 'object') return cloneDefaultState();
    const steps = (parsed.completedSteps ?? {}) as Partial<Record<OnboardingStepKey, unknown>>;
    return {
      dismissed: Boolean(parsed.dismissed),
      completedSteps: {
        rosterReady: Boolean(steps.rosterReady),
        firstTeamViewed: Boolean(steps.firstTeamViewed),
        optimizerVisited: Boolean(steps.optimizerVisited),
        backupChecked: Boolean(steps.backupChecked),
      },
    };
  } catch {
    return cloneDefaultState();
  }
}

export function saveOnboardingState(next: OnboardingState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Non-blocking: onboarding preference never blocks app usage when storage is unavailable
  }
}

export function dismissOnboarding(): OnboardingState {
  const current = loadOnboardingState();
  const next: OnboardingState = { ...current, dismissed: true };
  saveOnboardingState(next);
  return next;
}

export function reopenOnboarding(): OnboardingState {
  const current = loadOnboardingState();
  const next: OnboardingState = { ...current, dismissed: false };
  saveOnboardingState(next);
  return next;
}

export function markOnboardingSteps(steps: readonly OnboardingStepKey[]): OnboardingState {
  const current = loadOnboardingState();
  const missing = steps.filter((step) => !current.completedSteps[step]);
  if (missing.length === 0) return current;
  const nextCompleted = { ...current.completedSteps };
  for (const step of missing) {
    nextCompleted[step] = true;
  }
  const next: OnboardingState = {
    ...current,
    completedSteps: nextCompleted,
  };
  saveOnboardingState(next);
  return next;
}

export function markOnboardingStep(step: OnboardingStepKey): OnboardingState {
  return markOnboardingSteps([step]);
}

export function shouldAutoShowOnboarding(params: {
  ownedCount: number;
  isDemoMode: boolean;
  storageAvailable: boolean;
  state: OnboardingState;
}): boolean {
  if (!params.storageAvailable || params.isDemoMode) return false;
  if (params.state.dismissed) return false;
  return params.ownedCount < 4;
}
