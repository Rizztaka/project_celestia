import React, { useId, useState } from 'react';
import { AlertTriangle, BatteryCharging, Loader2, Shield, Square, Swords } from 'lucide-react';
import type {
  WeaponCoOptimizationProgress,
  WeaponCoOptimizationResponse,
  WeaponOwnershipStatus,
} from '../../engines/weapon-co-optimizer';
import { RecommendationReliabilityBanner } from '../RecommendationReliabilityBanner';
import { ReliabilityDetailsPanel } from '../ReliabilityDetailsPanel';
import { DetailLevelTabs, type DetailLevel } from '../ui/DetailLevelTabs';
import { StatusBadge } from '../ui/StatusBadge';

export interface WeaponWhatIfPanelProps {
  teamMembers: Array<{ characterId: string; name: string }>;
  targetCharacterId: string;
  onChangeTargetCharacterId: (id: string) => void;
  includeWhatIfWeapons: boolean;
  onChangeIncludeWhatIfWeapons: (next: boolean) => void;
  whatIfRefinement: number;
  onChangeWhatIfRefinement: (r: number) => void;
  response: WeaponCoOptimizationResponse | null;
  isRunning: boolean;
  progress: WeaponCoOptimizationProgress | null;
  errorMsg: string | null;
  onRun: () => void;
  onCancel: () => void;
}

function ownershipBadge(status: WeaponOwnershipStatus, borrowedFrom: string | null): {
  tone: 'success' | 'info' | 'warning' | 'neutral';
  label: string;
} {
  switch (status) {
    case 'equipped':
      return { tone: 'success', label: 'Equipped' };
    case 'owned_free':
      return { tone: 'info', label: 'Owned (Free)' };
    case 'owned_equipped_by_other':
      return { tone: 'warning', label: `Borrowed (${borrowedFrom ?? 'Other'})` };
    case 'what_if':
      return { tone: 'neutral', label: 'What-If (Not Owned)' };
  }
}

