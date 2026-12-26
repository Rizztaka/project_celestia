import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { SavedTeamPreset } from '../types/genshin';
import type {
  CandidateSolutionSummary,
  CharacterArtifactAllocation,
  CombatScenarioConfig,
  OptimizationConfig,
  TeamBuildEvaluationResponse,
  TeamOptimizationResponse,
} from '../types/team-optimizer';
import {
  DEFAULT_COMBAT_SCENARIO,
  DEFAULT_OPTIMIZATION_CONFIG,
} from '../types/team-optimizer';
import type { JointOptimizationProgress } from '../engines/joint-artifact-optimizer';
import type {
  WeaponCoOptimizationProgress,
  WeaponCoOptimizationResponse,
} from '../engines/weapon-co-optimizer';
import type { UnifiedProgressionRoiResponse } from '../engines/unified-progression-roi';
import type {
  AbyssDualPriority,
  AbyssJointOptimizationProgress,
  AbyssJointOptimizationResponse,
} from '../engines/abyss-joint-optimizer';
import {
  applyTeamOptimizerAllocationsTransaction,
  buildOptimizerRequestFromAccount,
  computeApplyAllocationDiff,
  deleteTeamPreset,
  loadSavedTeamPresets,
  OPTIMIZER_APPLY_BACKUP_KEY,
  rollbackLastTeamOptimizerApply,
  runAbyssDualOptimizationClient,
  runTeamEvaluationClient,
  runTeamOptimizationClient,
  runUnifiedProgressionRoiClient,
  runWeaponCoOptimizationClient,
  saveTeamPreset,
  type OptimizerApplyDiffItem,
} from '../services/team-optimizer-client';
import { getSavedArtifacts, getSavedProfiles, getSavedWeapons } from '../services/storage';
import { TeamOptimizerApplyModal } from './optimizer/TeamOptimizerApplyModal';
import { TeamOptimizerResultsPanel } from './optimizer/TeamOptimizerResultsPanel';
import { TeamOptimizerSetupPanel } from './optimizer/TeamOptimizerSetupPanel';

const LazyUpgradePlanPanel = lazy(() => import('./optimizer/TeamUpgradePlanPanel'));
const LazyWeaponWhatIfPanel = lazy(() => import('./optimizer/WeaponWhatIfPanel'));
const LazyAbyssDualOptimizerPanel = lazy(() => import('./optimizer/AbyssDualOptimizerPanel'));

type OptimizerSubTab = 'artifacts' | 'upgrade_plan' | 'weapon_what_if' | 'abyss_dual';

export interface AbyssDualTeamIdsProp {
  half1: [string, string, string, string];
  half2: [string, string, string, string];
}

export interface TeamOptimizerViewProps {
  evaluatedAt?: string;
  initialTeamIds?: [string, string, string, string];
  initialAbyssHalves?: AbyssDualTeamIdsProp;
  onArtifactsApplied?: () => void;
}

const DEFAULT_TEAM_IDS: [string, string, string, string] = [
  'Xiangling',
  'Xingqiu',
  'Bennett',
  'RaidenShogun',
];

const DEFAULT_ABYSS_HALF2_IDS: [string, string, string, string] = [
  'Neuvillette',
  'Furina',
  'KaedeharaKazuha',
  'Xilonen',
];

