import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import type { SavedTeamPreset } from '../../types/genshin';
import type {
  CombatScenarioConfig,
  OptimizationConfig,
  OptimizationObjective,
} from '../../types/team-optimizer';
import type { JointOptimizationProgress } from '../../engines/joint-artifact-optimizer';
import { CHARACTERS_CORE } from '../../data/characters-core';

const OBJECTIVE_OPTIONS: Array<{
  value: OptimizationObjective;
  label: string;
  description: string;
}> = [
  {
    value: 'balanced',
    label: 'Balanced (Recommended)',
    description: 'Balances practical DPS (55%), ER/comfort reliability (25%), build synergy (15%), and low disruption (5%).',
  },
  {
    value: 'max_damage',
    label: 'Max Theoretical DPS',
    description: 'Pushes peak rotation damage; ER shortfalls are surfaced as explicit warnings.',
  },
  {
    value: 'comfortable',
    label: 'Comfortable & ER Safe',
    description: 'Prioritizes smooth Bursts every rotation, comfort, and fewer artifact steals.',
  },
  {
    value: 'resin_efficiency',
    label: 'Resin Efficiency',
    description: 'Highlights minimal-disruption practical upgrades tailored to resin ROI.',
  },
];

const QUICK_TEAM_PRESETS: Array<{ name: string; ids: [string, string, string, string] }> = [
  { name: 'Raiden National', ids: ['RaidenShogun', 'Xiangling', 'Xingqiu', 'Bennett'] },
  { name: 'Kazuha National', ids: ['Xiangling', 'Xingqiu', 'Bennett', 'KaedeharaKazuha'] },
  { name: 'Hu Tao Double Hydro', ids: ['HuTao', 'Furina', 'Yelan', 'Zhongli'] },
  { name: 'Alhaitham Quickbloom', ids: ['Alhaitham', 'Nahida', 'Furina', 'KukiShinobu'] },
];

export interface TeamOptimizerSetupPanelProps {
  teamIds: [string, string, string, string];
  onChangeTeamIds: (next: [string, string, string, string]) => void;
  config: OptimizationConfig;
  onChangeConfig: (next: OptimizationConfig) => void;
  scenario: CombatScenarioConfig;
  onChangeScenario: (next: CombatScenarioConfig) => void;
  savedPresets: SavedTeamPreset[];
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onSelectPreset: (preset: SavedTeamPreset) => void;
  isRunning: boolean;
  progress: JointOptimizationProgress | null;
  onRunOptimize: () => void;
  onCancelOptimize: () => void;
  onResetAll: () => void;
}

