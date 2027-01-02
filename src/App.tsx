import React, { useState, useEffect, useMemo, useTransition, useRef, useCallback, Suspense } from 'react';
import { Navbar } from './components/Navbar';
import { ViewSkeleton } from './components/skeletons/ViewSkeleton';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeatureErrorBoundary } from './components/FeatureErrorBoundary';
import { createRetryableLazy } from './components/createRetryableLazy';
import { subscribeToGlobalErrors } from './services/global-error-handler';
import { recordDiagnostic } from './services/diagnostics';
import { normalizeError } from './services/error-service';
import {
  getSavedProfiles,
  saveProfilesResult,
  getSavedUid,
  saveUid,
  getSavedWeapons,
  saveWeaponsResult,
  isDemoModeEnabled,
  setDemoModeEnabled,
  resetAccountData,
  isStorageAvailable,
  getInitialMigrationResult,
  rollbackToBackup,
} from './services/storage';
import { mapStorageErrorToAppError } from './services/error-service';
import { fetchShowcaseFromEnka } from './services/enka';
import type { OwnedCharacterProfile, OwnedWeapon } from './types/genshin';
import { resolveWeaponAlias, normalizeWeaponKey } from './data/weapon-aliases';
import {
  parseNavigationHash,
  navigateToRoute,
  type AppTabId,
  type ArtifactSubTabId,
} from './services/navigation';
import {
  loadOnboardingState,
  dismissOnboarding,
  reopenOnboarding,
  markOnboardingStep,
  markOnboardingSteps,
  shouldAutoShowOnboarding,
  type OnboardingState,
  type OnboardingStepKey,
} from './services/onboarding';
import { AlertCircle, CheckCircle2, Database, HelpCircle, Loader2, MessageSquarePlus, Shield, Sparkles, X } from 'lucide-react';

const TeamGeneratorView = createRetryableLazy(() =>
  import('./components/TeamGeneratorView').then((m) => ({ default: m.TeamGeneratorView }))
);
const PullAdvisorView = createRetryableLazy(() =>
  import('./components/PullAdvisorView').then((m) => ({ default: m.PullAdvisorView }))
);
const EndgameView = createRetryableLazy(() =>
  import('./components/EndgameView').then((m) => ({ default: m.EndgameView }))
);
const ArtifactStopView = createRetryableLazy(() =>
  import('./components/ArtifactStopView').then((m) => ({ default: m.ArtifactStopView }))
);
const RosterView = createRetryableLazy(() =>
  import('./components/RosterView').then((m) => ({ default: m.RosterView }))
);
const WeaponConflictModal = React.lazy(() =>
  import('./components/WeaponConflictModal').then((m) => ({ default: m.WeaponConflictModal }))
);
const AccountBackupModal = React.lazy(() =>
  import('./components/AccountBackupModal').then((m) => ({ default: m.AccountBackupModal }))
);
const LazyOnboardingGuideCard = React.lazy(() =>
  import('./components/OnboardingGuideCard').then((m) => ({ default: m.OnboardingGuideCard }))
);
const LazyHelpGuideModal = React.lazy(() =>
  import('./components/HelpGuideModal').then((m) => ({ default: m.HelpGuideModal }))
);
const LazyFeedbackModal = React.lazy(() =>
  import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal }))
);
const LazyEnkaEnrichModal = React.lazy(() =>
  import('./components/EnkaEnrichModal').then((m) => ({ default: m.EnkaEnrichModal }))
);

const TAB_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  teams: () => import('./components/TeamGeneratorView'),
  pulls: () => import('./components/PullAdvisorView'),
  endgame: () => import('./components/EndgameView'),
  artifacts: () => import('./components/ArtifactStopView'),
  roster: () => import('./components/RosterView'),
};

const prefetchedTabs = new Set<string>();
function prefetchTabChunk(tabId: string) {
  if (prefetchedTabs.has(tabId)) return;
  const loader = TAB_PREFETCHERS[tabId];
  if (!loader) return;
  prefetchedTabs.add(tabId);
  void loader().catch(() => {
    prefetchedTabs.delete(tabId);
  });
}

const TAB_TITLES: Record<string, string> = {
  teams: 'Best Teams',
  pulls: 'Pull Advisor',
  endgame: 'Endgame Helper',
  artifacts: 'Artifact Stop',
  roster: 'My Roster',
};

const ModalLoadingFallback: React.FC<{ label: string }> = ({ label }) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
  >
    <div className="bg-[#121420] border border-[#24293d] rounded-2xl px-6 py-4 flex items-center gap-3 shadow-2xl">
      <Loader2 className="w-5 h-5 text-[#d4af37] animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span className="text-sm font-medium text-zinc-200">{label}</span>
    </div>
  </div>
);

