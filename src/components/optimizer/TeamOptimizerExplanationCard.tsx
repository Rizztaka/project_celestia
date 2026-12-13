import React from 'react';
import { Info, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  CandidateSolutionSummary,
  TeamCombatEvaluation,
  TeamResinRoiReport,
} from '../../types/team-optimizer';

export interface OptimizerPlainExplanation {
  headline: string;
  energySummary: string;
  reasons: string[];
  tradeoffs: string[];
}

export function buildOptimizerPlainExplanation(
  evalResult: TeamCombatEvaluation,
  baseline?: TeamCombatEvaluation,
  activeSolution?: CandidateSolutionSummary | null,
  resinRoi?: TeamResinRoiReport | null,
): OptimizerPlainExplanation {
  const memberIds = Object.keys(evalResult.energy.byCharacter);
  const readyCount = memberIds.filter((id) => evalResult.energy.byCharacter[id]?.isSufficient).length;
  const deficits = memberIds
    .map((id) => evalResult.energy.byCharacter[id])
    .filter((e) => e && !e.isSufficient);

  const energySummary =
    deficits.length === 0
      ? `All ${readyCount}/${memberIds.length} teammates meet their rotation ER requirement cleanly.`
      : `${deficits.length} teammate(s) have an ER deficit (${deficits
          .map((d) => {
            const name = evalResult.byCharacter[d.characterId]?.characterName ?? d.characterId;
            return `${name}: ${d.equippedErPct.toFixed(0)}% / ${d.requiredErPct.toFixed(0)}%`;
          })
          .join(', ')}), which reduces Practical DPS when Bursts slip.`;

  const deltaPct =
    baseline && baseline.practicalDps > 0
      ? Math.round(((evalResult.practicalDps - baseline.practicalDps) / baseline.practicalDps) * 1000) / 10
      : 0;

  let headline = `Evaluated ${evalResult.practicalDps.toLocaleString()} Practical Team DPS across a ${evalResult.effectiveRotationDurationSec.toFixed(1)}s rotation.`;
  if (activeSolution) {
    const modeLabel =
      activeSolution.objective === 'balanced'
        ? 'Balanced (DPS + ER + Comfort)'
        : activeSolution.objective === 'max_damage'
          ? 'Max Theoretical DPS'
          : activeSolution.objective === 'comfortable'
            ? 'Comfortable & ER Safe'
            : 'Resin Efficiency';
    headline = `${activeSolution.label} (${modeLabel}): ${deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`} Practical DPS vs. your current equipped builds (${activeSolution.totalSwaps} swap${activeSolution.totalSwaps === 1 ? '' : 's'}).`;
  }

  const reasons: string[] = [];
  if (activeSolution?.reasons?.length) {
    reasons.push(...activeSolution.reasons.slice(0, 3));
  }
  const topBuffs = [...evalResult.buffUptimes]
    .sort((a, b) => b.uptimeRatio - a.uptimeRatio)
    .slice(0, 2);
  if (topBuffs.length > 0) {
    reasons.push(
      `Key modeled teammate buffs: ${topBuffs
        .map((b) => `${b.sourceName} (${Math.round(b.uptimeRatio * 100)}% uptime)`)
        .join(', ')}.`,
    );
  }
  if (resinRoi) {
    reasons.push(resinRoi.stopFarmingSummary);
  }
  if (reasons.length === 0) {
    reasons.push('Evaluates all 4 characters jointly rather than isolated individual Roll Value scores.');
  }

  const tradeoffs: string[] = [];
  if (activeSolution?.objectiveScore.tradeOffSummary) {
    tradeoffs.push(activeSolution.objectiveScore.tradeOffSummary);
  }
  if (activeSolution?.objectiveScore.sacrifices?.length) {
    tradeoffs.push(...activeSolution.objectiveScore.sacrifices);
  }
  if (evalResult.unsupportedMechanics.length > 0) {
    tradeoffs.push(
      `Approximation notice: ${evalResult.unsupportedMechanics.length} kit/weapon mechanic(s) use role-calibrated defaults and are flagged as Qualified under M9.`,
    );
  }

  return { headline, energySummary, reasons, tradeoffs };
}

export interface TeamOptimizerExplanationCardProps {
  evaluation: TeamCombatEvaluation;
  baseline?: TeamCombatEvaluation;
  activeSolution?: CandidateSolutionSummary | null;
  resinRoi?: TeamResinRoiReport | null;
}

export const TeamOptimizerExplanationCard: React.FC<TeamOptimizerExplanationCardProps> = ({
  evaluation,
  baseline,
  activeSolution,
  resinRoi,
}) => {
  const explanation = buildOptimizerPlainExplanation(
    evaluation,
    baseline,
    activeSolution,
    resinRoi,
  );

  return (
    <section
      aria-label="Why This Recommendation"
      className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center gap-2 text-sm font-bold text-[#f3cf58]">
        <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
        <h3>Why This Recommendation</h3>
      </div>

      <p className="text-xs font-semibold text-[#e2e8f0] leading-relaxed">
        {explanation.headline}
      </p>

      <div className="bg-[#0d101b] border border-[#24293d] rounded-xl px-3 py-2 text-xs text-[#cbd5e1] flex items-start gap-2">
        <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{explanation.energySummary}</span>
      </div>

      <ul className="space-y-1.5 text-xs text-[#cbd5e1] list-disc list-inside">
        {explanation.reasons.map((r, idx) => (
          <li key={idx} className="leading-relaxed">
            {r}
          </li>
        ))}
      </ul>

      {explanation.tradeoffs.length > 0 && (
        <div className="bg-amber-950/30 border border-amber-500/35 rounded-xl p-3 text-xs text-amber-100 space-y-1">
          <div className="font-bold flex items-center gap-1.5 text-amber-200">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Important Trade-offs &amp; Assumptions</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-amber-100/90">
            {explanation.tradeoffs.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
