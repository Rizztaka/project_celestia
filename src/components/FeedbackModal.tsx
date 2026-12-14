import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, MessageSquarePlus, ShieldCheck, X } from 'lucide-react';
import {
  buildSafeFeedbackReport,
  type FeedbackCategory,
} from '../services/diagnostics';
import { useModalAccessibility } from '../hooks/useModalAccessibility';

export interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES: ReadonlyArray<{ id: FeedbackCategory; label: string }> = [
  { id: 'bug', label: 'Bug / Error' },
  { id: 'calculation', label: 'Calculation Issue' },
  { id: 'confusing_recommendation', label: 'Confusing Recommendation' },
  { id: 'ui', label: 'UI / Layout Problem' },
  { id: 'performance', label: 'Performance Issue' },
  { id: 'feature_request', label: 'Feature Request / Missing Info' },
];

const FEATURE_AREAS = [
  'Team-Aware Artifact Optimizer',
  'Best Teams',
  'Artifact Stop (Single-Char)',
  'Pull Advisor',
  'Endgame Helper (Abyss / Theater)',
  'Roster & GOOD / UID Import',
  'Backup, Privacy & Onboarding',
];

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [featureArea, setFeatureArea] = useState<string>(FEATURE_AREAS[0]);
  const [summary, setSummary] = useState<string>('');
  const [stepsToReproduce, setStepsToReproduce] = useState<string>('');
  const [expectedBehavior, setExpectedBehavior] = useState<string>('');
  const [actualBehavior, setActualBehavior] = useState<string>('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useModalAccessibility({
    isOpen,
    onClose,
    containerRef,
    initialFocusRef: closeRef,
  });

  const report = useMemo(
    () =>
      buildSafeFeedbackReport({
        category,
        featureArea,
        summary,
        stepsToReproduce,
        expectedBehavior,
        actualBehavior,
        includeDiagnostics,
      }),
    [
      category,
      featureArea,
      summary,
      stepsToReproduce,
      expectedBehavior,
      actualBehavior,
      includeDiagnostics,
    ],
  );

  if (!isOpen) return null;

  const safeSummaryTitle = report.sanitizedSummary.trim().slice(0, 80) || featureArea;
  const baseIssueUrl = `https://github.com/Rizztaka/project_celestia/issues/new?title=${encodeURIComponent(
    `[Beta][${category}] ${safeSummaryTitle}`,
  )}`;
  let safeBody = report.issueUrlBody;
  while (safeBody.length > 200 && `${baseIssueUrl}&body=${encodeURIComponent(safeBody)}`.length > 5800) {
    safeBody = `${safeBody.slice(0, Math.floor(safeBody.length * 0.75))}\n...(trimmed)`;
  }
  const issueHref = `${baseIssueUrl}&body=${encodeURIComponent(safeBody)}`;
  const hasSummary = Boolean(summary.trim());

  const handleCopyMarkdown = async () => {
    if (!hasSummary) {
      setStatusNotice('Please add a brief summary before copying your report.');
      return;
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(report.markdown);
        setCopied(true);
        setStatusNotice('Sanitized Markdown report copied to clipboard.');
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
        return;
      }
      setStatusNotice('Clipboard access unavailable; use Download (.json) instead.');
    } catch {
      setStatusNotice('Clipboard copy failed; use Download (.json) instead.');
    }
  };

  const handleDownloadJson = () => {
    if (!summary.trim()) {
      setStatusNotice('Please add a brief summary before downloading your report.');
      return;
    }
    try {
      const json = JSON.stringify(report.jsonPayload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `celestia-beta-feedback-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusNotice('Sanitized feedback JSON downloaded.');
    } catch {
      setStatusNotice('Unable to download feedback JSON.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className="w-full max-w-2xl max-h-[90vh] bg-[#121420] border border-[#2c334d] rounded-2xl shadow-2xl flex flex-col overflow-hidden focus:outline-none"
      >
        <div className="px-5 py-4 border-b border-[#24293d] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
              <MessageSquarePlus className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="text-base sm:text-lg font-bold text-[#f0ede6] font-serif"
              >
                Report Issue &amp; Beta Feedback
              </h2>
              <p className="text-xs text-zinc-300">
                UIDs and tokens are automatically redacted; raw rosters and inventories are never attached.
              </p>
            </div>
          </div>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-300 hover:text-white hover:bg-[#1e2336] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Feedback form and sanitized preview"
          className="p-5 overflow-y-auto space-y-4 text-xs focus:outline-none focus:ring-2 focus:ring-[#f3cf58]/50"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-zinc-200 font-semibold">
              <span>Issue Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0e1019] border border-[#2c334d] text-zinc-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-zinc-200 font-semibold">
              <span>Feature Area</span>
              <select
                value={featureArea}
                onChange={(e) => setFeatureArea(e.target.value)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0e1019] border border-[#2c334d] text-zinc-100"
              >
                {FEATURE_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-zinc-200 font-semibold">
            <span>Summary (required)</span>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Brief one-line description..."
              maxLength={200}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0e1019] border border-[#2c334d] text-zinc-100 placeholder:text-zinc-400"
            />
          </label>

          <label className="flex flex-col gap-1 text-zinc-200 font-semibold">
            <span>Steps to Reproduce</span>
            <textarea
              rows={3}
              value={stepsToReproduce}
              onChange={(e) => setStepsToReproduce(e.target.value)}
              placeholder="1. Selected team... 2. Clicked Optimize..."
              className="px-3 py-2 rounded-xl bg-[#0e1019] border border-[#2c334d] text-zinc-100 placeholder:text-zinc-400"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-zinc-200 font-semibold">
              <span>Expected Behavior</span>
              <textarea
                rows={2}
                value={expectedBehavior}
                onChange={(e) => setExpectedBehavior(e.target.value)}
                placeholder="What should happen?"
                className="px-3 py-2 rounded-xl bg-[#0e1019] border border-[#2c334d] text-zinc-100 placeholder:text-zinc-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-zinc-200 font-semibold">
              <span>Actual Behavior</span>
              <textarea
                rows={2}
                value={actualBehavior}
                onChange={(e) => setActualBehavior(e.target.value)}
                placeholder="What happened instead?"
                className="px-3 py-2 rounded-xl bg-[#0e1019] border border-[#2c334d] text-zinc-100 placeholder:text-zinc-400"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDiagnostics}
              onChange={(e) => setIncludeDiagnostics(e.target.checked)}
              className="w-4 h-4 rounded border-[#323954]"
            />
            <span>
              Include safe session diagnostics (app version, counts only, redacted error codes)
            </span>
          </label>

          <div className="bg-[#0b0d15] border border-[#24293d] rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sanitized Preview</span>
              </span>
              {report.redactedFieldsCount > 0 && (
                <span>{report.redactedFieldsCount} sensitive value(s) scrubbed</span>
              )}
            </div>
            <pre
              tabIndex={0}
              role="region"
              aria-label="Sanitized feedback preview"
              className="text-[11px] font-mono text-zinc-300 whitespace-pre-wrap break-words max-h-36 overflow-y-auto focus:outline-none focus:ring-2 focus:ring-[#f3cf58]/50 rounded"
            >
              {report.markdown}
            </pre>
          </div>

          <div role="status" aria-live="polite" className="min-h-[1rem] text-xs text-sky-200 font-medium">
            {statusNotice ?? ''}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#24293d] bg-[#0e101a] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1a1e2e] hover:bg-[#252b42] border border-[#323954] text-zinc-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{copied ? 'Copied Markdown' : 'Copy Markdown'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1a1e2e] hover:bg-[#252b42] border border-[#323954] text-zinc-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download (.json)</span>
            </button>
          </div>

          {hasSummary ? (
            <a
              href={issueHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f3cf58] text-[#0a0b0e] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Open Issue Draft</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setStatusNotice('Please add a brief summary before opening a GitHub issue draft.')}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-[#2a2515] border border-[#d4af37]/30 text-amber-200/80 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Open Issue Draft</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