export const App: React.FC = () => {
  const initialRoute =
    typeof window !== 'undefined'
      ? parseNavigationHash(window.location.hash)
      : { tab: 'teams' as AppTabId };
  const [activeTab, setActiveTab] = useState<string>(initialRoute.tab);
  const [artifactSubTab, setArtifactSubTab] = useState<ArtifactSubTabId | undefined>(
    initialRoute.artifactSubTab
  );
  const [optimizerTeamIds, setOptimizerTeamIds] = useState<
    [string, string, string, string] | undefined
  >(initialRoute.teamIds);
  const [optimizerAbyssHalves, setOptimizerAbyssHalves] = useState<
    { half1: [string, string, string, string]; half2: [string, string, string, string] } | undefined
  >(
    initialRoute.abyssHalf1Ids && initialRoute.abyssHalf2Ids
      ? { half1: initialRoute.abyssHalf1Ids, half2: initialRoute.abyssHalf2Ids }
      : undefined,
  );
  const [pendingTab, setPendingTab] = useState<string | null>(null);
  const [isTabPending, startTransition] = useTransition();

  const [profiles, setProfiles] = useState<Record<string, OwnedCharacterProfile>>(getSavedProfiles);
  const [weapons, setWeapons] = useState<OwnedWeapon[]>(getSavedWeapons);
  const [isArmoryOpen, setIsArmoryOpen] = useState<boolean>(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(
    initialRoute.openModal === 'account'
  );
  const [backupModalTab, setBackupModalTab] = useState<'backup' | 'restore' | 'privacy'>('backup');
  const [onboardingState, setOnboardingState] = useState<OnboardingState>(loadOnboardingState);
  const [forceShowOnboarding, setForceShowOnboarding] = useState<boolean>(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState<boolean>(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState<boolean>(false);
  const [pendingEnkaShowcase, setPendingEnkaShowcase] = useState<{
    nickname: string;
    rawAvatarInfoList: unknown[];
  } | null>(null);
  const [isEnkaEnrichOpen, setIsEnkaEnrichOpen] = useState<boolean>(false);
  const [canUndoEnkaEnrich, setCanUndoEnkaEnrich] = useState<boolean>(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(isDemoModeEnabled);
  const [namespaceVersion, setNamespaceVersion] = useState<number>(0);
  const [uid, setUidState] = useState<string>(getSavedUid);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [storageWarning, setStorageWarning] = useState<{
    message: string;
    canExportBackup: boolean;
  } | null>(null);

  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profilesRef = useRef<Record<string, OwnedCharacterProfile>>(profiles);
  const weaponsRef = useRef<OwnedWeapon[]>(weapons);
  const syncControllerRef = useRef<AbortController | null>(null);
  const syncOpIdRef = useRef<number>(0);
  const rosterRevisionRef = useRef<number>(0);
  const isDemoModeRef = useRef<boolean>(isDemoMode);
  const uidRef = useRef<string>(uid);
  const activeTabRef = useRef<string>(activeTab);

  useEffect(() => {
    profilesRef.current = profiles;
    weaponsRef.current = weapons;
    isDemoModeRef.current = isDemoMode;
    uidRef.current = uid;
    activeTabRef.current = activeTab;
  }, [profiles, weapons, isDemoMode, uid, activeTab]);

  const dismissNotification = useCallback(() => {
    if (notificationTimerRef.current) {
      clearTimeout(notificationTimerRef.current);
      notificationTimerRef.current = null;
    }
    setNotification(null);
  }, []);

  const showNotification = useCallback(
    (type: 'success' | 'error', message: string, durationMs = 4500) => {
      if (notificationTimerRef.current) {
        clearTimeout(notificationTimerRef.current);
      }
      setNotification({ type, message });
      notificationTimerRef.current = setTimeout(() => {
        setNotification(null);
        notificationTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current) {
        clearTimeout(notificationTimerRef.current);
      }
      syncControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return subscribeToGlobalErrors((appError) => {
      showNotification(
        'error',
        `${appError.userMessage} (${appError.code})`,
        6500
      );
    });
  }, [showNotification]);

  // Probe storage availability and migration health on initialization
  useEffect(() => {
    const migration = getInitialMigrationResult();
    if (migration.error && migration.status !== 'up_to_date' && migration.status !== 'initialized') {
      setStorageWarning({
        message: migration.error,
        canExportBackup: true,
      });
    }
    if (!isStorageAvailable()) {
      const msg =
        'Browser storage is unavailable or restricted. Account changes remain in memory for this session only — export a backup to avoid losing changes.';
      setStorageWarning({
        message: msg,
        canExportBackup: true,
      });
      showNotification('error', msg, 7500);
    }
  }, [showNotification]);

  // Keep page title aligned with current view for accessibility & browser tabs
  useEffect(() => {
    const viewName = TAB_TITLES[activeTab] ?? 'Genshin Companion';
    document.title = `${viewName} · Celestia`;
  }, [activeTab]);

  const handleSelectTab = useCallback((tab: string) => {
    if (tab === activeTabRef.current) return;
    activeTabRef.current = tab;
    setArtifactSubTab(undefined);
    setPendingTab(tab);
    startTransition(() => {
      setActiveTab(tab);
      setPendingTab(null);
    });
    navigateToRoute({ tab: tab as AppTabId });
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  }, []);

  const handleOptimizeTeam = useCallback((teamIds: [string, string, string, string]) => {
    activeTabRef.current = 'artifacts';
    setArtifactSubTab('team_optimizer');
    setOptimizerTeamIds(teamIds);
    setOptimizerAbyssHalves(undefined);
    setPendingTab('artifacts');
    startTransition(() => {
      setActiveTab('artifacts');
      setPendingTab(null);
    });
    navigateToRoute({ tab: 'artifacts', artifactSubTab: 'team_optimizer', teamIds });
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  }, []);

  const handleOptimizeAbyssDual = useCallback(
    (
      half1Ids: [string, string, string, string],
      half2Ids: [string, string, string, string],
    ) => {
      activeTabRef.current = 'artifacts';
      setArtifactSubTab('team_optimizer');
      setOptimizerAbyssHalves({ half1: half1Ids, half2: half2Ids });
      setPendingTab('artifacts');
      startTransition(() => {
        setActiveTab('artifacts');
        setPendingTab(null);
      });
      navigateToRoute({
        tab: 'artifacts',
        artifactSubTab: 'team_optimizer',
        abyssHalf1Ids: half1Ids,
        abyssHalf2Ids: half2Ids,
      });
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo(0, 0);
      }
    },
    [],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const route = parseNavigationHash(window.location.hash);
      activeTabRef.current = route.tab;
      setArtifactSubTab(route.artifactSubTab);
      if (route.abyssHalf1Ids && route.abyssHalf2Ids) {
        setOptimizerAbyssHalves({ half1: route.abyssHalf1Ids, half2: route.abyssHalf2Ids });
      } else if (route.teamIds) {
        setOptimizerTeamIds(route.teamIds);
        setOptimizerAbyssHalves(undefined);
      }
      if (route.openModal === 'account') {
        setBackupModalTab('backup');
        setIsBackupModalOpen(true);
      }
      startTransition(() => {
        setActiveTab(route.tab);
        setPendingTab(null);
      });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleResetViews = useCallback(() => {
    TeamGeneratorView.reset();
    PullAdvisorView.reset();
    EndgameView.reset();
    ArtifactStopView.reset();
    RosterView.reset();
  }, []);

  const commitProfilesSync = useCallback(
    (
      nextProfiles: Record<string, OwnedCharacterProfile>,
      clearWarningOnSuccess = true
    ): boolean => {
      rosterRevisionRef.current += 1;
      profilesRef.current = nextProfiles;
      setProfiles(nextProfiles);

      const write = saveProfilesResult(nextProfiles);
      if (!write.ok) {
        const mapped = write.error
          ? mapStorageErrorToAppError(write.error, 'persistence-profiles')
          : null;
        if (mapped) {
          recordDiagnostic(mapped, 'storage');
        }
        const msg =
          write.error?.code === 'QUOTA_EXCEEDED'
            ? 'Storage quota exceeded: character profiles could not be saved to browser storage. Export a backup now.'
            : 'Browser storage unavailable: character changes exist in memory only.';
        setStorageWarning({ message: msg, canExportBackup: true });
        showNotification('error', msg, 6500);
        return false;
      }
      if (clearWarningOnSuccess) {
        setStorageWarning(null);
      }
      return true;
    },
    [showNotification]
  );

  const commitWeaponsSync = useCallback(
    (nextWeapons: OwnedWeapon[], clearWarningOnSuccess = true): boolean => {
      weaponsRef.current = nextWeapons;
      setWeapons(nextWeapons);

      const write = saveWeaponsResult(nextWeapons);
      if (!write.ok) {
        const mapped = write.error
          ? mapStorageErrorToAppError(write.error, 'persistence-weapons')
          : null;
        if (mapped) {
          recordDiagnostic(mapped, 'storage');
        }
        const msg =
          write.error?.code === 'QUOTA_EXCEEDED'
            ? 'Storage quota exceeded: weapons armory could not be saved to browser storage. Export a backup now.'
            : 'Browser storage unavailable: weapon changes exist in memory only.';
        setStorageWarning({ message: msg, canExportBackup: true });
        showNotification('error', msg, 6500);
        return false;
      }
      if (clearWarningOnSuccess) {
        setStorageWarning(null);
      }
      return true;
    },
    [showNotification]
  );

  const handleOpenArmory = useCallback(() => {
    setIsArmoryOpen(true);
  }, []);

  const handleRestoreAccount = useCallback(() => {
    const nextProfiles = getSavedProfiles();
    const nextWeapons = getSavedWeapons();
    const nextDemo = isDemoModeEnabled();
    const nextUid = getSavedUid();
    profilesRef.current = nextProfiles;
    weaponsRef.current = nextWeapons;
    isDemoModeRef.current = nextDemo;
    uidRef.current = nextUid;
    setProfiles(nextProfiles);
    setWeapons(nextWeapons);
    setIsDemoMode(nextDemo);
    setUidState(nextUid);
    setNamespaceVersion((v) => v + 1);
    setStorageWarning(null);
    handleResetViews();
  }, [handleResetViews]);

  // Derived owned character IDs list
  const ownedIds = useMemo(() => Object.keys(profiles), [profiles]);
  const storageHealthy = isStorageAvailable();
  const showOnboarding =
    forceShowOnboarding ||
    shouldAutoShowOnboarding({
      ownedCount: ownedIds.length,
      isDemoMode,
      storageAvailable: storageHealthy && storageWarning === null,
      state: onboardingState,
    });

  useEffect(() => {
    if (isDemoMode) return;
    const stepsToMark: OnboardingStepKey[] = [];
    if (ownedIds.length >= 4 && !onboardingState.completedSteps.rosterReady) {
      stepsToMark.push('rosterReady');
    }
    if (activeTab === 'teams' && ownedIds.length >= 4 && !onboardingState.completedSteps.firstTeamViewed) {
      stepsToMark.push('firstTeamViewed');
    }
    if (activeTab === 'artifacts' && artifactSubTab === 'team_optimizer' && !onboardingState.completedSteps.optimizerVisited) {
      stepsToMark.push('optimizerVisited');
    }
    if (stepsToMark.length > 0) {
      setOnboardingState(markOnboardingSteps(stepsToMark));
    }
  }, [isDemoMode, ownedIds.length, activeTab, artifactSubTab, onboardingState.completedSteps]);
  const sessionEvaluatedAt = useMemo(() => {
    const now = new Date();
    return Number.isNaN(now.getTime()) ? undefined : now.toISOString().slice(0, 10);
  }, []);

  const handleUpdateWeapons = useCallback(
    (newWeapons: OwnedWeapon[]) => {
      commitWeaponsSync(newWeapons);
    },
    [commitWeaponsSync]
  );

  const handleToggleDemoMode = useCallback(
    (enable: boolean) => {
      syncControllerRef.current?.abort();
      syncControllerRef.current = null;
      syncOpIdRef.current += 1;
      setIsSyncing(false);

      const ok = setDemoModeEnabled(enable);
      if (!ok) {
        showNotification('error', 'Unable to toggle Demo Mode due to storage restrictions.');
        return;
      }
      isDemoModeRef.current = enable;
      setIsDemoMode(enable);
      setNamespaceVersion((v) => v + 1);
      setPendingEnkaShowcase(null);
      setIsEnkaEnrichOpen(false);
      setCanUndoEnkaEnrich(false);
      const nextProfs = getSavedProfiles();
      const nextWeps = getSavedWeapons();
      const nextUid = getSavedUid();
      profilesRef.current = nextProfs;
      weaponsRef.current = nextWeps;
      uidRef.current = nextUid;
      setProfiles(nextProfs);
      setWeapons(nextWeps);
      setUidState(nextUid);
      setStorageWarning(null);
      if (enable) {
        showNotification(
          'success',
          'Demo Mode enabled. You are exploring an isolated sandbox — your real account data is preserved.'
        );
      } else {
        showNotification(
          'success',
          'Demo Mode disabled. Switched back to your authentic account data.'
        );
      }
    },
    [showNotification]
  );

  const handleResetAccount = useCallback(() => {
    syncControllerRef.current?.abort();
    syncControllerRef.current = null;
    syncOpIdRef.current += 1;
    setIsSyncing(false);

    resetAccountData();
    isDemoModeRef.current = false;
    uidRef.current = '';
    setIsDemoMode(false);
    profilesRef.current = {};
    weaponsRef.current = [];
    setProfiles({});
    setWeapons([]);
    setUidState('');
    setNamespaceVersion((v) => v + 1);
    setPendingEnkaShowcase(null);
    setIsEnkaEnrichOpen(false);
    setCanUndoEnkaEnrich(false);
    setStorageWarning(null);
    setOnboardingState(loadOnboardingState());
    setForceShowOnboarding(false);
    handleResetViews();
    showNotification(
      'success',
      'Account data cleared. All saved profiles, weapons, UID, pull planner, and Abyss settings reset to empty state.'
    );
  }, [handleResetViews, showNotification]);

  const handleSetUid = useCallback(
    (newUid: string) => {
      uidRef.current = newUid;
      setUidState(newUid);
      const ok = saveUid(newUid);
      if (!ok) {
        showNotification('error', 'Failed to save UID to browser storage.');
      }
    },
    [showNotification]
  );

  const handleToggleOwned = useCallback(
    (id: string) => {
      const prev = profilesRef.current;
      const next = { ...prev };
      if (next[id]) {
        delete next[id];
        const nextWeapons = weaponsRef.current.map((w) =>
          w.location === id ? { ...w, location: undefined } : w
        );
        const wepsOk = commitWeaponsSync(nextWeapons, false);
        const profsOk = commitProfilesSync(next, false);
        if (wepsOk && profsOk) {
          setStorageWarning(null);
        }
      } else {
        next[id] = { id, level: 90, constellation: 0 };
        commitProfilesSync(next);
      }
    },
    [commitProfilesSync, commitWeaponsSync]
  );

  const handleSetRoster = useCallback(
    (ids: string[]) => {
      const prev = profilesRef.current;
      const next: Record<string, OwnedCharacterProfile> = {};
      for (const id of ids) {
        next[id] = prev[id] || { id, level: 90, constellation: 0 };
      }
      const nextWeapons = weaponsRef.current.map((w) =>
        w.location && !ids.includes(w.location) ? { ...w, location: undefined } : w
      );
      const profsOk = commitProfilesSync(next, false);
      const wepsOk = commitWeaponsSync(nextWeapons, false);
      if (profsOk && wepsOk) {
        setStorageWarning(null);
      }
    },
    [commitProfilesSync, commitWeaponsSync]
  );

  const handleUpdateProfile = useCallback(
    (updated: OwnedCharacterProfile) => {
      const next = { ...profilesRef.current, [updated.id]: updated };
      if (updated.weapon?.key) {
        const canonicalKey =
          resolveWeaponAlias(updated.weapon.key)?.key ||
          normalizeWeaponKey(updated.weapon.key);
        for (const [charId, p] of Object.entries(next)) {
          if (charId !== updated.id && p?.weapon) {
            const pKey =
              resolveWeaponAlias(p.weapon.key)?.key ||
              normalizeWeaponKey(p.weapon.key);
            if (pKey === canonicalKey) {
              next[charId] = { ...p, weapon: undefined };
            }
          }
        }
      }
      const profsOk = commitProfilesSync(next);

      import('./services/armory-operations')
        .then(({ syncArmoryOnProfileUpdate }) => {
          const wepsOk = commitWeaponsSync(
            syncArmoryOnProfileUpdate(weaponsRef.current, updated),
            false
          );
          if (profsOk && wepsOk) {
            setStorageWarning(null);
          }
        })
        .catch((err) => {
          const appError = normalizeError(err, {
            feature: 'armory-sync',
            fallbackCode: 'ERR_APP_CHUNK_LOAD',
          });
          recordDiagnostic(appError, 'internal');
          showNotification('error', appError.userMessage, 5000);
        });
    },
    [commitProfilesSync, commitWeaponsSync, showNotification]
  );

  const handleUpdateProfiles = useCallback(
    (updatedProfiles: Record<string, OwnedCharacterProfile>) => {
      commitProfilesSync(updatedProfiles);
    },
    [commitProfilesSync]
  );

  const handleImportProfiles = useCallback(
    (
      newProfiles: Record<string, OwnedCharacterProfile>,
      message: string,
      importedWeapons?: OwnedWeapon[]
    ) => {
      const savedProfsOk = commitProfilesSync(newProfiles, false);
      let savedWepsOk = true;
      if (importedWeapons) {
        savedWepsOk = commitWeaponsSync(importedWeapons, false);
      }
      setNamespaceVersion((v) => v + 1);
      if (savedProfsOk && savedWepsOk) {
        setStorageWarning(null);
        showNotification('success', message, 5000);
      }
    },
    [commitProfilesSync, commitWeaponsSync, showNotification]
  );

  const handleSyncShowcase = useCallback(async () => {
    const startUid = uidRef.current.trim();
    if (!startUid) return;

    syncControllerRef.current?.abort();
    const controller = new AbortController();
    syncControllerRef.current = controller;
    const opId = ++syncOpIdRef.current;
    const startIsDemo = isDemoModeRef.current;
    const startRevision = rosterRevisionRef.current;

    setIsSyncing(true);
    dismissNotification();

    const result = await fetchShowcaseFromEnka(startUid, { signal: controller.signal });

    // Discard stale or cancelled responses across newer requests, Demo Mode switches, or resets
    if (
      controller.signal.aborted ||
      opId !== syncOpIdRef.current ||
      startIsDemo !== isDemoModeRef.current
    ) {
      return;
    }

    setIsSyncing(false);
    syncControllerRef.current = null;

    if (result.cancelled) {
      return;
    }

    if (result.success && result.avatarIds.length > 0) {
      // Conservative merge: preserve any manual roster/build edits made while sync was in flight
      const currentProfiles = profilesRef.current;
      const next = { ...currentProfiles };
      const hasAnyTraveler = Object.keys(next).some((k) => k.startsWith('Traveler'));
      let addedCount = 0;

      for (const id of result.avatarIds) {
        if (id === 'Traveler') {
          if (!hasAnyTraveler && !next['TravelerPyro']) {
            next['TravelerPyro'] = { id: 'TravelerPyro', level: 90, constellation: 6 };
            addedCount++;
          }
        } else if (!next[id]) {
          next[id] = { id, level: 90, constellation: 0 };
          addedCount++;
        }
      }

      const persistedOk = commitProfilesSync(next);
      if (!persistedOk) return;
      saveUid(startUid);

      if (Array.isArray(result.rawAvatarInfoList) && result.rawAvatarInfoList.length > 0) {
        setPendingEnkaShowcase({
          nickname: result.nickname ?? 'Traveler',
          rawAvatarInfoList: result.rawAvatarInfoList,
        });
      } else {
        setPendingEnkaShowcase(null);
      }

      const unknownNotice =
        result.unrecognizedIds && result.unrecognizedIds.length > 0
          ? ` (${result.unrecognizedIds.length} unknown character ID[s] skipped)`
          : '';
      const concurrentNotice =
        rosterRevisionRef.current - 1 !== startRevision
          ? ` Concurrent local edits were preserved (${addedCount} new character[s] added).`
          : '';

      showNotification(
        'success',
        `Synced ${result.avatarIds.length} characters from ${result.nickname ?? 'Traveler'}'s showcase (${result.source === 'allorigins_proxy' ? 'proxy' : 'Enka'}, ${new Date(result.fetchedAt || Date.now()).toLocaleTimeString()}). Existing builds preserved.${concurrentNotice}${unknownNotice}`,
        5500
      );
    } else if (result.success && result.avatarIds.length === 0) {
      if (result.unrecognizedIds && result.unrecognizedIds.length > 0) {
        showNotification(
          'error',
          `Showcase returned ${result.unrecognizedIds.length} character(s) with unrecognized IDs (${result.unrecognizedIds.join(', ')}). Please check for Celestia updates.`,
          6000
        );
      } else {
        showNotification(
          'error',
          'No characters found in public showcase. Enable "Show Character Details" in Genshin Impact.',
          6000
        );
      }
    } else {
      showNotification('error', result.error ?? 'Failed to sync with Enka showcase.', 6000);
    }
  }, [commitProfilesSync, dismissNotification, showNotification]);

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-[#f0ede6] flex flex-col justify-between selection:bg-[#d4af37]/30 selection:text-[#f3cf58]">
      {/* Skip-to-content link for keyboard & screen-reader users */}
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div>
        <Navbar
          activeTab={activeTab}
          setActiveTab={handleSelectTab}
          isTabPending={isTabPending}
          pendingTab={pendingTab}
          uid={uid}
          setUid={handleSetUid}
          onSyncShowcase={handleSyncShowcase}
          isSyncing={isSyncing}
          ownedCount={ownedIds.length}
          weaponCount={weapons.length}
          onOpenArmory={handleOpenArmory}
          isDemoMode={isDemoMode}
          onToggleDemoMode={handleToggleDemoMode}
          onPrefetchTab={prefetchTabChunk}
        />

        {/* Persistent Demo Mode Sandbox Ribbon */}
        {isDemoMode && (
          <div
            role="region"
            aria-label="Demo Mode Status"
            className="bg-amber-950/70 border-b border-amber-500/35 text-amber-100"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-amber-200">Demo Sandbox Active</strong> — Changes here stay isolated and never overwrite your real account.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleDemoMode(false)}
                className="px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-100 font-semibold transition-colors cursor-pointer shrink-0"
              >
                Return to My Account
              </button>
            </div>
          </div>
        )}

        {/* Persistent Storage Integrity / Quota Alert Ribbon */}
        {storageWarning && (
          <div className="bg-rose-950/75 border-b border-rose-500/45 text-rose-100">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div role="alert" className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                <span className="font-medium leading-snug">{storageWarning.message}</span>
              </div>
              {storageWarning.canExportBackup && (
                <button
                  type="button"
                  onClick={() => setIsBackupModalOpen(true)}
                  className="px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-rose-100 font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Open Backup &amp; Export
                </button>
              )}
            </div>
          </div>
        )}

        {/* Opt-In Enka Showcase Gear Enrichment Prompt (non-blocking) */}
        {pendingEnkaShowcase && (
          <div
            role="region"
            aria-label="Enka Showcase Gear Available"
            className="bg-sky-950/65 border-b border-sky-400/35 text-sky-100"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[#f3cf58] shrink-0" aria-hidden="true" />
                <span className="leading-snug">
                  Detailed gear found for{' '}
                  <strong className="text-white">{pendingEnkaShowcase.rawAvatarInfoList.length}</strong>{' '}
                  showcase character(s) from <strong className="text-white">{pendingEnkaShowcase.nickname}</strong>. Existing GOOD builds stay protected by default.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEnkaEnrichOpen(true)}
                  className="px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-[#d4af37] hover:bg-[#e5c14d] text-[#0a0b0e] font-bold transition-colors cursor-pointer"
                >
                  Review &amp; Enrich Gear
                </button>
                <button
                  type="button"
                  onClick={() => setPendingEnkaShowcase(null)}
                  className="px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-zinc-100 font-semibold transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Undo Last Enka Showcase Enrichment Banner */}
        {canUndoEnkaEnrich && !pendingEnkaShowcase && (
          <div
            role="region"
            aria-label="Enka Enrichment Rollback"
            className="bg-emerald-950/60 border-b border-emerald-400/35 text-emerald-100"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>Showcase gear applied. A rollback snapshot is saved if you want to revert.</span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const ok = rollbackToBackup('celestia_backup_pre_enka_enrich');
                    if (ok) {
                      handleRestoreAccount();
                      setCanUndoEnkaEnrich(false);
                      showNotification('success', 'Reverted last Enka showcase gear enrichment cleanly.');
                    } else {
                      showNotification('error', 'No Enka enrichment rollback snapshot was available.');
                    }
                  }}
                  className="px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-emerald-200 hover:bg-emerald-100 text-emerald-950 font-bold transition-colors cursor-pointer"
                >
                  Undo Last Enka Sync
                </button>
                <button
                  type="button"
                  onClick={() => setCanUndoEnkaEnrich(false)}
                  aria-label="Dismiss Enka rollback notice"
                  className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-emerald-200 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main
          id="main-content"
          tabIndex={-1}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 focus:outline-none"
        >
          {showOnboarding && (
            <Suspense fallback={null}>
              <LazyOnboardingGuideCard
                ownedCount={ownedIds.length}
                state={onboardingState}
                onDismiss={() => {
                  setForceShowOnboarding(false);
                  setOnboardingState(dismissOnboarding());
                }}
                onEnableDemoMode={() => {
                  setForceShowOnboarding(false);
                  handleToggleDemoMode(true);
                }}
                onOpenRoster={() => {
                  handleSelectTab('roster');
                }}
                onOpenOptimizer={() => {
                  activeTabRef.current = 'artifacts';
                  setArtifactSubTab('team_optimizer');
                  setPendingTab('artifacts');
                  startTransition(() => {
                    setActiveTab('artifacts');
                    setPendingTab(null);
                  });
                  navigateToRoute({ tab: 'artifacts', artifactSubTab: 'team_optimizer' });
                  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                    window.scrollTo(0, 0);
                  }
                }}
                onOpenBackup={() => {
                  if (!isDemoMode) {
                    setOnboardingState(markOnboardingStep('backupChecked'));
                  }
                  setBackupModalTab('backup');
                  setIsBackupModalOpen(true);
                }}
              />
            </Suspense>
          )}
          <ErrorBoundary onRetry={handleResetViews}>
            <Suspense fallback={<ViewSkeleton type={pendingTab || activeTab} />}>
              {isTabPending && pendingTab ? (
                <ViewSkeleton type={pendingTab} />
              ) : (
                <>
                  {activeTab === 'teams' && (
                    <TeamGeneratorView
                      key={`teams-${namespaceVersion}-${isDemoMode}`}
                      ownedIds={ownedIds}
                      profiles={profiles}
                      weapons={weapons}
                      onUpdateWeapons={handleUpdateWeapons}
                      onUpdateProfile={handleUpdateProfile}
                      onUpdateProfiles={handleUpdateProfiles}
                      isDemoMode={isDemoMode}
                      onToggleDemoMode={handleToggleDemoMode}
                      onOptimizeTeam={handleOptimizeTeam}
                      evaluatedAt={sessionEvaluatedAt}
                    />
                  )}
                  {activeTab === 'pulls' && (
                    <PullAdvisorView
                      key={`pulls-${namespaceVersion}-${isDemoMode}`}
                      ownedIds={ownedIds}
                      profiles={profiles}
                      weapons={weapons}
                      evaluatedAt={sessionEvaluatedAt}
                    />
                  )}
                  {activeTab === 'endgame' && (
                    <EndgameView
                      key={`endgame-${namespaceVersion}-${isDemoMode}`}
                      ownedIds={ownedIds}
                      profiles={profiles}
                      weapons={weapons}
                      evaluatedAt={sessionEvaluatedAt}
                      onOptimizeBothHalves={handleOptimizeAbyssDual}
                    />
                  )}
                  {activeTab === 'artifacts' && (
                    <ArtifactStopView
                      key={`artifacts-${namespaceVersion}-${isDemoMode}`}
                      initialSubTab={artifactSubTab}
                      preloadedTeamIds={optimizerTeamIds}
                      preloadedAbyssHalves={optimizerAbyssHalves}
                      onSubTabChange={(sub) => {
                        setArtifactSubTab(sub);
                        navigateToRoute({
                          tab: 'artifacts',
                          artifactSubTab: sub,
                          ...(sub === 'team_optimizer' && optimizerAbyssHalves
                            ? {
                                abyssHalf1Ids: optimizerAbyssHalves.half1,
                                abyssHalf2Ids: optimizerAbyssHalves.half2,
                              }
                            : {
                                teamIds: sub === 'team_optimizer' ? optimizerTeamIds : undefined,
                              }),
                        });
                      }}
                      evaluatedAt={sessionEvaluatedAt}
                    />
                  )}
                  {activeTab === 'roster' && (
                    <RosterView
                      ownedIds={ownedIds}
                      profiles={profiles}
                      onToggleOwned={handleToggleOwned}
                      onSetRoster={handleSetRoster}
                      onUpdateProfile={handleUpdateProfile}
                      onUpdateProfiles={handleUpdateProfiles}
                      onImportProfiles={handleImportProfiles}
                      weapons={weapons}
                      onUpdateWeapons={handleUpdateWeapons}
                      storageRevision={namespaceVersion}
                      isDemoMode={isDemoMode}
                      onToggleDemoMode={handleToggleDemoMode}
                      onResetAccount={handleResetAccount}
                      onRestoreAccount={handleRestoreAccount}
                      evaluatedAt={sessionEvaluatedAt}
                    />
                  )}
                </>
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Floating Accessible Toast Notification (always visible regardless of scroll position) */}
      <div className="fixed bottom-[76px] md:bottom-5 right-4 left-4 sm:left-auto sm:w-full sm:max-w-md z-[60] pointer-events-none">
        {notification && (
          <div
            className={`pointer-events-auto p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs font-medium shadow-2xl backdrop-blur-md ${
              notification.type === 'success'
                ? 'bg-[#0c241b]/95 border-emerald-400/50 text-emerald-100'
                : 'bg-[#2a0f18]/95 border-rose-400/50 text-rose-100'
            }`}
          >
            <div
              role={notification.type === 'error' ? 'alert' : 'status'}
              aria-live={notification.type === 'error' ? 'assertive' : 'polite'}
              aria-atomic="true"
              className="flex items-start gap-2.5 min-w-0 pt-0.5"
            >
              {notification.type === 'success' ? (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 text-emerald-300 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  className="w-4 h-4 shrink-0 text-rose-300 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <span className="leading-relaxed break-words">{notification.message}</span>
            </div>
            <button
              type="button"
              onClick={dismissNotification}
              aria-label="Dismiss notification"
              className="min-w-[36px] min-h-[36px] -my-1.5 -mr-1.5 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Global Weapon Armory & Conflict Resolver Modal */}
      {isArmoryOpen && (
        <FeatureErrorBoundary
          feature="weapon-conflict-modal"
          variant="modal"
          fallbackTitle="Unable to Open Armory"
          onClose={() => setIsArmoryOpen(false)}
        >
          <Suspense fallback={<ModalLoadingFallback label="Loading Armory…" />}>
            <WeaponConflictModal
              isOpen={isArmoryOpen}
              onClose={() => setIsArmoryOpen(false)}
              weapons={weapons}
              onUpdateWeapons={handleUpdateWeapons}
              profiles={profiles}
              onUpdateProfiles={handleUpdateProfiles}
            />
          </Suspense>
        </FeatureErrorBoundary>
      )}

      {/* Global Account Backup & Restore Modal */}
      {isBackupModalOpen && (
        <FeatureErrorBoundary
          feature="account-backup-modal"
          variant="modal"
          fallbackTitle="Unable to Open Backup & Restore"
          onClose={() => setIsBackupModalOpen(false)}
        >
          <Suspense fallback={<ModalLoadingFallback label="Loading Backup & Restore…" />}>
            <AccountBackupModal
              isOpen={isBackupModalOpen}
              initialTab={backupModalTab}
              onClose={() => setIsBackupModalOpen(false)}
              onRestoreSuccess={handleRestoreAccount}
            />
          </Suspense>
        </FeatureErrorBoundary>
      )}

      {/* Global Help & Glossary Modal */}
      {isHelpModalOpen && (
        <FeatureErrorBoundary
          feature="help-guide-modal"
          variant="modal"
          fallbackTitle="Unable to Open Help Guide"
          onClose={() => setIsHelpModalOpen(false)}
        >
          <Suspense fallback={<ModalLoadingFallback label="Loading Help & Glossary…" />}>
            <LazyHelpGuideModal
              isOpen={isHelpModalOpen}
              onClose={() => setIsHelpModalOpen(false)}
            />
          </Suspense>
        </FeatureErrorBoundary>
      )}

      {/* Global Feedback & Diagnostics Reporter Modal */}
      {isFeedbackModalOpen && (
        <FeatureErrorBoundary
          feature="feedback-modal"
          variant="modal"
          fallbackTitle="Unable to Open Feedback Reporter"
          onClose={() => setIsFeedbackModalOpen(false)}
        >
          <Suspense fallback={<ModalLoadingFallback label="Loading Feedback Reporter…" />}>
            <LazyFeedbackModal
              isOpen={isFeedbackModalOpen}
              onClose={() => setIsFeedbackModalOpen(false)}
            />
          </Suspense>
        </FeatureErrorBoundary>
      )}

      {/* Opt-In Enka Showcase Gear Enrichment Modal (lazy-loaded on click only) */}
      {isEnkaEnrichOpen && pendingEnkaShowcase && (
        <FeatureErrorBoundary
          feature="enka-enrich-modal"
          variant="modal"
          fallbackTitle="Unable to Open Enka Gear Preview"
          onClose={() => setIsEnkaEnrichOpen(false)}
        >
          <Suspense fallback={<ModalLoadingFallback label="Loading Enka Showcase Preview…" />}>
            <LazyEnkaEnrichModal
              isOpen={isEnkaEnrichOpen}
              nickname={pendingEnkaShowcase.nickname}
              rawAvatarInfoList={pendingEnkaShowcase.rawAvatarInfoList}
              onClose={() => setIsEnkaEnrichOpen(false)}
              onApplied={(message) => {
                setIsEnkaEnrichOpen(false);
                setPendingEnkaShowcase(null);
                handleRestoreAccount();
                setCanUndoEnkaEnrich(true);
                showNotification('success', message, 6000);
              }}
            />
          </Suspense>
        </FeatureErrorBoundary>
      )}

      {/* Footer (extra bottom clearance on mobile for fixed bottom navigation bar) */}
      <footer className="border-t border-[#1e2234] bg-[#0c0d13] pt-6 pb-24 md:pb-6 mt-12 text-center text-xs text-zinc-400">
        <div className="max-w-7xl mx-auto px-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!isDemoMode) {
                  setOnboardingState(markOnboardingStep('backupChecked'));
                }
                setBackupModalTab('backup');
                setIsBackupModalOpen(true);
              }}
              className="min-h-[44px] md:min-h-[36px] px-3.5 py-2 rounded-lg text-xs font-semibold text-purple-300 hover:text-purple-200 hover:bg-purple-500/10 transition-colors cursor-pointer inline-flex items-center gap-2"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>Backup &amp; Restore Account</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isDemoMode) {
                  setOnboardingState(markOnboardingStep('backupChecked'));
                }
                setBackupModalTab('privacy');
                setIsBackupModalOpen(true);
              }}
              className="min-h-[44px] md:min-h-[36px] px-3.5 py-2 rounded-lg text-xs font-semibold text-zinc-300 hover:text-purple-200 hover:bg-purple-500/10 transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Shield className="w-4 h-4 text-purple-300" aria-hidden="true" />
              <span>Privacy &amp; Data</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOnboardingState(reopenOnboarding());
                setForceShowOnboarding(true);
                if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                  window.scrollTo(0, 0);
                }
              }}
              className="min-h-[44px] md:min-h-[36px] px-3.5 py-2 rounded-lg text-xs font-semibold text-zinc-300 hover:text-[#f3cf58] hover:bg-white/5 transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
              <span>Getting Started</span>
            </button>
            <button
              type="button"
              onClick={() => setIsHelpModalOpen(true)}
              className="min-h-[44px] md:min-h-[36px] px-3.5 py-2 rounded-lg text-xs font-semibold text-zinc-300 hover:text-[#f3cf58] hover:bg-white/5 transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
              <span>Help &amp; Glossary</span>
            </button>
            <button
              type="button"
              onClick={() => setIsFeedbackModalOpen(true)}
              className="min-h-[44px] md:min-h-[36px] px-3.5 py-2 rounded-lg text-xs font-semibold text-zinc-300 hover:text-sky-200 hover:bg-sky-500/10 transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
              <span>Report Issue / Feedback</span>
            </button>
          </div>
          <p className="text-zinc-300 font-medium">
            Celestia v2 · Built for Speed &amp; Accuracy. 100% Client-Side. Zero Backend Delays.
          </p>
          <p className="text-xs text-zinc-400">
            Genshin Impact is a registered trademark of HoYoverse. This project is not affiliated with HoYoverse.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