export const TeamOptimizerSetupPanel: React.FC<TeamOptimizerSetupPanelProps> = ({
  teamIds,
  onChangeTeamIds,
  config,
  onChangeConfig,
  scenario,
  onChangeScenario,
  savedPresets,
  onSavePreset,
  onDeletePreset,
  onSelectPreset,
  isRunning,
  progress,
  onRunOptimize,
  onCancelOptimize,
  onResetAll,
}) => {
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [showScenarioAdvanced, setShowScenarioAdvanced] = useState(false);

  const sortedChars = useMemo(
    () => [...CHARACTERS_CORE].sort((a, b) => a.name.localeCompare(b.name)),
    [],
  );

  const hasDuplicates = new Set(teamIds).size < 4;

  const toggleLockedChar = (charId: string) => {
    const locked = new Set(config.lockEquippedCharacters);
    if (locked.has(charId)) {
      locked.delete(charId);
    } else {
      locked.add(charId);
    }
    onChangeConfig({ ...config, lockEquippedCharacters: Array.from(locked) });
  };

  const progressPct =
    progress && progress.estimatedTotal > 0
      ? Math.min(100, Math.round((progress.completedEvaluations / progress.estimatedTotal) * 100))
      : 10;

  return (
    <section
      aria-label="Team Optimizer Setup"
      className="bg-[#121420] border border-[#24293d] rounded-2xl p-4 sm:p-6 space-y-5 shadow-lg"
    >
      {/* Presets Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#24293d]/80 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#e2e8f0] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" aria-hidden="true" />
            4-Character Team Configuration
          </h2>
          <p className="text-xs text-[#94a3b8] mt-0.5">
            Evaluates buffs, energy particle flow, reactions, and artifact ownership jointly across all 4 slots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] uppercase tracking-wider text-[#94a3b8] font-semibold mr-1">
            Templates:
          </span>
          {QUICK_TEAM_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => onChangeTeamIds(preset.ids)}
              className="px-2.5 py-1 text-xs font-medium rounded-lg bg-[#1a1f32] hover:bg-[#232a42] text-[#e2e8f0] border border-[#2d354f] transition-colors cursor-pointer"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Character Slot Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {teamIds.map((charId, idx) => {
          const isLocked = config.lockEquippedCharacters.includes(charId);
          const charMeta = CHARACTERS_CORE.find((c) => c.id === charId);
          return (
            <div
              key={idx}
              className="bg-[#0d101b] border border-[#24293d] rounded-xl p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <label
                  htmlFor={`team-opt-slot-${idx}`}
                  className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]"
                >
                  Slot {idx + 1} {charMeta ? `· ${charMeta.element}` : ''}
                </label>
                <button
                  type="button"
                  onClick={() => toggleLockedChar(charId)}
                  aria-pressed={isLocked}
                  aria-label={
                    isLocked
                      ? `Locked: unlock equipped artifacts for slot ${idx + 1} (${charMeta?.name ?? charId})`
                      : `Lock Gear: lock equipped artifacts for slot ${idx + 1} (${charMeta?.name ?? charId})`
                  }
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                    isLocked
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                      : 'bg-[#1a1f32] text-[#94a3b8] border-[#2d354f] hover:text-[#e2e8f0]'
                  }`}
                >
                  {isLocked ? <Lock className="w-3 h-3" aria-hidden="true" /> : <Unlock className="w-3 h-3" aria-hidden="true" />}
                  {isLocked ? 'Locked' : 'Lock Gear'}
                </button>
              </div>
              <select
                id={`team-opt-slot-${idx}`}
                value={charId}
                onChange={(e) => {
                  const next = [...teamIds] as [string, string, string, string];
                  next[idx] = e.target.value;
                  onChangeTeamIds(next);
                }}
                className="w-full px-2.5 py-2 bg-[#161a2b] border border-[#2d354f] rounded-lg text-sm font-medium text-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-amber-400/60"
              >
                {sortedChars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.element} · {c.weapon})
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      {hasDuplicates && (
        <div
          role="alert"
          className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300 font-medium"
        >
          Each party slot must contain a distinct character before optimization can run.
        </div>
      )}

      {/* Save / Load Custom Team Presets */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0d101b] border border-[#24293d] rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#94a3b8]">Saved Presets:</span>
          {savedPresets.length === 0 ? (
            <span className="text-xs text-[#94a3b8]">None saved yet</span>
          ) : (
            savedPresets.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-1 bg-[#161a2b] border border-[#2d354f] rounded-lg px-2 py-1"
              >
                <button
                  type="button"
                  onClick={() => onSelectPreset(p)}
                  className="text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePreset(p.id)}
                  aria-label={`Delete preset ${p.name}`}
                  className="text-[#94a3b8] hover:text-rose-400 p-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={presetNameDraft}
            onChange={(e) => setPresetNameDraft(e.target.value)}
            placeholder="Preset name..."
            aria-label="New team preset name"
            maxLength={48}
            className="px-2.5 py-1.5 bg-[#161a2b] border border-[#2d354f] rounded-lg text-xs text-[#e2e8f0] w-36 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
          />
          <button
            type="button"
            disabled={!presetNameDraft.trim() || hasDuplicates}
            onClick={() => {
              if (!presetNameDraft.trim()) return;
              onSavePreset(presetNameDraft.trim());
              setPresetNameDraft('');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#1e2438] hover:bg-[#28304a] disabled:opacity-45 text-xs font-semibold text-[#e2e8f0] rounded-lg border border-[#323b59] transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            Save Team
          </button>
        </div>
      </div>

      {/* Objective Selector + Constraints */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="team-opt-objective" className="text-xs font-bold uppercase tracking-wider text-[#94a3b8] block">
            Optimization Objective
          </label>
          <select
            id="team-opt-objective"
            value={config.objective}
            onChange={(e) =>
              onChangeConfig({ ...config, objective: e.target.value as OptimizationObjective })
            }
            className="w-full px-3 py-2 bg-[#0d101b] border border-[#2d354f] rounded-xl text-sm font-medium text-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-amber-400/60"
          >
            {OBJECTIVE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-[#94a3b8]">
            {OBJECTIVE_OPTIONS.find((o) => o.value === config.objective)?.description}
          </p>
        </div>

        <div className="space-y-2.5 bg-[#0d101b] border border-[#24293d] rounded-xl p-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="team-opt-allow-steal" className="text-xs font-medium text-[#e2e8f0] flex items-center gap-2 cursor-pointer">
                <input
                  id="team-opt-allow-steal"
                  type="checkbox"
                  checked={config.allowStealingEquipped}
                  onChange={(e) =>
                    onChangeConfig({ ...config, allowStealingEquipped: e.target.checked })
                  }
                  className="h-6 w-6 shrink-0 rounded border-[#3d4766] text-amber-400 focus:ring-amber-400 cursor-pointer"
                />
              Allow borrowing equipped artifacts from unlocked characters
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#94a3b8]">
            <label htmlFor="team-opt-er-margin" className="flex items-center gap-2">
              ER Safety Margin (%):
              <input
                id="team-opt-er-margin"
                type="number"
                min={0}
                max={30}
                value={config.erSafetyMarginPct}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    erSafetyMarginPct: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                  })
                }
                className="w-16 px-2 py-1 bg-[#161a2b] border border-[#2d354f] rounded-lg text-[#e2e8f0] text-center"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowScenarioAdvanced((v) => !v)}
              aria-expanded={showScenarioAdvanced}
              aria-controls="team-opt-scenario-advanced"
              className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
            >
              {showScenarioAdvanced ? 'Hide Scenario Settings' : 'Enemy & Scenario Settings'}
            </button>
          </div>

          {showScenarioAdvanced && (
            <div id="team-opt-scenario-advanced" className="pt-2 border-t border-[#24293d] grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <label className="text-[#94a3b8] flex flex-col gap-1">
                Enemy Level
                <input
                  type="number"
                  min={1}
                  max={110}
                  value={scenario.enemyLevel}
                  onChange={(e) =>
                    onChangeScenario({
                      ...scenario,
                      enemyLevel: Math.max(1, Math.min(110, Number(e.target.value) || 100)),
                    })
                  }
                  className="px-2 py-1 bg-[#161a2b] border border-[#2d354f] rounded-lg text-[#e2e8f0]"
                />
              </label>
              <label className="text-[#94a3b8] flex flex-col gap-1">
                Enemy Count
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={scenario.enemyCount}
                  onChange={(e) =>
                    onChangeScenario({
                      ...scenario,
                      enemyCount: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                    })
                  }
                  className="px-2 py-1 bg-[#161a2b] border border-[#2d354f] rounded-lg text-[#e2e8f0]"
                />
              </label>
              <label className="text-[#94a3b8] flex flex-col gap-1">
                Hyperbloom Seeds/Rot
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={scenario.reactionAssumptions.hyperbloomSeedsPerRotation}
                  onChange={(e) =>
                    onChangeScenario({
                      ...scenario,
                      reactionAssumptions: {
                        ...scenario.reactionAssumptions,
                        hyperbloomSeedsPerRotation: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                      },
                    })
                  }
                  className="px-2 py-1 bg-[#161a2b] border border-[#2d354f] rounded-lg text-[#e2e8f0]"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Action Footer & Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2 text-xs text-[#94a3b8]">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Changes preview cleanly in a pre-apply diff with one-click rollback backup.</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#1a1f32] hover:bg-[#242b44] text-[#cbd5e1] border border-[#2d354f] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>

          {isRunning ? (
            <button
              type="button"
              onClick={onCancelOptimize}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 transition-colors cursor-pointer"
            >
              <XCircle className="w-4 h-4" aria-hidden="true" />
              Cancel Search
            </button>
          ) : (
            <button
              type="button"
              disabled={hasDuplicates}
              onClick={onRunOptimize}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#0a0c14] shadow-md transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              Optimize 4-Character Team
            </button>
          )}
        </div>
      </div>

      {isRunning && (
        <div className="space-y-1.5 pt-1" role="status" aria-live="polite">
          <div className="flex items-center justify-between text-xs text-amber-300 font-medium">
            <span>
              Evaluating joint builds ({progress?.completedEvaluations ?? 0} combinations checked)...
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="w-full h-2 bg-[#0d101b] rounded-full overflow-hidden border border-[#24293d]">
            <div
              className="h-full bg-amber-400 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
};
