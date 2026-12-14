import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { SavedTeamPreset } from '../types/genshin';
import type {
  CandidateSolutionSummary,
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
import {
  applyTeamOptimizerAllocationsTransaction,
  buildOptimizerRequestFromAccount,
  computeApplyAllocationDiff,
  deleteTeamPreset,
  loadSavedTeamPresets,
  OPTIMIZER_APPLY_BACKUP_KEY,
  rollbackLastTeamOptimizerApply,
  runTeamEvaluationClient,
  runTeamOptimizationClient,
  saveTeamPreset,
  type OptimizerApplyDiffItem,
} from '../services/team-optimizer-client';
import { getSavedArtifacts } from '../services/storage';
import { TeamOptimizerApplyModal } from './optimizer/TeamOptimizerApplyModal';
import { TeamOptimizerResultsPanel } from './optimizer/TeamOptimizerResultsPanel';
import { TeamOptimizerSetupPanel } from './optimizer/TeamOptimizerSetupPanel';

export interface TeamOptimizerViewProps {
  evaluatedAt?: string;
  initialTeamIds?: [string, string, string, string];
  onArtifactsApplied?: () => void;
}

const DEFAULT_TEAM_IDS: [string, string, string, string] = [
  'Xiangling',
  'Xingqiu',
  'Bennett',
  'RaidenShogun',
];

export const TeamOptimizerView: React.FC<TeamOptimizerViewProps> = ({
  evaluatedAt,
  initialTeamIds,
  onArtifactsApplied,
}) => {
  const [teamIds, setTeamIds] = useState<[string, string, string, string]>(
    initialTeamIds && new Set(initialTeamIds).size === 4 ? initialTeamIds : DEFAULT_TEAM_IDS
  );
  const initialTeamKey = initialTeamIds && new Set(initialTeamIds).size === 4 ? initialTeamIds.join(',') : null;
  const prevInitialTeamKeyRef = useRef<string | null>(initialTeamKey);
  const [config, setConfig] = useState<OptimizationConfig>(DEFAULT_OPTIMIZATION_CONFIG);
  const [scenario, setScenario] = useState<CombatScenarioConfig>(DEFAULT_COMBAT_SCENARIO);
  const [savedPresets, setSavedPresets] = useState<SavedTeamPreset[]>(() => loadSavedTeamPresets());

  const [baselineResponse, setBaselineResponse] = useState<TeamBuildEvaluationResponse | null>(null);
  const [optimizationResponse, setOptimizationResponse] = useState<TeamOptimizationResponse | null>(null);
  const [selectedSolutionId, setSelectedSolutionId] = useState<string>('recommended');
  const [appliedSolutionId, setAppliedSolutionId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTeamIds && initialTeamKey && initialTeamKey !== prevInitialTeamKeyRef.current) {
      prevInitialTeamKeyRef.current = initialTeamKey;
      setTeamIds(initialTeamIds);
      setOptimizationResponse(null);
      setAppliedSolutionId(null);
    }
  }, [initialTeamIds, initialTeamKey]);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<JointOptimizationProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [pendingApplySolution, setPendingApplySolution] = useState<CandidateSolutionSummary | null>(null);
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
    };
  }, []);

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
    setPendingApplySolution(sol);
  };

  const handleConfirmApply = () => {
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

      <TeamOptimizerApplyModal
        isOpen={pendingApplySolution !== null}
        solution={pendingApplySolution}
        diffs={pendingDiffs}
        onConfirm={handleConfirmApply}
        onClose={() => setPendingApplySolution(null)}
      />
    </div>
  );
};
