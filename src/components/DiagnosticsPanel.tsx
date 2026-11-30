import React, { useState } from 'react';
import { Check, Copy, Download, ShieldCheck, Activity } from 'lucide-react';
import {
  buildSanitizedDiagnosticReport,
  getDiagnosticRecords,
} from '../services/diagnostics';
import { getSolverWorkerHealth } from '../services/solver-dispatcher';

/**
 * Self-contained sanitized diagnostics summary panel with Copy and Download actions.
 * Strictly excludes credentials, raw imported datasets, tokens, and unredacted UIDs.
 */
export const DiagnosticsPanel: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const report = buildSanitizedDiagnosticReport();
  const records = getDiagnosticRecords();
  const workerHealth = getSolverWorkerHealth();

  const handleCopy = async () => {
    const json = JSON.stringify(buildSanitizedDiagnosticReport(), null, 2);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(json);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
      setDownloadStatus('Clipboard access unavailable in this browser; use Download Report instead.');
    } catch {
      setDownloadStatus('Clipboard write failed; use Download Report instead.');
    }
  };

  const handleDownload = () => {
    try {
      const json = JSON.stringify(buildSanitizedDiagnosticReport(), null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `celestia-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloadStatus('Sanitized diagnostic JSON report downloaded.');
    } catch {
      setDownloadStatus('Unable to generate downloadable diagnostic report.');
    }
  };

  return (
    <div className="p-4 rounded-xl bg-[#141624] border border-[#23283e] space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-zinc-100">
          <Activity className="w-4 h-4 text-sky-300" aria-hidden="true" />
          <span>Sanitized Diagnostics &amp; Recovery Health</span>
        </div>
        <span className="font-mono text-[11px] text-zinc-300">
          Schema v{report.schemaVersion} · {report.activeMode === 'demo' ? 'Demo' : 'Authentic'} · Worker: {workerHealth.mode}
        </span>
      </div>

      <p className="text-[11px] text-zinc-300 leading-relaxed">
        Recorded issues this session: <strong className="text-zinc-100">{records.length}</strong>. Exported diagnostics include error codes, operation IDs, feature tags, and item counts only — never full payloads, credentials, or unredacted UIDs.
      </p>

      {records.length > 0 && (
        <ul className="max-h-28 overflow-y-auto space-y-1 bg-[#0c0e17] border border-[#24293d] rounded-lg p-2.5 font-mono text-[11px] text-zinc-300">
          {records.slice(-5).map((rec) => (
            <li key={rec.id} className="truncate">
              [{rec.errorCode}] {rec.feature}: {rec.message}
            </li>
          ))}
        </ul>
      )}

      {downloadStatus && (
        <div role="status" className="text-[11px] text-emerald-200 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>{downloadStatus}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1a1e2e] hover:bg-[#252b42] border border-[#323954] text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{copied ? 'Copied Diagnostics' : 'Copy Safe Diagnostics'}</span>
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1a1e2e] hover:bg-[#252b42] border border-[#323954] text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Download Diagnostics (.json)</span>
        </button>
      </div>
    </div>
  );
};