export const TeamOptimizerView: React.FC<TeamOptimizerViewProps> = ({
  evaluatedAt,
  initialTeamIds,
  initialAbyssHalves,
  onArtifactsApplied,
}) => {
  const [teamIds, setTeamIds] = useState<[string, string, string, string]>(
    initialTeamIds && new Set(initialTeamIds).size === 4 ? initialTeamIds : DEFAULT_TEAM_IDS
  );
  const initialTeamKey = initialTeamIds && new Set(initialTeamIds).size === 4 ? initialTeamIds.join(',') : null;
  const prevInitialTeamKeyRef = useRef<string | null>(initialTeamKey);
  const initialAbyssKey = initialAbyssHalves
    ? `${initialAbyssHalves.half1.join(',')}|${initialAbyssHalves.half2.join(',')}`
    : null;
  const prevInitialAbyssKeyRef = useRef<string | null>(initialAbyssKey);
  const [config, setConfig] = useState<OptimizationConfig>(DEFAULT_OPTIMIZATION_CONFIG);
  const [scenario, setScenario] = useState<CombatScenarioConfig>(DEFAULT_COMBAT_SCENARIO);
  const [savedPresets, setSavedPresets] = useState<SavedTeamPreset[]>(() => loadSavedTeamPresets());

  const [baselineResponse, setBaselineResponse] = useState<TeamBuildEvaluationResponse | null>(null);
  const [optimizationResponse, setOptimizationResponse] = useState<TeamOptimizationResponse | null>(null);
  const [selectedSolutionId, setSelectedSolutionId] = useState<string>('recommended');
  const [appliedSolutionId, setAppliedSolutionId] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<OptimizerSubTab>(
    initialAbyssHalves ? 'abyss_dual' : 'artifacts',
  );

  // Phase 4B: 8-Character Abyss Floor 12 Joint Optimizer state
  const [abyssHalf1Ids, setAbyssHalf1Ids] = useState<[string, string, string, string]>(
    initialAbyssHalves ? initialAbyssHalves.half1 : DEFAULT_TEAM_IDS,
  );
  const [abyssHalf2Ids, setAbyssHalf2Ids] = useState<[string, string, string, string]>(
    initialAbyssHalves ? initialAbyssHalves.half2 : DEFAULT_ABYSS_HALF2_IDS,
  );
  const [abyssPriority, setAbyssPriority] = useState<AbyssDualPriority>('balanced');
  const [abyssLockTeammates, setAbyssLockTeammates] = useState<boolean>(false);
  const [abyssAllowStealNonAbyss, setAbyssAllowStealNonAbyss] = useState<boolean>(true);
  const [abyssResponse, setAbyssResponse] = useState<AbyssJointOptimizationResponse | null>(null);
  const [isAbyssRunning, setIsAbyssRunning] = useState(false);
  const [abyssProgress, setAbyssProgress] = useState<AbyssJointOptimizationProgress | null>(null);
  const [abyssErrorMsg, setAbyssErrorMsg] = useState<string | null>(null);
  const [appliedAbyssPlanId, setAppliedAbyssPlanId] = useState<string | null>(null);
  const abyssAbortRef = useRef<AbortController | null>(null);

  // Phase 4A: Upgrade Plan (Unified ROI) state
  const [roiResponse, setRoiResponse] = useState<UnifiedProgressionRoiResponse | null>(null);
  const [isRoiRunning, setIsRoiRunning] = useState(false);
  const [roiErrorMsg, setRoiErrorMsg] = useState<string | null>(null);
  const roiAbortRef = useRef<AbortController | null>(null);

  // Phase 4A: Weapon + Artifact Co-Optimization state
  const [weaponTargetId, setWeaponTargetId] = useState<string>(teamIds[0]);
  const [includeWhatIfWeapons, setIncludeWhatIfWeapons] = useState(true);
  const [whatIfRefinement, setWhatIfRefinement] = useState(1);
  const [weaponResponse, setWeaponResponse] = useState<WeaponCoOptimizationResponse | null>(null);
  const [isWeaponRunning, setIsWeaponRunning] = useState(false);
  const [weaponProgress, setWeaponProgress] = useState<WeaponCoOptimizationProgress | null>(null);
  const [weaponErrorMsg, setWeaponErrorMsg] = useState<string | null>(null);
  const weaponAbortRef = useRef<AbortController | null>(null);

  const resetPhase4State = useCallback(() => {
    roiAbortRef.current?.abort();
    weaponAbortRef.current?.abort();
    setIsRoiRunning(false);
    setIsWeaponRunning(false);
    setRoiResponse(null);
    setRoiErrorMsg(null);
    setWeaponResponse(null);
    setWeaponErrorMsg(null);
    setWeaponProgress(null);
  }, []);

  useEffect(() => {
    if (!teamIds.includes(weaponTargetId)) {
      setWeaponTargetId(teamIds[0]);
    }
  }, [teamIds, weaponTargetId]);

  useEffect(() => {
    if (initialTeamIds && initialTeamKey && initialTeamKey !== prevInitialTeamKeyRef.current) {
      prevInitialTeamKeyRef.current = initialTeamKey;
      setTeamIds(initialTeamIds);
      setOptimizationResponse(null);
      setAppliedSolutionId(null);
      resetPhase4State();
    }
  }, [initialTeamIds, initialTeamKey, resetPhase4State]);

  useEffect(() => {
    if (initialAbyssHalves && initialAbyssKey && initialAbyssKey !== prevInitialAbyssKeyRef.current) {
      prevInitialAbyssKeyRef.current = initialAbyssKey;
      abyssAbortRef.current?.abort();
      setIsAbyssRunning(false);
      setAbyssHalf1Ids(initialAbyssHalves.half1);
      setAbyssHalf2Ids(initialAbyssHalves.half2);
      setAbyssResponse(null);
      setAbyssErrorMsg(null);
      setAppliedAbyssPlanId(null);
      setActiveSubTab('abyss_dual');
    }
  }, [initialAbyssHalves, initialAbyssKey]);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<JointOptimizationProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [pendingApplySolution, setPendingApplySolution] = useState<CandidateSolutionSummary | null>(null);
  const [pendingApplyCustom, setPendingApplyCustom] = useState<{
    allocations: Record<string, CharacterArtifactAllocation>;
    label: string;
    planId: string;
  } | null>(null);
  const [pendingDiffs, setPendingDiffs] = useState<OptimizerApplyDiffItem[]>([]);
  const [canRollback, setCanRollback] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(OPTIMIZER_APPLY_BACKUP_KEY) !== null;
    } catch {
      return false;
    }
  });

  const abortRef = useRef<AbortController | null>(null);
  const baselineAbortRef = useRef<AbortController | null>(null);

  const refreshBaseline = useCallback(
    async (ids: [string, string, string, string]) => {
      if (new Set(ids).size < 4) return;
      baselineAbortRef.current?.abort();
      const controller = new AbortController();
      baselineAbortRef.current = controller;
      try {
        const req = buildOptimizerRequestFromAccount(
          ids.map((characterId) => ({ characterId })),
          { scenario, config },
        );
        if (evaluatedAt !== undefined) {
          req.executionContext = { evaluatedAt };
        }
        const evalRes = await runTeamEvaluationClient(req, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setBaselineResponse(evalRes);
          setErrorMsg(null);
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        setErrorMsg(err instanceof Error ? err.message : 'Unable to evaluate team snapshot.');
      }
    },
    [evaluatedAt, scenario, config],
  );

  useEffect(() => {
    void refreshBaseline(teamIds);
  }, [teamIds, refreshBaseline]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      baselineAbortRef.current?.abort();
      roiAbortRef.current?.abort();
      weaponAbortRef.current?.abort();
      abyssAbortRef.current?.abort();
    };
  }, []);

  const handleRunAbyssDual = async () => {
    abyssAbortRef.current?.abort();
    const controller = new AbortController();
    abyssAbortRef.current = controller;
    setIsAbyssRunning(true);
    setAbyssErrorMsg(null);
    setAppliedAbyssPlanId(null);
    setAbyssProgress({
      phase: 'validating',
      step: 0,
      totalSteps: 5,
      message: 'Preparing 8-character Abyss solver…',
    });
    try {
      const res = await runAbyssDualOptimizationClient(
        {
          half1Ids: abyssHalf1Ids,
          half2Ids: abyssHalf2Ids,
          rawArtifacts: getSavedArtifacts(),
          profiles: getSavedProfiles(),
          ownedWeapons: getSavedWeapons(),
          priority: abyssPriority,
          lockTeammates: abyssLockTeammates,
          allowStealFromNonAbyss: abyssAllowStealNonAbyss,
          config,
          ...(evaluatedAt !== undefined ? { executionContext: { evaluatedAt } } : {}),
        },
        {
          signal: controller.signal,
          onProgress: (p) => setAbyssProgress(p),
        },
      );
      if (!controller.signal.aborted) {
        setAbyssResponse(res);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setStatusNotice('Abyss dual-team optimization cancelled.');
      } else {
        setAbyssErrorMsg(
          err instanceof Error ? err.message : 'Abyss dual-team optimization failed.',
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsAbyssRunning(false);
      }
    }
  };

  const handleRunUpgradePlan = async () => {
    if (new Set(teamIds).size < 4) return;
    roiAbortRef.current?.abort();
    const controller = new AbortController();
    roiAbortRef.current = controller;
    setIsRoiRunning(true);
    setRoiErrorMsg(null);
    try {
      const req = buildOptimizerRequestFromAccount(
        teamIds.map((characterId) => ({ characterId })),
        { scenario, config },
      );
      if (evaluatedAt !== undefined) {
        req.executionContext = { evaluatedAt };
      }
      const res = await runUnifiedProgressionRoiClient(req, undefined, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setRoiResponse(res);
      }
    } catch (err: unknown) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        setRoiErrorMsg(err instanceof Error ? err.message : 'Unable to evaluate upgrade plan.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsRoiRunning(false);
      }
    }
  };

  const handleRunWeaponWhatIf = async () => {
    if (new Set(teamIds).size < 4) return;
    weaponAbortRef.current?.abort();
    const controller = new AbortController();
    weaponAbortRef.current = controller;
    setIsWeaponRunning(true);
    setWeaponErrorMsg(null);
    setWeaponProgress({ completedWeapons: 0, totalWeapons: 1, currentWeaponName: 'Preparing…' });
    try {
      const baseReq = buildOptimizerRequestFromAccount(
        teamIds.map((characterId) => ({ characterId })),
        { scenario, config },
      );
      if (evaluatedAt !== undefined) {
        baseReq.executionContext = { evaluatedAt };
      }
      const res = await runWeaponCoOptimizationClient(
        {
          ...baseReq,
          targetCharacterId: weaponTargetId,
          includeWhatIfWeapons,
          whatIfRefinement,
        },
        {
          signal: controller.signal,
          onProgress: (p) => setWeaponProgress(p),
        },
      );
      if (!controller.signal.aborted) {
        setWeaponResponse(res);
      }
    } catch (err: unknown) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        setWeaponErrorMsg(err instanceof Error ? err.message : 'Weapon comparison failed.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsWeaponRunning(false);
      }
    }
  };

  const handleRunOptimize = async () => {
    if (new Set(teamIds).size < 4) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsRunning(true);
    setProgress({ phase: 'preparing', completedEvaluations: 0, estimatedTotal: 1, bestPracticalDps: 0 });
    setErrorMsg(null);
    setStatusNotice(null);
    setAppliedSolutionId(null);

    try {
      const req = buildOptimizerRequestFromAccount(
        teamIds.map((characterId) => ({ characterId })),
        { scenario, config },
      );
      if (evaluatedAt !== undefined) {
        req.executionContext = { evaluatedAt };
      }
      const res = await runTeamOptimizationClient(req, {
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      if (!controller.signal.aborted) {
        setOptimizationResponse(res);
        setSelectedSolutionId(res.recommended.id);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setStatusNotice('Optimization cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Optimization failed unexpectedly.');
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleOpenApplyModal = (sol: CandidateSolutionSummary) => {
    const diffs = computeApplyAllocationDiff(getSavedArtifacts(), sol.allocations);
    setPendingDiffs(diffs);
    setPendingApplyCustom(null);
    setPendingApplySolution(sol);
  };

  const handleOpenCustomApplyModal = (
    allocations: Record<string, CharacterArtifactAllocation>,
    label: string,
    planId: string,
  ) => {
    const diffs = computeApplyAllocationDiff(getSavedArtifacts(), allocations);
    setPendingDiffs(diffs);
    setPendingApplySolution(null);
    setPendingApplyCustom({ allocations, label, planId });
  };

  const handleConfirmApply = () => {
    if (pendingApplyCustom) {
      const { allocations, planId } = pendingApplyCustom;
      const tx = applyTeamOptimizerAllocationsTransaction(allocations);
      setPendingApplyCustom(null);
      if (!tx.ok) {
        setErrorMsg(tx.error ?? 'Failed to apply 8-character artifact changes.');
        return;
      }
      if (tx.movedCount > 0) {
        setCanRollback(true);
      }
      setAppliedAbyssPlanId(planId);
      setStatusNotice(`Applied ${tx.movedCount} artifact location change(s) across 8 Abyss characters cleanly.`);
      onArtifactsApplied?.();
      void refreshBaseline(teamIds);
      return;
    }

    if (!pendingApplySolution) return;
    const appliedId = pendingApplySolution.id;
    const tx = applyTeamOptimizerAllocationsTransaction(pendingApplySolution.allocations);
    setPendingApplySolution(null);
    if (!tx.ok) {
      setErrorMsg(tx.error ?? 'Failed to apply artifact changes.');
      return;
    }
    if (tx.movedCount > 0) {
      setCanRollback(true);
    }
    setAppliedSolutionId(appliedId);
    setStatusNotice(`Applied ${tx.movedCount} artifact location change(s) cleanly.`);
    onArtifactsApplied?.();
    void refreshBaseline(teamIds);
  };

  const handleRollback = () => {
    const ok = rollbackLastTeamOptimizerApply();
    if (ok) {
      setCanRollback(false);
      setAppliedSolutionId(null);
      setAppliedAbyssPlanId(null);
      setStatusNotice('Rolled back to pre-optimizer artifact layout.');
      onArtifactsApplied?.();
      void refreshBaseline(teamIds);
    } else {
      setErrorMsg('No valid rollback snapshot found.');
    }
  };

  return (
    <div className="space-y-6">
      <TeamOptimizerSetupPanel
        teamIds={teamIds}
        onChangeTeamIds={(ids) => {
          setTeamIds(ids);
          setOptimizationResponse(null);
          setAppliedSolutionId(null);
          resetPhase4State();
        }}
        config={config}
        onChangeConfig={setConfig}
        scenario={scenario}
        onChangeScenario={setScenario}
        savedPresets={savedPresets}
        onSavePreset={(name) => {
          saveTeamPreset({
            id: `preset_${Date.now()}`,
            name,
            characterIds: [...teamIds],
            objective: config.objective,
            updatedAt: new Date().toISOString(),
          });
          setSavedPresets(loadSavedTeamPresets());
        }}
        onDeletePreset={(id) => {
          deleteTeamPreset(id);
          setSavedPresets(loadSavedTeamPresets());
        }}
        onSelectPreset={(preset) => {
          if (preset.characterIds.length === 4) {
            setTeamIds(preset.characterIds as [string, string, string, string]);
            if (preset.objective) {
              setConfig((c) => ({ ...c, objective: preset.objective! }));
            }
            setOptimizationResponse(null);
            setAppliedSolutionId(null);
            resetPhase4State();
          }
        }}
        isRunning={isRunning}
        progress={progress}
        onRunOptimize={() => void handleRunOptimize()}
        onCancelOptimize={() => abortRef.current?.abort()}
        onResetAll={() => {
          setTeamIds(DEFAULT_TEAM_IDS);
          setConfig(DEFAULT_OPTIMIZATION_CONFIG);
          setScenario(DEFAULT_COMBAT_SCENARIO);
          setOptimizationResponse(null);
          setAppliedSolutionId(null);
          setErrorMsg(null);
          setStatusNotice(null);
          resetPhase4State();
        }}
      />

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-sm text-rose-200 font-medium"
        >
          {errorMsg}
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-sm text-emerald-200 font-medium"
        >
          {statusNotice}
        </div>
      )}

      {/* Phase 4A Sub-View Navigation */}
      <div
        role="tablist"
        aria-label="Team Optimizer Analysis Views"
        className="flex flex-wrap gap-2 bg-[#0d101b] border border-[#24293d] rounded-2xl p-1.5 scroll-mt-24"
      >
        {(
          [
            { id: 'artifacts', label: 'Artifacts & Team DPS' },
            { id: 'abyss_dual', label: 'Abyss Dual (8-Char)' },
            { id: 'upgrade_plan', label: 'Upgrade Plan (ROI)' },
            { id: 'weapon_what_if', label: 'Weapon What-If' },
          ] as const
        ).map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (activeSubTab !== tab.id) {
                  roiAbortRef.current?.abort();
                  weaponAbortRef.current?.abort();
                  abyssAbortRef.current?.abort();
                  setIsRoiRunning(false);
                  setIsWeaponRunning(false);
                  setIsAbyssRunning(false);
                  setActiveSubTab(tab.id);
                }
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-amber-400 text-[#0a0c14]'
                  : 'text-[#cbd5e1] hover:bg-[#1a1f32]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeSubTab === 'artifacts' && (
        <TeamOptimizerResultsPanel
          baselineResponse={baselineResponse}
          optimizationResponse={optimizationResponse}
          scenario={scenario}
          selectedSolutionId={selectedSolutionId}
          appliedSolutionId={appliedSolutionId}
          onSelectSolutionId={setSelectedSolutionId}
          onOpenApplyModal={handleOpenApplyModal}
          canRollback={canRollback}
          onRollbackLastApply={handleRollback}
        />
      )}

      {activeSubTab === 'abyss_dual' && (
        <Suspense
          fallback={
            <div className="p-4 rounded-2xl bg-[#121420] border border-[#24293d] text-xs text-[#94a3b8]">
              Loading 8-Character Abyss Joint Optimizer…
            </div>
          }
        >
          <LazyAbyssDualOptimizerPanel
            half1Ids={abyssHalf1Ids}
            half2Ids={abyssHalf2Ids}
            onChangeHalf1Ids={(ids) => {
              abyssAbortRef.current?.abort();
              setIsAbyssRunning(false);
              setAbyssHalf1Ids(ids);
              setAbyssResponse(null);
              setAppliedAbyssPlanId(null);
            }}
            onChangeHalf2Ids={(ids) => {
              abyssAbortRef.current?.abort();
              setIsAbyssRunning(false);
              setAbyssHalf2Ids(ids);
              setAbyssResponse(null);
              setAppliedAbyssPlanId(null);
            }}
            priority={abyssPriority}
            onChangePriority={(next) => {
              setAbyssPriority(next);
              setAbyssResponse(null);
              setAppliedAbyssPlanId(null);
            }}
            lockTeammates={abyssLockTeammates}
            onChangeLockTeammates={(next) => {
              setAbyssLockTeammates(next);
              setAbyssResponse(null);
              setAppliedAbyssPlanId(null);
            }}
            allowStealFromNonAbyss={abyssAllowStealNonAbyss}
            onChangeAllowStealFromNonAbyss={(next) => {
              setAbyssAllowStealNonAbyss(next);
              setAbyssResponse(null);
              setAppliedAbyssPlanId(null);
            }}
            response={abyssResponse}
            isRunning={isAbyssRunning}
            progress={abyssProgress}
            errorMsg={abyssErrorMsg}
            canRollback={canRollback}
            appliedPlanId={appliedAbyssPlanId}
            onRun={() => void handleRunAbyssDual()}
            onCancel={() => {
              abyssAbortRef.current?.abort();
              setIsAbyssRunning(false);
            }}
            onOpenApplyModal={handleOpenCustomApplyModal}
            onRollbackLastApply={handleRollback}
          />
        </Suspense>
      )}

      {activeSubTab === 'upgrade_plan' && (
        <Suspense
          fallback={
            <div className="p-4 rounded-2xl bg-[#121420] border border-[#24293d] text-xs text-[#94a3b8]">
              Loading Upgrade Plan…
            </div>
          }
        >
          <LazyUpgradePlanPanel
            response={roiResponse}
            isRunning={isRoiRunning}
            errorMsg={roiErrorMsg}
            onRun={() => void handleRunUpgradePlan()}
            onCancel={() => {
              roiAbortRef.current?.abort();
              setIsRoiRunning(false);
            }}
          />
        </Suspense>
      )}

      {activeSubTab === 'weapon_what_if' && (
        <Suspense
          fallback={
            <div className="p-4 rounded-2xl bg-[#121420] border border-[#24293d] text-xs text-[#94a3b8]">
              Loading Weapon Co-Optimizer…
            </div>
          }
        >
          <LazyWeaponWhatIfPanel
            teamMembers={
              baselineResponse?.snapshot.members.map((m) => ({
                characterId: m.characterId,
                name: m.name,
              })) ?? teamIds.map((id) => ({ characterId: id, name: id }))
            }
            targetCharacterId={weaponTargetId}
            onChangeTargetCharacterId={(id) => {
              weaponAbortRef.current?.abort();
              setIsWeaponRunning(false);
              setWeaponTargetId(id);
              setWeaponResponse(null);
            }}
            includeWhatIfWeapons={includeWhatIfWeapons}
            onChangeIncludeWhatIfWeapons={setIncludeWhatIfWeapons}
            whatIfRefinement={whatIfRefinement}
            onChangeWhatIfRefinement={setWhatIfRefinement}
            response={weaponResponse}
            isRunning={isWeaponRunning}
            progress={weaponProgress}
            errorMsg={weaponErrorMsg}
            onRun={() => void handleRunWeaponWhatIf()}
            onCancel={() => {
              weaponAbortRef.current?.abort();
              setIsWeaponRunning(false);
            }}
          />
        </Suspense>
      )}

      <TeamOptimizerApplyModal
        isOpen={pendingApplySolution !== null || pendingApplyCustom !== null}
        solution={pendingApplySolution}
        diffs={pendingDiffs}
        titleOverride={
          pendingApplyCustom ? `Confirm 8-Character Reassignment (${pendingApplyCustom.label})` : undefined
        }
        subtitleOverride={
          pendingApplyCustom
            ? 'A single pre-apply safety snapshot covers all 40 Abyss artifact slots so 1-click Rollback restores exact prior ownership.'
            : undefined
        }
        onConfirm={handleConfirmApply}
        onClose={() => {
          setPendingApplySolution(null);
          setPendingApplyCustom(null);
        }}
      />
    </div>
  );
};
