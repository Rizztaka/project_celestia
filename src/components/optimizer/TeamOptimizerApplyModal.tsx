import React, { useRef } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Layers, X } from 'lucide-react';
import type { CandidateSolutionSummary } from '../../types/team-optimizer';
import type { OptimizerApplyDiffItem } from '../../services/team-optimizer-client';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

export interface TeamOptimizerApplyModalProps {
  isOpen: boolean;
  solution: CandidateSolutionSummary | null;
  diffs: OptimizerApplyDiffItem[];
  titleOverride?: string;
  subtitleOverride?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const TeamOptimizerApplyModal: React.FC<TeamOptimizerApplyModalProps> = ({
  isOpen,
  solution,
  diffs,
  titleOverride,
  subtitleOverride,
  onConfirm,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useModalAccessibility({
    isOpen,
    onClose,
    containerRef,
    initialFocusRef: confirmRef,
  });

  if (!isOpen || (!solution && !titleOverride)) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-apply-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className="w-full max-w-2xl bg-[#121420] border border-[#2d354f] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] focus:outline-none"
      >
        <div className="px-5 py-4 border-b border-[#24293d] flex items-center justify-between">
          <div>
            <h2 id="team-apply-modal-title" className="text-base font-bold text-[#e2e8f0] flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{titleOverride ?? `Confirm Artifact Reassignment (${solution?.label ?? ''})`}</span>
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              {subtitleOverride ??
                'A safety backup snapshot is saved before updating your account inventory.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#e2e8f0] hover:bg-[#1e2336] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Planned artifact reassignments"
          className="p-5 overflow-y-auto space-y-3 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
        >
          {diffs.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#0d101b] border border-[#24293d] text-sm text-[#cbd5e1] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              Your characters already wear these exact artifacts. No inventory changes needed.
            </div>
          ) : (
            <>
              <div className="text-xs text-amber-300 flex items-center gap-1.5 font-medium bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                {diffs.length} artifact location(s) will be updated cleanly.
              </div>
              <div className="divide-y divide-[#24293d] bg-[#0d101b] border border-[#24293d] rounded-xl">
                {diffs.map((d) => (
                  <div key={d.instanceId} className="px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#e2e8f0]">
                        {d.setKey} · <span className="uppercase">{d.slotKey}</span> ({d.mainStatKey})
                      </div>
                      <div className="text-[11px] text-[#94a3b8]">ID: {d.instanceId}</div>
                    </div>
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span className="text-[#94a3b8]">{d.previousLocation || 'Inventory'}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                      <span className="text-emerald-300">{d.newLocation || 'Unequipped'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#24293d] bg-[#0e101a] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#1a1f32] hover:bg-[#242b44] text-[#cbd5e1] border border-[#2d354f] cursor-pointer"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-[#051b11] cursor-pointer"
          >
            {diffs.length === 0 ? 'Done' : 'Confirm & Apply Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};
