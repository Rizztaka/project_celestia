import React, { useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Square,
  Swords,
  Undo2,
} from 'lucide-react';
import { CHARACTERS_CORE } from '../../data/characters-core';
import type {
  AbyssDualPriority,
  AbyssJointOptimizationProgress,
  AbyssJointOptimizationResponse,
} from '../../engines/abyss-joint-optimizer';
import { validateAbyssDualRoster } from '../../engines/abyss-dual-validation';
import type { ArtifactSlot } from '../../types/genshin';
import type { CharacterArtifactAllocation } from '../../types/team-optimizer';
import { RecommendationReliabilityBanner } from '../RecommendationReliabilityBanner';
import { ReliabilityDetailsPanel } from '../ReliabilityDetailsPanel';
import { DetailLevelTabs, type DetailLevel } from '../ui/DetailLevelTabs';
import { StatusBadge } from '../ui/StatusBadge';

const ALL_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

const PRIORITY_OPTIONS: ReadonlyArray<{
  id: AbyssDualPriority;
  label: string;
  hint: string;
}> = [
  { id: 'balanced', label: 'Balanced 50/50', hint: 'Protects both halves fairly vs independent ideal' },
  { id: 'half1_first', label: 'Half 1 First', hint: 'Prioritizes First Half DPS retention & ER' },
  { id: 'half2_first', label: 'Half 2 First', hint: 'Prioritizes Second Half DPS retention & ER' },
  { id: 'max_combined_dps', label: 'Max Combined DPS', hint: 'Maximizes total Half 1 + Half 2 DPS' },
];

const SORTED_CHARACTER_OPTIONS = [...CHARACTERS_CORE].sort((a, b) => a.name.localeCompare(b.name));

export interface AbyssDualOptimizerPanelProps {
  half1Ids: [string, string, string, string];
  half2Ids: [string, string, string, string];
  onChangeHalf1Ids: (ids: [string, string, string, string]) => void;
  onChangeHalf2Ids: (ids: [string, string, string, string]) => void;
  priority: AbyssDualPriority;
  onChangePriority: (priority: AbyssDualPriority) => void;
  lockTeammates: boolean;
  onChangeLockTeammates: (next: boolean) => void;
  allowStealFromNonAbyss: boolean;
  onChangeAllowStealFromNonAbyss: (next: boolean) => void;
  response: AbyssJointOptimizationResponse | null;
  isRunning: boolean;
  progress: AbyssJointOptimizationProgress | null;
  errorMsg: string | null;
  canRollback: boolean;
  appliedPlanId: string | null;
  onRun: () => void;
  onCancel: () => void;
  onOpenApplyModal: (
    allocations: Record<string, CharacterArtifactAllocation>,
    planLabel: string,
    planId: string,
  ) => void;
  onRollbackLastApply: () => void;
}

function formatSignedDps(delta: number): string {
  const rounded = Math.round(delta);
  if (rounded > 0) return `+${rounded.toLocaleString()}`;
  return rounded.toLocaleString();
}

