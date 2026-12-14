import React, { useId, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  CheckCircle2,
  ClipboardCopy,
  Flame,
  Hammer,
  Layers,
  Shield,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type { ArtifactSlot } from '../../types/genshin';
import {
  type CandidateSolutionSummary,
  type CombatScenarioConfig,
  DEFAULT_COMBAT_SCENARIO,
  type TeamBuildEvaluationResponse,
  type TeamOptimizationResponse,
} from '../../types/team-optimizer';
import { RecommendationReliabilityBanner } from '../RecommendationReliabilityBanner';
import { ReliabilityDetailsPanel } from '../ReliabilityDetailsPanel';
import { StatusBadge } from '../ui/StatusBadge';
import { DetailLevelTabs, type DetailLevel } from '../ui/DetailLevelTabs';
import { TermTooltip } from '../TermTooltip';
import { TeamOptimizerExplanationCard } from './TeamOptimizerExplanationCard';
import { exportTeamToGCSimConfig } from '../../services/gcsim-adapter';

const SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

const SLOT_SHORT: Record<ArtifactSlot, string> = {
  flower: 'FLW',
  plume: 'PLM',
  sands: 'SND',
  goblet: 'GOB',
  circlet: 'CIR',
};

export interface TeamOptimizerResultsPanelProps {
  baselineResponse: TeamBuildEvaluationResponse | null;
  optimizationResponse: TeamOptimizationResponse | null;
  scenario?: CombatScenarioConfig;
  selectedSolutionId: string;
  appliedSolutionId?: string | null;
  onSelectSolutionId: (id: string) => void;
  onOpenApplyModal: (solution: CandidateSolutionSummary) => void;
  canRollback: boolean;
  onRollbackLastApply: () => void;
}

export const TeamOptimizerResultsPanel: React.FC<TeamOptimizerResultsPanelProps> = ({
  baselineResponse,
  optimizationResponse,
  scenario = DEFAULT_COMBAT_SCENARIO,
  selectedSolutionId,
  appliedSolutionId = null,
  onSelectSolutionId,
  onOpenApplyModal,
  canRollback,
  onRollbackLastApply,
}) => {
  const detailsPanelId = useId();
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('detailed');
  const [showGCSim, setShowGCSim] = useState(false);
  const [copiedGCSim, setCopiedGCSim] = useState(false);

  const reliability = optimizationResponse?.reliability ?? baselineResponse?.reliability ?? null;
  const snapshot = optimizationResponse?.snapshot ?? baselineResponse?.snapshot ?? null;
  const baselineEval =
    (appliedSolutionId ? baselineResponse?.evaluation : optimizationResponse?.baseline) ??
    optimizationResponse?.baseline ??
    baselineResponse?.evaluation ??
    null;

  if (!snapshot || !baselineEval) {
    return null;
  }

  const allSolutions: CandidateSolutionSummary[] = optimizationResponse
    ? [optimizationResponse.recommended, ...optimizationResponse.alternatives]
    : [];

  const activeSolution =
    allSolutions.find((s) => s.id === selectedSolutionId) ??
    optimizationResponse?.recommended ??
    null;

  const displayedEval = activeSolution?.evaluation ?? baselineEval;
  const statTargets = optimizationResponse?.statTargets ?? baselineResponse?.statTargets ?? {};
  const resinRoi = optimizationResponse?.resinRoi ?? null;

  const practicalDelta =
    baselineEval.practicalDps > 0
      ? Math.round(((displayedEval.practicalDps - baselineEval.practicalDps) / baselineEval.practicalDps) * 1000) / 10
      : 0;

  const erReadyCount = Object.values(displayedEval.energy.byCharacter).filter((e) => e.isSufficient).length;
  const gcsimSnapshot =
    activeSolution && snapshot
      ? {
          ...snapshot,
          members: snapshot.members.map((m) => {
            const alloc = activeSolution.allocations[m.characterId];
            if (!alloc) return m;
            return {
              ...m,
              artifacts: Object.fromEntries(
                SLOTS.flatMap((slot) => (alloc.slots[slot] ? [[slot, alloc.slots[slot]!]] : [])),
              ),
              active2pcSets: alloc.active2pcSets,
              active4pcSets: alloc.active4pcSets,
            };
          }),
        }
      : snapshot;
  const gcsimExport = showGCSim ? exportTeamToGCSimConfig(gcsimSnapshot, scenario) : null;

  return (
    <div className="space-y-6">
      {/* M9 Reliability Disclosure & M13 Honest Mechanics Warning */}
      <div className="space-y-2">
        {reliability && (
          <>
            <RecommendationReliabilityBanner
              reliability={reliability}
              contextLabel="Team-Aware Artifact Optimizer"
              isDetailsOpen={isDetailsOpen}
              onToggleDetails={() => setIsDetailsOpen((p) => !p)}
              detailsControlsId={detailsPanelId}
            />
            <ReliabilityDetailsPanel
              id={detailsPanelId}
              reliability={reliability}
              isOpen={isDetailsOpen}
              onClose={() => setIsDetailsOpen(false)}
              contextLabel="Team-Aware Artifact Optimizer"
            />
          </>
        )}

        {displayedEval.unsupportedMechanics.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-3 text-xs text-amber-200 space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              Unmodeled / Approximated Kit Mechanics ({displayedEval.unsupportedMechanics.length})
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-amber-200/90">
              {displayedEval.unsupportedMechanics.slice(0, 4).map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Team Overview Metrics Strip + Progressive Disclosure Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#94a3b8]">
          Explanation Depth:
        </span>
        <DetailLevelTabs
          value={detailLevel}
          onChange={setDetailLevel}
          idPrefix="team-opt-detail"
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#121420] border border-[#24293d] rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8] flex items-center gap-1">
            <span>Practical Team DPS</span>
            <TermTooltip termKey="practical_vs_theoretical_dps" />
          </div>
          <div className="text-2xl font-extrabold text-[#e2e8f0] mt-1">
            {displayedEval.practicalDps.toLocaleString()}
          </div>
          <div className="text-xs font-semibold mt-1 text-emerald-400">
            {practicalDelta >= 0 ? `+${practicalDelta}%` : `${practicalDelta}%`} vs Current ({baselineEval.practicalDps.toLocaleString()})
          </div>
        </div>

        <div className="bg-[#121420] border border-[#24293d] rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8]">
            Theoretical Peak DPS
          </div>
          <div className="text-2xl font-extrabold text-amber-300 mt-1">
            {displayedEval.theoreticalDps.toLocaleString()}
          </div>
          <div className="text-xs text-[#94a3b8] mt-1">
            {displayedEval.effectiveRotationDurationSec.toFixed(1)}s rotation cycle
          </div>
        </div>

        <div className="bg-[#121420] border border-[#24293d] rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8] flex items-center gap-1">
            <span>Rotation ER Sufficiency</span>
            <TermTooltip termKey="er_requirement" />
          </div>
          <div className="text-2xl font-extrabold text-[#e2e8f0] mt-1 flex items-center gap-2">
            {erReadyCount} / {snapshot.members.length}
            {erReadyCount === snapshot.members.length ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-400" aria-hidden="true" />
            )}
          </div>
          <div className="text-xs text-[#94a3b8] mt-1">
            Reliability {displayedEval.rotationReliabilityScore}/100 · Favonius procs: {displayedEval.energy.totalFavoniusProcsPerRotation}
          </div>
        </div>

        <div className="bg-[#121420] border border-[#24293d] rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8]">
            Team Comfort & Sustainability
          </div>
          <div className="text-2xl font-extrabold text-[#e2e8f0] mt-1 flex items-center gap-2">
            {displayedEval.comfortScore} / 100
            <Shield className="w-5 h-5 text-sky-400" aria-hidden="true" />
          </div>
          <div className="text-xs text-[#94a3b8] mt-1 truncate" title={displayedEval.rotationSummary}>
            {displayedEval.rotationSummary}
          </div>
        </div>
      </div>

      {/* Solution Comparison Tabs + Apply / Rollback Bar */}
      {optimizationResponse && activeSolution && (
        <div className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24293d]/80 pb-2.5 text-xs">
            {appliedSolutionId !== null && appliedSolutionId === activeSolution.id ? (
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="success">Applied to Saved Inventory</StatusBadge>
                <span className="text-zinc-300">
                  This configuration was written to your saved inventory (Rollback Last Apply remains available).
                </span>
              </div>
            ) : activeSolution.totalSwaps > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="warning">
                  Simulated Proposal — Not Yet Applied to Inventory
                </StatusBadge>
                <span className="text-zinc-300">
                  Previewing {activeSolution.totalSwaps} proposed artifact change(s). Your saved account inventory is unchanged until you confirm Apply.
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="success">Matches Currently Equipped Gear</StatusBadge>
                <span className="text-zinc-300">
                  No artifact reassignments needed for this solution.
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {allSolutions.map((sol) => {
              const selected = sol.id === activeSolution.id;
              return (
                <button
                  key={sol.id}
                  type="button"
                  onClick={() => onSelectSolutionId(sol.id)}
                  aria-pressed={selected}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-amber-400 text-[#0a0c14] border-amber-300'
                      : 'bg-[#0d101b] text-[#cbd5e1] border-[#2d354f] hover:border-amber-400/50'
                  }`}
                >
                  {sol.label} ({sol.practicalDpsGainPct >= 0 ? `+${sol.practicalDpsGainPct}%` : `${sol.practicalDpsGainPct}%`} · {sol.totalSwaps} swaps)
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canRollback && (
              <button
                type="button"
                onClick={onRollbackLastApply}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#1a1f32] hover:bg-[#232a42] text-amber-300 border border-amber-500/40 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                Rollback Last Apply
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenApplyModal(activeSolution)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-[#051b11] transition-colors cursor-pointer shadow"
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              Review & Apply Artifacts ({activeSolution.totalSwaps} swaps)
            </button>
          </div>
          </div>
        </div>
      )}

      {/* Plain-English Explanation Card (visible across Basic, Detailed & Advanced) */}
      <TeamOptimizerExplanationCard
        evaluation={displayedEval}
        baseline={baselineEval}
        activeSolution={activeSolution}
        resinRoi={resinRoi}
      />

      {/* 4 Character Cards: Allocations, ER Gauge, Dynamic Stat Targets (Detailed & Advanced) */}
      {detailLevel !== 'basic' && (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {snapshot.members.map((member) => {
          const cid = member.characterId;
          const cBreak = displayedEval.byCharacter[cid];
          const erEval = displayedEval.energy.byCharacter[cid];
          const alloc = activeSolution?.allocations[cid];
          const targets = statTargets[cid]?.targets ?? [];
          const activeSetsLabel =
            (alloc?.active4pcSets[0] ? `4pc ${alloc.active4pcSets[0]}` : '') ||
            ((alloc?.active2pcSets.length ?? 0) > 0
              ? `2pc ${alloc?.active2pcSets.slice(0, 2).join(' + ')}`
              : member.active4pcSets[0]
                ? `4pc ${member.active4pcSets[0]}`
                : 'Mixed / Flex');

          return (
            <article
              key={cid}
              className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 border-b border-[#24293d]/70 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#e2e8f0] flex items-center gap-2">
                    {member.name}
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#1b2033] text-[#cbd5e1] border border-[#2f3854]">
                      Lv.{member.level} · C{member.constellation}
                    </span>
                  </h3>
                  <div className="text-xs text-[#94a3b8] mt-0.5">
                    {member.weapon ? `${member.weapon.name} (R${member.weapon.refinement})` : 'No weapon equipped'} ·{' '}
                    <span className="text-amber-300 font-semibold">{activeSetsLabel}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-extrabold text-[#e2e8f0]">
                    {cBreak?.damageSharePct.toFixed(1)}% Share
                  </div>
                  <div className="text-xs text-[#94a3b8]">{cBreak?.dps.toLocaleString()} DPS</div>
                </div>
              </div>

              {/* Energy Balance Bar */}
              {erEval && (
                <div className="bg-[#0d101b] border border-[#24293d] rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-[#cbd5e1] font-medium">
                    <BatteryCharging
                      className={`w-4 h-4 ${erEval.isSufficient ? 'text-emerald-400' : 'text-rose-400'}`}
                      aria-hidden="true"
                    />
                    Energy Recharge: <strong>{erEval.equippedErPct.toFixed(1)}%</strong>
                  </span>
                  <span className={erEval.isSufficient ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                    Req {erEval.requiredErPct.toFixed(1)}% ({erEval.erMarginPct >= 0 ? `+${erEval.erMarginPct.toFixed(1)}%` : `${erEval.erMarginPct.toFixed(1)}%`})
                  </span>
                </div>
              )}

              {/* Slot Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {SLOTS.map((slot) => {
                  const recPiece = alloc?.slots[slot] ?? member.artifacts[slot] ?? null;
                  const prevPiece = member.artifacts[slot] ?? null;
                  const changed = (recPiece?.instanceId ?? null) !== (prevPiece?.instanceId ?? null);
                  const stolenFrom = alloc?.borrowedFromTeammates.find((b) => b.slotKey === slot);
                  return (
                    <div
                      key={slot}
                      className={`p-2 rounded-lg border text-[11px] ${
                        changed
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'bg-[#0d101b] border-[#24293d]'
                      }`}
                    >
                      <div className="font-bold text-[#94a3b8] flex items-center justify-between">
                        <span>{SLOT_SHORT[slot]}</span>
                        {changed && <span className="text-emerald-300">NEW</span>}
                      </div>
                      <div className="text-[#e2e8f0] font-semibold truncate mt-0.5" title={recPiece?.normalizedSetKey ?? 'Empty'}>
                        {recPiece ? recPiece.mainStatKey.replace('_', '%') : '—'}
                      </div>
                      <div className="text-[10px] text-[#94a3b8] truncate">
                        {recPiece ? `+${recPiece.level} ★${recPiece.rarity}` : 'Missing'}
                      </div>
                      {stolenFrom && (
                        <div className="text-[10px] text-amber-300 font-semibold truncate">
                          From {stolenFrom.previousOwner}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Team-Aware Stat Target Bands */}
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">
                  Team-Adjusted Stat Targets (Sheet vs Combat Buffed)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {targets.map((t) => (
                    <div
                      key={t.stat}
                      className="bg-[#0d101b] border border-[#24293d] rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-[#e2e8f0]">
                        <span>{t.label}</span>
                        <span className="text-amber-300">
                          {t.currentUnbuffedValue} <ArrowRight className="inline w-3 h-3" aria-hidden="true" /> {t.currentCombatBuffedValue}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#94a3b8] mt-0.5 flex justify-between">
                        <span>Target: {t.minimumRequirement}–{t.optimalTarget}</span>
                        <span>+{t.marginalTeamDpsPerRollPct}%/roll</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {/* M13.8 Resin ROI & Stop-Farming Advisor (Detailed & Advanced) */}
      {detailLevel !== 'basic' && resinRoi && (
        <section
          aria-label="Resin ROI and Stop-Farming Advisor"
          className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#24293d]/80 pb-3">
            <div>
              <h3 className="text-base font-bold text-[#e2e8f0] flex items-center gap-2">
                <Hammer className="w-4 h-4 text-amber-400" aria-hidden="true" />
                Resin ROI & Stop-Farming Advisor
              </h3>
              <p className="text-xs text-[#cbd5e1] mt-1">{resinRoi.stopFarmingSummary}</p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border self-start ${
                resinRoi.shouldStopFarmingTeam
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
            >
              {resinRoi.shouldStopFarmingTeam ? 'Stop Farming Domain' : 'Upgrade Opportunity Available'}
            </span>
          </div>

          {resinRoi.sharedDomains.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                Multi-Character Domain Synergies
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {resinRoi.sharedDomains.map((d) => (
                  <div
                    key={d.domainName}
                    className="bg-[#0d101b] border border-amber-500/30 rounded-xl p-3 text-xs space-y-1"
                  >
                    <div className="font-bold text-[#e2e8f0] flex items-center justify-between">
                      <span>{d.domainName}</span>
                      <span className="text-amber-300">+{d.combinedTeamDpsGainPer1kResinPct}% / 1k Resin</span>
                    </div>
                    <p className="text-[#94a3b8]">{d.guidance}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {resinRoi.perCharacter.map((c) => (
              <div
                key={c.characterId}
                className="bg-[#0d101b] border border-[#24293d] rounded-xl p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between font-bold text-[#e2e8f0]">
                  <span>
                    #{c.priorityRank} {c.characterName}
                  </span>
                  <span className="text-emerald-300">+{c.expectedTeamDpsGainPer1kResinPct}%/1k</span>
                </div>
                <div className="text-[11px] font-semibold text-amber-300">
                  {c.recommendedAction.replace(/_/g, ' ')} · {c.weakestSlot ?? 'Flex'}
                </div>
                <div className="text-[11px] text-[#94a3b8]">
                  Est. {c.expectedResinDaysRange} ({c.primaryTargetSet})
                </div>
                <p className="text-[11px] text-[#cbd5e1] line-clamp-2">{c.reasons[0]}</p>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-[#94a3b8]">{resinRoi.costAssumptionsDisclaimer}</p>
        </section>
      )}

      {/* Advanced Breakdown & GCSim Export Helper (Advanced View) */}
      {detailLevel === 'advanced' && (
      <div className="space-y-4">
        <div className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#e2e8f0]">
            Modeled Buff Uptimes &amp; Reaction Breakdown
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {displayedEval.buffUptimes.slice(0, 8).map((b) => (
              <div
                key={b.effectId}
                className="bg-[#0d101b] border border-[#24293d] rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-zinc-200 truncate">{b.sourceName}</span>
                <span className="font-mono font-bold text-amber-300 shrink-0">
                  {Math.round(b.uptimeRatio * 100)}% uptime
                </span>
              </div>
            ))}
          </div>
          {Object.keys(displayedEval.reactionTotals).length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1 text-xs">
              {Object.entries(displayedEval.reactionTotals).map(([rx, dmg]) => (
                <span
                  key={rx}
                  className="px-2.5 py-1 rounded-lg bg-[#0d101b] border border-[#24293d] font-mono text-sky-200"
                >
                  {rx}: {Math.round(dmg).toLocaleString()}
                </span>
              ))}
            </div>
          )}
        </div>
      <div className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowGCSim((v) => !v)}
            aria-expanded={showGCSim}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#cbd5e1] hover:text-amber-300 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            {showGCSim ? 'Hide gcsim Export Script' : 'Export Team to gcsim Script'}
          </button>
          {gcsimExport && (
            <button
              type="button"
              onClick={async () => {
                try {
                  if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(gcsimExport.script);
                    setCopiedGCSim(true);
                    setTimeout(() => setCopiedGCSim(false), 1800);
                  }
                } catch {
                  setCopiedGCSim(false);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#1a1f32] text-[#e2e8f0] border border-[#2d354f] cursor-pointer"
            >
              <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
              {copiedGCSim ? 'Copied' : 'Copy Script'}
            </button>
          )}
        </div>
        {gcsimExport && (
          <div className="space-y-2">
            {gcsimExport.unmappableEntities.length > 0 && (
              <p className="text-xs text-amber-300">
                Partial export: {gcsimExport.unmappableEntities.join(' ')}
              </p>
            )}
            <pre className="p-3 bg-[#090b12] border border-[#24293d] rounded-xl text-[11px] text-[#cbd5e1] overflow-x-auto max-h-56">
              {gcsimExport.script}
            </pre>
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
};