export const WeaponWhatIfPanel: React.FC<WeaponWhatIfPanelProps> = ({
  teamMembers,
  targetCharacterId,
  onChangeTargetCharacterId,
  includeWhatIfWeapons,
  onChangeIncludeWhatIfWeapons,
  whatIfRefinement,
  onChangeWhatIfRefinement,
  response,
  isRunning,
  progress,
  errorMsg,
  onRun,
  onCancel,
}) => {
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('basic');
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const detailsPanelId = useId();
  const memberSelectId = useId();
  const refSelectId = useId();
  const whatIfCheckId = useId();

  return (
    <section
      aria-label="Weapon and Artifact Co-Optimization What-If"
      className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#24293d]/80 pb-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[#e2e8f0] flex items-center gap-2">
            <Swords className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Weapon + Artifact Co-Optimization (What-If)</span>
          </h3>
          <p className="text-xs text-[#94a3b8] mt-1">
            Compares owned and optional unowned weapons while recomputing full-team ER and re-pairing artifacts per weapon. Strictly read-only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isRunning ? (
            <button
              key="weapon-cancel"
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/20 text-rose-200 border border-rose-500/40 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              Cancel
            </button>
          ) : (
            <button
              key="weapon-run"
              type="button"
              onClick={onRun}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-[#0a0c14] cursor-pointer transition-colors"
            >
              <Swords className="w-3.5 h-3.5" aria-hidden="true" />
              Compare Weapons
            </button>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#0d101b] border border-[#24293d] rounded-xl p-3 text-xs">
        <label htmlFor={memberSelectId} className="space-y-1">
          <span className="font-semibold text-[#cbd5e1] block">Target Character</span>
          <select
            id={memberSelectId}
            value={targetCharacterId}
            onChange={(e) => onChangeTargetCharacterId(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[#121420] border border-[#2d354f] text-[#e2e8f0] focus:outline-none focus:border-amber-400"
          >
            {teamMembers.map((m) => (
              <option key={m.characterId} value={m.characterId}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <label htmlFor={refSelectId} className="space-y-1">
          <span className="font-semibold text-[#cbd5e1] block">What-If Refinement</span>
          <select
            id={refSelectId}
            value={whatIfRefinement}
            disabled={!includeWhatIfWeapons}
            onChange={(e) => onChangeWhatIfRefinement(Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[#121420] border border-[#2d354f] text-[#e2e8f0] disabled:opacity-50 focus:outline-none focus:border-amber-400"
          >
            {[1, 2, 3, 4, 5].map((r) => (
              <option key={r} value={r}>
                R{r}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end pb-1">
          <label htmlFor={whatIfCheckId} className="inline-flex items-center gap-2 cursor-pointer text-[#cbd5e1] font-medium">
            <input
              id={whatIfCheckId}
              type="checkbox"
              checked={includeWhatIfWeapons}
              onChange={(e) => onChangeIncludeWhatIfWeapons(e.target.checked)}
              aria-label="Include unowned What-If weapons"
              className="w-6 h-6 shrink-0 rounded border-[#2d354f] accent-amber-400 cursor-pointer"
            />
            <span>Include What-If (Not Owned)</span>
          </label>
        </div>
      </div>

      {isRunning && (
        <div
          role="status"
          className="flex items-center gap-2 px-3 py-3 rounded-xl bg-[#0d101b] border border-[#24293d] text-xs text-[#cbd5e1]"
        >
          <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" aria-hidden="true" />
          <span>
            Co-optimizing weapons &amp; artifacts
            {progress ? ` (${progress.completedWeapons}/${progress.totalWeapons}: ${progress.currentWeaponName})` : '…'}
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
          Select a teammate and click <strong>Compare Weapons</strong> to benchmark owned and optional unowned weapons with automatic artifact re-pairing and teammate ER relief tracking.
        </p>
      )}

      {response && (
        <div className="space-y-4">
          <div className="space-y-2">
            <RecommendationReliabilityBanner
              reliability={response.reliability}
              contextLabel="Weapon + Artifact Co-Optimizer"
              isDetailsOpen={isDetailsOpen}
              onToggleDetails={() => setIsDetailsOpen((p) => !p)}
              detailsControlsId={detailsPanelId}
            />
            <ReliabilityDetailsPanel
              id={detailsPanelId}
              reliability={response.reliability}
              isOpen={isDetailsOpen}
              onClose={() => setIsDetailsOpen(false)}
              contextLabel="Weapon + Artifact Co-Optimizer"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 text-[#cbd5e1]">
              <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
              <span>{response.readOnlyDisclaimer}</span>
            </div>
            <DetailLevelTabs
              value={detailLevel}
              onChange={setDetailLevel}
              idPrefix="weapon-whatif-detail"
            />
          </div>

          <div className="space-y-2.5">
            {response.candidates.map((cand) => {
              const badge = ownershipBadge(cand.ownershipStatus, cand.borrowedFrom);
              return (
                <article
                  key={cand.id}
                  className="bg-[#0d101b] border border-[#24293d] rounded-xl p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#e2e8f0] break-words">
                          {cand.weaponName}
                        </span>
                        <span className="text-[11px] font-semibold text-[#94a3b8]">
                          ★{cand.rarity} · Lv.{cand.level} R{cand.refinement}
                        </span>
                        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                        {!cand.passiveModeled && (
                          <StatusBadge tone="warning">Base Stats Only</StatusBadge>
                        )}
                      </div>
                      <div className="text-[11px] text-[#94a3b8] flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>
                          Sets: {cand.active4pcSets[0] ? `4pc ${cand.active4pcSets[0]}` : cand.active2pcSets.slice(0, 2).join(' + ') || 'Mixed'}
                        </span>
                        <span>Artifact swaps: {cand.swapCount}</span>
                        <span className="inline-flex items-center gap-1">
                          <BatteryCharging className="w-3 h-3 text-sky-400" aria-hidden="true" />
                          Target ER: {cand.targetEquippedErPct.toFixed(0)}% / Req {cand.targetRequiredErPct.toFixed(0)}%
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-extrabold ${
                          cand.practicalDpsDelta > 0
                            ? 'text-emerald-300'
                            : cand.practicalDpsDelta < 0
                              ? 'text-rose-300'
                              : 'text-[#e2e8f0]'
                        }`}
                      >
                        {cand.practicalDpsDelta >= 0 ? `+${cand.practicalDpsDelta.toLocaleString()}` : cand.practicalDpsDelta.toLocaleString()} DPS
                      </div>
                      <div className="text-[11px] font-semibold text-[#94a3b8]">
                        {cand.practicalDpsDeltaPct >= 0 ? `+${cand.practicalDpsDeltaPct.toFixed(1)}%` : `${cand.practicalDpsDeltaPct.toFixed(1)}%`} vs Current
                        {cand.teamErDeficitDelta < 0 && (
                          <span className="text-emerald-400 ml-1">({cand.teamErDeficitDelta} ER deficit)</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {detailLevel !== 'basic' && cand.teammateErReliefSummary.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-2 border-t border-[#24293d]/70 text-[11px]">
                      {cand.teammateErReliefSummary.map((tm) => (
                        <div
                          key={tm.characterId}
                          className="px-2 py-1 rounded-lg bg-[#121420] border border-[#24293d] flex items-center justify-between gap-1"
                        >
                          <span className="text-[#cbd5e1] truncate">{tm.name} Req ER</span>
                          <span className={tm.deltaPct < 0 ? 'text-emerald-300 font-semibold shrink-0' : 'text-[#94a3b8] shrink-0'}>
                            {tm.requiredErAfterPct.toFixed(0)}% ({tm.deltaPct > 0 ? `+${tm.deltaPct}` : tm.deltaPct}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {cand.unsupportedNotes.length > 0 && (detailLevel === 'advanced' || !cand.passiveModeled) && (
                    <div className="flex items-start gap-1.5 text-[11px] text-amber-200/90 pt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
                      <span>{cand.unsupportedNotes.join(' ')}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
export default WeaponWhatIfPanel;