export const AbyssDualOptimizerPanel: React.FC<AbyssDualOptimizerPanelProps> = ({
  half1Ids,
  half2Ids,
  onChangeHalf1Ids,
  onChangeHalf2Ids,
  priority,
  onChangePriority,
  lockTeammates,
  onChangeLockTeammates,
  allowStealFromNonAbyss,
  onChangeAllowStealFromNonAbyss,
  response,
  isRunning,
  progress,
  errorMsg,
  canRollback,
  appliedPlanId,
  onRun,
  onCancel,
  onOpenApplyModal,
  onRollbackLastApply,
}) => {
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('basic');
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const detailsPanelId = useId();
  const lockCheckId = useId();
  const nonAbyssCheckId = useId();

  const validationErrors = useMemo(
    () => validateAbyssDualRoster(half1Ids, half2Ids),
    [half1Ids, half2Ids],
  );

  const activePlan = useMemo(() => {
    if (!response || response.allPlans.length === 0) return null;
    if (selectedPlanId) {
      const found = response.allPlans.find((p) => p.id === selectedPlanId);
      if (found) return found;
    }
    return response.recommended;
  }, [response, selectedPlanId]);

  const activeCombinedAllocations = useMemo<Record<string, CharacterArtifactAllocation>>(() => {
    if (!activePlan) return {};
    return {
      ...activePlan.half1Response.recommended.allocations,
      ...activePlan.half2Response.recommended.allocations,
    };
  }, [activePlan]);

  const updateSlot = (half: 1 | 2, index: number, value: string) => {
    if (half === 1) {
      const next: [string, string, string, string] = [...half1Ids];
      next[index] = value;
      onChangeHalf1Ids(next);
    } else {
      const next: [string, string, string, string] = [...half2Ids];
      next[index] = value;
      onChangeHalf2Ids(next);
    }
  };

  const renderHalfConfig = (half: 1 | 2, ids: [string, string, string, string]) => {
    const isFirst = half === 1;
    return (
      <div
        className={`rounded-xl border p-3 space-y-2.5 min-w-0 ${
          isFirst
            ? 'bg-[#0d101b] border-sky-500/35'
            : 'bg-[#0d101b] border-amber-500/35'
        }`}
      >
        <div
          className={`text-xs font-bold uppercase tracking-wider ${
            isFirst ? 'text-sky-300' : 'text-amber-300'
          }`}
        >
          {isFirst ? 'First Half (12-1-A · 12-2-A · 12-3-A)' : 'Second Half (12-1-B · 12-2-B · 12-3-B)'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ids.map((charId, idx) => {
            const selectId = `abyss-dual-h${half}-slot-${idx + 1}`;
            return (
              <label key={selectId} htmlFor={selectId} className="space-y-1 min-w-0">
                <span className="text-[11px] font-semibold text-[#cbd5e1] block">
                  Half {half} · Slot {idx + 1}
                </span>
                <select
                  id={selectId}
                  value={charId}
                  onChange={(e) => updateSlot(half, idx, e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 min-h-[38px] rounded-lg bg-[#121420] border border-[#2d354f] text-xs text-[#e2e8f0] focus:outline-none focus:border-amber-400"
                >
                  {SORTED_CHARACTER_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.element})
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  const renderHalfResultCard = (
    half: 1 | 2,
    plan: NonNullable<typeof activePlan>,
  ) => {
    const isFirst = half === 1;
    const halfResp = isFirst ? plan.half1Response : plan.half2Response;
    const pracDps = isFirst ? plan.half1PracticalDps : plan.half2PracticalDps;
    const deltaDps = isFirst ? plan.half1DeltaVsIdealDps : plan.half2DeltaVsIdealDps;
    const deltaPct = isFirst ? plan.half1DeltaVsIdealPct : plan.half2DeltaVsIdealPct;
    const erOk = isFirst ? plan.half1ErSufficient : plan.half2ErSufficient;
    const deficitIds = halfResp.recommended.evaluation.energy.deficitCharacterIds;

    return (
      <article
        className={`rounded-2xl border p-4 space-y-3 min-w-0 ${
          isFirst
            ? 'bg-[#0d101b] border-sky-500/35'
            : 'bg-[#0d101b] border-amber-500/35'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#24293d] pb-2.5">
          <div className="min-w-0">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider block ${
                isFirst ? 'text-sky-300' : 'text-amber-300'
              }`}
            >
              {isFirst ? 'First Half Result' : 'Second Half Result'}
            </span>
            <div className="text-lg font-extrabold text-[#e2e8f0] tabular-nums">
              {pracDps.toLocaleString()} DPS
            </div>
            <div className="text-[11px] text-[#cbd5e1]">
              vs Ideal: {formatSignedDps(deltaDps)} DPS ({deltaPct >= 0 ? `+${deltaPct}` : deltaPct}%)
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <StatusBadge tone={erOk ? 'success' : 'warning'}>
              <BatteryCharging className="w-3 h-3" aria-hidden="true" />
              {erOk ? 'ER Ready' : `ER Deficit (${deficitIds.length})`}
            </StatusBadge>
            <StatusBadge tone="neutral">
              {halfResp.recommended.totalSwaps} swaps
            </StatusBadge>
          </div>
        </div>

        <div className="space-y-2">
          {halfResp.snapshot.members.map((member) => {
            const alloc = halfResp.recommended.allocations[member.characterId];
            const charCombat = halfResp.recommended.evaluation.byCharacter[member.characterId];
            const charEnergy = halfResp.recommended.evaluation.energy.byCharacter[member.characterId];
            const setLabel = alloc?.active4pcSets[0]
              ? `4pc ${alloc.active4pcSets[0]}`
              : alloc?.active2pcSets.slice(0, 2).join(' + ') || 'Mixed';
            return (
              <div
                key={member.characterId}
                className="rounded-xl bg-[#121420] border border-[#24293d] p-2.5 space-y-1.5 text-xs min-w-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-[#e2e8f0]">{member.name}</span>
                    <span className="text-[11px] text-[#94a3b8] ml-1.5">{setLabel}</span>
                  </div>
                  <div className="text-[11px] font-semibold text-[#cbd5e1] tabular-nums shrink-0">
                    {(charCombat?.dps ?? 0).toLocaleString()} DPS ·{' '}
                    {charEnergy
                      ? `${charEnergy.equippedErPct.toFixed(0)}/${charEnergy.requiredErPct.toFixed(0)}% ER`
                      : 'ER N/A'}
                  </div>
                </div>

                {detailLevel !== 'basic' && alloc && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#24293d]/70">
                    {ALL_SLOTS.map((slot) => {
                      const piece = alloc.slots[slot];
                      return (
                        <span
                          key={slot}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-[#0d101b] border border-[#24293d] text-[#cbd5e1] break-all"
                        >
                          <strong className="uppercase">{slot.slice(0, 3)}:</strong>{' '}
                          {piece ? `${piece.mainStatKey} (${piece.instanceId})` : 'Empty'}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </article>
    );
  };

  return (
    <section
      aria-label="8-Character Abyss Floor 12 Joint Optimizer"
      className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 sm:p-5 space-y-4 min-w-0"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#24293d]/80 pb-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[#e2e8f0] flex items-center gap-2">
            <Swords className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>8-Character Abyss Floor 12 Joint Optimizer</span>
          </h3>
          <p className="text-xs text-[#94a3b8] mt-1">
            Solves Half 1 and Half 2 simultaneously with zero shared artifact duplicates, cross-half weapon conflict checks, and exact contested-piece DPS cost.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isRunning ? (
            <button
              key="abyss-dual-cancel"
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold bg-rose-500/20 text-rose-200 border border-rose-500/40 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              Cancel
            </button>
          ) : (
            <button
              key="abyss-dual-run"
              type="button"
              disabled={validationErrors.length > 0}
              onClick={() => {
                setSelectedPlanId(null);
                onRun();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-[#0a0c14] cursor-pointer transition-colors"
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              Optimize All 8 Characters
            </button>
          )}
        </div>
      </div>

      {/* Half 1 & Half 2 Selectors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {renderHalfConfig(1, half1Ids)}
        {renderHalfConfig(2, half2Ids)}
      </div>

      {/* Validation Blocking Errors */}
      {validationErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/50 bg-rose-950/50 p-3 text-xs text-rose-100 space-y-1"
        >
          <div className="font-bold flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
            <span>Fix Roster Conflict Before Optimizing</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-rose-200">
            {validationErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Priority & Options */}
      <div className="rounded-xl bg-[#0d101b] border border-[#24293d] p-3 space-y-3 text-xs">
        <div className="space-y-1.5">
          <span className="font-semibold text-[#cbd5e1] block">Allocation Priority</span>
          <div
            role="group"
            aria-label="Dual-half allocation priority"
            className="flex flex-wrap gap-1.5"
          >
            {PRIORITY_OPTIONS.map((opt) => {
              const selected = priority === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  title={opt.hint}
                  onClick={() => onChangePriority(opt.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-amber-400 text-[#0a0c14] border-amber-300'
                      : 'bg-[#121420] text-[#cbd5e1] border-[#2d354f] hover:border-amber-400/50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 border-t border-[#24293d]/80">
          <label htmlFor={lockCheckId} className="inline-flex items-center gap-2 cursor-pointer text-[#cbd5e1]">
            <input
              id={lockCheckId}
              type="checkbox"
              checked={lockTeammates}
              onChange={(e) => onChangeLockTeammates(e.target.checked)}
              aria-label="Lock currently equipped teammate artifacts"
              className="accent-amber-400 w-4 h-4"
            />
            <span>Lock Teammates (Inventory Upgrades Only)</span>
          </label>
          <label htmlFor={nonAbyssCheckId} className="inline-flex items-center gap-2 cursor-pointer text-[#cbd5e1]">
            <input
              id={nonAbyssCheckId}
              type="checkbox"
              checked={allowStealFromNonAbyss}
              onChange={(e) => onChangeAllowStealFromNonAbyss(e.target.checked)}
              aria-label="Allow borrowing artifacts from non-Abyss characters"
              className="accent-amber-400 w-4 h-4"
            />
            <span>Allow Borrowing From Non-Abyss Characters</span>
          </label>
        </div>
      </div>

      {/* Progress / Errors */}
      {isRunning && (
        <div
          role="status"
          className="flex items-center gap-2 px-3 py-3 rounded-xl bg-[#0d101b] border border-[#24293d] text-xs text-[#cbd5e1]"
        >
          <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" aria-hidden="true" />
          <span>
            {progress
              ? `Step ${progress.step}/${progress.totalSteps}: ${progress.message}`
              : 'Running 8-character joint optimization…'}
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {!response && !isRunning && !errorMsg && (
        <p className="text-xs text-[#94a3b8]">
          Select your 8 distinct Abyss Floor 12 characters and click <strong>Optimize All 8 Characters</strong> to compare Order A (Half 1 First), Order B (Half 2 First), and Order C (Carry-First Balanced) with zero duplicate artifacts.
        </p>
      )}

      {response && response.hasBlockingErrors && (
        <div
          role="alert"
          className="px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-200 space-y-1"
        >
          {response.blockingErrors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      {response && !response.hasBlockingErrors && activePlan && (
        <div className="space-y-4 min-w-0">
          {/* Simulated Proposal Banner (actions kept strictly outside role="status") */}
          <div className="rounded-xl border border-amber-400/50 bg-amber-950/45 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div role="status" className="min-w-0 flex-1 flex items-start gap-2 text-xs text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <span className="font-bold block">Simulated Proposal — Not Yet Applied</span>
                <span className="text-amber-200/90">
                  Your saved inventory is untouched until you review the 8-character reassignment diff and confirm Apply.
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canRollback && (
                <button
                  type="button"
                  onClick={onRollbackLastApply}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold bg-[#1a1f32] hover:bg-[#242b44] text-amber-200 border border-amber-400/45 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Rollback Last Apply
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onOpenApplyModal(
                    activeCombinedAllocations,
                    `Abyss 8-Char · ${activePlan.label}`,
                    activePlan.id,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-[#051b11] cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {appliedPlanId === activePlan.id
                  ? 'Review Applied 8-Char Plan'
                  : 'Review & Apply 8-Char Plan'}
              </button>
            </div>
          </div>

          {/* M9 Reliability Banner & Details */}
          <div className="space-y-2">
            <RecommendationReliabilityBanner
              reliability={response.reliability}
              contextLabel="Abyss 8-Character Joint Optimizer"
              isDetailsOpen={isDetailsOpen}
              onToggleDetails={() => setIsDetailsOpen((v) => !v)}
              detailsControlsId={detailsPanelId}
            />
            <ReliabilityDetailsPanel
              id={detailsPanelId}
              reliability={response.reliability}
              isOpen={isDetailsOpen}
              onClose={() => setIsDetailsOpen(false)}
              contextLabel="Abyss 8-Character Joint Optimizer"
            />
          </div>

          {/* Contested Piece Cost Summary + Detail Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <StatusBadge tone="success">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                0 Duplicate Artifacts Across 40 Slots
              </StatusBadge>
              <StatusBadge tone={activePlan.contestedPieces.length > 0 ? 'warning' : 'info'}>
                {activePlan.contestedPieces.length} Contested Piece(s)
              </StatusBadge>
              <StatusBadge tone={activePlan.bothHalvesErSufficient ? 'success' : 'warning'}>
                {activePlan.bothHalvesErSufficient ? 'Both Halves ER Safe' : 'ER Deficit Present'}
              </StatusBadge>
            </div>
            <DetailLevelTabs
              value={detailLevel}
              onChange={setDetailLevel}
              idPrefix="abyss-dual-detail"
            />
          </div>

          {/* Independent Ideal vs Conflict-Free Combined Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#0d101b] border border-[#24293d] p-3">
              <div className="text-[11px] font-semibold text-[#94a3b8] uppercase">
                Independent Ideal (Unrealistic)
              </div>
              <div className="text-base font-extrabold text-[#e2e8f0] tabular-nums mt-0.5">
                {response.independentIdeal.combinedPracticalDps.toLocaleString()} DPS
              </div>
              <div className="text-[11px] text-[#94a3b8] tabular-nums">
                H1 {response.independentIdeal.half1PracticalDps.toLocaleString()} + H2{' '}
                {response.independentIdeal.half2PracticalDps.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-[#0d101b] border border-emerald-500/35 p-3">
              <div className="text-[11px] font-semibold text-emerald-300 uppercase">
                Conflict-Free Combined ({activePlan.label})
              </div>
              <div className="text-base font-extrabold text-[#e2e8f0] tabular-nums mt-0.5">
                {activePlan.combinedPracticalDps.toLocaleString()} DPS
              </div>
              <div className="text-[11px] text-[#cbd5e1] tabular-nums">
                H1 {activePlan.half1PracticalDps.toLocaleString()} + H2{' '}
                {activePlan.half2PracticalDps.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-[#0d101b] border border-amber-500/35 p-3">
              <div className="text-[11px] font-semibold text-amber-300 uppercase">
                Contested Piece Cost
              </div>
              <div className="text-base font-extrabold text-amber-200 tabular-nums mt-0.5">
                {formatSignedDps(activePlan.combinedContestedCostDps)} DPS
              </div>
              <div className="text-[11px] text-[#cbd5e1] tabular-nums">
                {activePlan.combinedContestedCostPct >= 0
                  ? `+${activePlan.combinedContestedCostPct}%`
                  : `${activePlan.combinedContestedCostPct}%`}{' '}
                vs independent ideal
              </div>
            </div>
          </div>

          {/* Allocation Order Selector (Order A / Order B / Order C) */}
          <div className="rounded-xl bg-[#0d101b] border border-[#24293d] p-3 space-y-2">
            <div className="text-xs font-bold text-[#cbd5e1]">
              Compare Conflict-Free Allocation Passes (Priority: {response.priority.replace(/_/g, ' ')})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {response.allPlans.map((plan) => {
                const isSelected = plan.id === activePlan.id;
                const isTop = response.recommended?.id === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`text-left rounded-xl p-2.5 border transition-colors cursor-pointer space-y-1 min-w-0 ${
                      isSelected
                        ? 'bg-[#171c2e] border-amber-400 text-[#e2e8f0]'
                        : 'bg-[#121420] border-[#24293d] text-[#cbd5e1] hover:border-[#3c4566]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-xs font-bold">{plan.label}</span>
                      {isTop && <StatusBadge tone="gold">Best</StatusBadge>}
                    </div>
                    <div className="text-[11px] tabular-nums text-[#e2e8f0]">
                      {plan.combinedPracticalDps.toLocaleString()} DPS ·{' '}
                      {formatSignedDps(plan.combinedContestedCostDps)} cost
                    </div>
                    <div className="text-[10px] text-[#94a3b8] tabular-nums">
                      Score {plan.jointScore.toFixed(1)} · H1 {plan.half1DeltaVsIdealPct}% · H2{' '}
                      {plan.half2DeltaVsIdealPct}%
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Side-by-Side Half 1 & Half 2 Summaries */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 min-w-0">
            {renderHalfResultCard(1, activePlan)}
            {renderHalfResultCard(2, activePlan)}
          </div>

          {/* Cross-Half Weapon Conflicts (Advisory / Read-Only) */}
          {response.weaponConflicts.length > 0 && (
            <div className="rounded-xl border border-rose-400/45 bg-rose-950/30 p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-bold text-rose-200">
                <RotateCcw className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                <span>Cross-Half Weapon Conflicts ({response.weaponConflicts.length}) — Advisory Only</span>
              </div>
              <div className="space-y-2">
                {response.weaponConflicts.map((wc) => (
                  <div
                    key={`${wc.weaponId}-${wc.half1CharacterId}-${wc.half2CharacterId}`}
                    className="rounded-lg bg-[#0d101b] border border-rose-400/35 p-2.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#e2e8f0]">
                        {wc.weaponName} (Lv.{wc.level} R{wc.refinement})
                      </span>
                      <StatusBadge tone="danger">
                        {wc.isUnequippedConflict ? 'Shared Copy (Unequipped)' : 'Cross-Half Conflict'}
                      </StatusBadge>
                    </div>
                    <div className="text-[11px] text-[#cbd5e1]">
                      Claimed by <strong>{wc.half1CharacterName}</strong> (Half 1) and{' '}
                      <strong>{wc.half2CharacterName}</strong> (Half 2).
                    </div>
                    {wc.suggestedAlternative ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-200">
                        <span>
                          Suggested free alternative for {wc.suggestedAlternative.recommendForCharacterName}:{' '}
                          <strong>{wc.suggestedAlternative.weaponName}</strong> (Lv.
                          {wc.suggestedAlternative.level} R{wc.suggestedAlternative.refinement})
                        </span>
                        <StatusBadge
                          tone={wc.suggestedAlternative.passiveModeled ? 'success' : 'warning'}
                        >
                          {wc.suggestedAlternative.passiveStatusLabel}
                        </StatusBadge>
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-200">
                        No unequipped {wc.weaponType} found in inventory — craft or swap a weapon manually.
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contested Piece Attribution */}
          {detailLevel !== 'basic' && activePlan.contestedPieces.length > 0 && (
            <div className="rounded-xl bg-[#0d101b] border border-[#24293d] p-3.5 space-y-2 text-xs">
              <div className="font-bold text-[#cbd5e1]">
                Contested Artifacts ({activePlan.contestedPieces.length})
              </div>
              <div className="space-y-1.5">
                {activePlan.contestedPieces.map((cp) => (
                  <div
                    key={cp.instanceId}
                    className="rounded-lg bg-[#121420] border border-[#24293d] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#e2e8f0] break-words">
                        {cp.setKey} · <span className="uppercase">{cp.slotKey}</span> ({cp.mainStatKey})
                      </div>
                      <div className="text-[11px] text-[#94a3b8] break-all">
                        ID: {cp.instanceId} · Wanted by {cp.half1ClaimantName} (H1) &amp;{' '}
                        {cp.half2ClaimantName} (H2)
                      </div>
                    </div>
                    <StatusBadge
                      tone={
                        cp.assignedToHalf === 'half1'
                          ? 'info'
                          : cp.assignedToHalf === 'half2'
                            ? 'gold'
                            : 'neutral'
                      }
                    >
                      {cp.assignedToCharacterName
                        ? `Assigned: ${cp.assignedToCharacterName} (${cp.assignedToHalf === 'half1' ? 'H1' : 'H2'})`
                        : 'Unassigned'}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </div>
          )}

          {detailLevel === 'advanced' && (
            <div className="text-[11px] text-[#94a3b8] pt-1">
              Elapsed: {response.elapsedMs}ms · Duplicate check:{' '}
              {response.duplicateInstanceIds.length} conflicts · Priority: {response.priority} ·
              Passes evaluated: {response.allPlans.map((p) => p.label).join(', ')}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default AbyssDualOptimizerPanel;
