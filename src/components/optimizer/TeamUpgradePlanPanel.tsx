import React, { useId, useState } from 'react';
import { AlertTriangle, Crown, Hammer, Loader2, Sparkles, Square } from 'lucide-react';
import type { UnifiedProgressionRoiResponse } from '../../engines/unified-progression-roi';
import { RecommendationReliabilityBanner } from '../RecommendationReliabilityBanner';
import { ReliabilityDetailsPanel } from '../ReliabilityDetailsPanel';
import { DetailLevelTabs, type DetailLevel } from '../ui/DetailLevelTabs';
import { StatusBadge } from '../ui/StatusBadge';

export interface TeamUpgradePlanPanelProps {
  response: UnifiedProgressionRoiResponse | null;
  isRunning: boolean;
  errorMsg: string | null;
  onRun: () => void;
  onCancel: () => void;
}

const AXIS_LABEL: Record<string, string> = {
  character_level: 'Char Level / Asc',
  weapon_level: 'Weapon Level',
  talent_upgrade: 'Talent Upgrade',
  artifact_farming: 'Artifact Domain (RNG)',
};

export const TeamUpgradePlanPanel: React.FC<TeamUpgradePlanPanelProps> = ({
  response,
  isRunning,
  errorMsg,
  onRun,
  onCancel,
}) => {
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('basic');
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const detailsPanelId = useId();

  const visibleActions = response
    ? detailLevel === 'basic'
      ? response.actions.slice(0, 6)
      : response.actions
    : [];

  return (
    <section
      aria-label="Unified Progression ROI Upgrade Plan"
      className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#24293d]/80 pb-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[#e2e8f0] flex items-center gap-2">
            <Hammer className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Unified Upgrade Plan (ROI)</span>
          </h3>
          <p className="text-xs text-[#94a3b8] mt-1">
            Compares guaranteed upgrades (Character Lv., Weapon Lv., Talents) against RNG artifact farming in one Resin-normalized ranking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isRunning ? (
            <button
              key="roi-cancel"
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/20 text-rose-200 border border-rose-500/40 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              Cancel
            </button>
          ) : (
            <button
              key="roi-run"
              type="button"
              onClick={onRun}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-[#0a0c14] cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {response ? 'Re-evaluate Upgrade Plan' : 'Run Upgrade Plan'}
            </button>
          )}
        </div>
      </div>

      {isRunning && (
        <div
          role="status"
          className="flex items-center gap-2 px-3 py-3 rounded-xl bg-[#0d101b] border border-[#24293d] text-xs text-[#cbd5e1]"
        >
          <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" aria-hidden="true" />
          <span>Evaluating counterfactual level, weapon, talent, and artifact upgrades…</span>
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
          Click <strong>Run Upgrade Plan</strong> to rank every guaranteed Resin upgrade and artifact domain recommendation for the current 4-character team.
        </p>
      )}

      {response && (
        <div className="space-y-4">
          <div className="space-y-2">
            <RecommendationReliabilityBanner
              reliability={response.reliability}
              contextLabel="Unified Progression ROI"
              isDetailsOpen={isDetailsOpen}
              onToggleDetails={() => setIsDetailsOpen((p) => !p)}
              detailsControlsId={detailsPanelId}
            />
            <ReliabilityDetailsPanel
              id={detailsPanelId}
              reliability={response.reliability}
              isOpen={isDetailsOpen}
              onClose={() => setIsDetailsOpen(false)}
              contextLabel="Unified Progression ROI"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#cbd5e1]">
              Baseline Practical DPS:{' '}
              <strong className="text-[#e2e8f0]">
                {response.baselinePracticalDps.toLocaleString()}
              </strong>
              {response.guaranteedTopPick && (
                <span className="ml-2 text-emerald-300 font-semibold">
                  · Best guaranteed: {response.guaranteedTopPick.plainSummary}
                </span>
              )}
            </div>
            <DetailLevelTabs
              value={detailLevel}
              onChange={setDetailLevel}
              idPrefix="upgrade-plan-detail"
            />
          </div>

          {visibleActions.length === 0 ? (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-200">
              All core upgrades are near ceiling for this team. No high-ROI Resin actions remain.
            </div>
          ) : (
            <ol className="space-y-2">
              {visibleActions.map((action) => (
                <li
                  key={action.id}
                  className="bg-[#0d101b] border border-[#24293d] rounded-xl p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-amber-300">#{action.rank}</span>
                        <span className="text-xs font-bold text-[#e2e8f0] break-words">
                          {action.label}
                        </span>
                        <StatusBadge tone={action.guaranteeType === 'guaranteed' ? 'success' : 'warning'}>
                          {action.guaranteeType === 'guaranteed' ? 'Guaranteed' : 'RNG'}
                        </StatusBadge>
                        {action.requiresCrown && (
                          <StatusBadge tone="info">
                            <Crown className="w-3 h-3 inline mr-0.5" aria-hidden="true" />
                            1 Crown
                          </StatusBadge>
                        )}
                      </div>
                      <p className="text-xs text-[#cbd5e1]">{action.plainSummary}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-extrabold text-emerald-300">
                        +{action.teamDpsPctPer1000Resin.toFixed(2)}% / 1k R
                      </div>
                      <div className="text-[11px] text-[#94a3b8]">
                        {AXIS_LABEL[action.axis] ?? action.axis}
                      </div>
                    </div>
                  </div>

                  {detailLevel !== 'basic' && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#94a3b8] pt-1 border-t border-[#24293d]/70">
                      <span>DPS delta: +{action.practicalDpsDelta.toLocaleString()} (+{action.practicalDpsDeltaPct.toFixed(1)}%)</span>
                      <span>Est. Resin: ~{action.estimatedResinCost.toLocaleString()}</span>
                      <span>Confidence: {action.confidence.replace(/_/g, ' ')}</span>
                    </div>
                  )}

                  {detailLevel === 'advanced' && action.notes.length > 0 && (
                    <ul className="list-disc list-inside text-[11px] text-[#94a3b8] space-y-0.5">
                      {action.notes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}

          {/* Segregated Primogems / Wishes What-If Section (never mixed into Resin/1k) */}
          <div className="pt-3 border-t border-[#24293d] space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Optional Pull / Constellation What-If (Primogems / Wishes — Separate From Resin)
              </h4>
            </div>

            {response.pullWhatIfs.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {response.pullWhatIfs.map((pw) => (
                  <div
                    key={pw.id}
                    className="bg-[#0d101b] border border-sky-500/30 rounded-xl p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-[#e2e8f0]">
                      <span>{pw.label}</span>
                      <span className="text-sky-300">
                        {pw.practicalDpsDeltaPct >= 0 ? `+${pw.practicalDpsDeltaPct.toFixed(1)}%` : `${pw.practicalDpsDeltaPct.toFixed(1)}%`} DPS
                      </span>
                    </div>
                    <div className="text-[11px] text-[#94a3b8]">
                      Avg ~{pw.estimatedAveragePulls} pulls (~{pw.estimatedAveragePrimogems.toLocaleString()} Primogems) · {pw.targetLabel}
                    </div>
                    {detailLevel !== 'basic' && (
                      <p className="text-[11px] text-[#cbd5e1]">{pw.rationale}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#94a3b8]">
                No modeled next-step constellation upgrades available for this team.
              </p>
            )}

            {response.excludedPullWhatIfs.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5 text-[11px] text-amber-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Excluded Unmodeled Constellations ({response.excludedPullWhatIfs.length})
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-amber-200/90">
                  {response.excludedPullWhatIfs.map((ex) => (
                    <li key={ex.label}>
                      <strong>{ex.label}:</strong> {ex.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-[11px] text-[#94a3b8]">{response.costAssumptionsDisclaimer}</p>
            <p className="text-[11px] text-[#94a3b8]">{response.pullCostDisclaimer}</p>
          </div>
        </div>
      )}
    </section>
  );
};
export default TeamUpgradePlanPanel;
