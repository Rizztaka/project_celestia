import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
  X,
  Layers,
} from 'lucide-react';
import type { ArtifactPiece, OwnedCharacterProfile, OwnedWeapon } from '../types/genshin';
import type {
  EnkaEnrichmentOptions,
  EnkaShowcaseParseResult,
} from '../services/enka-showcase-parser';
import { getSavedArtifacts, getSavedProfiles, getSavedWeapons } from '../services/storage';
import { useModalAccessibility } from '../hooks/useModalAccessibility';

type EnkaParserModule = typeof import('../services/enka-showcase-parser');

interface EnkaEnrichModalProps {
  isOpen: boolean;
  nickname?: string;
  rawAvatarInfoList: unknown[];
  onClose: () => void;
  onApplied: (message: string) => void;
}

export const EnkaEnrichModal: React.FC<EnkaEnrichModalProps> = ({
  isOpen,
  nickname,
  rawAvatarInfoList,
  onClose,
  onApplied,
}) => {
  const [parserMod, setParserMod] = useState<EnkaParserModule | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [options, setOptions] = useState<EnkaEnrichmentOptions>({
    overwriteProfiles: false,
    overwriteWeapons: false,
    overwriteArtifacts: false,
  });

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useModalAccessibility({
    isOpen,
    onClose,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
  });

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadError(null);
    setApplyError(null);
    setOptions({
      overwriteProfiles: false,
      overwriteWeapons: false,
      overwriteArtifacts: false,
    });
    import('../services/enka-showcase-parser')
      .then((mod) => {
        if (active) setParserMod(mod);
      })
      .catch(() => {
        if (active) setLoadError('Unable to load Enka showcase gear parser module.');
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const parsed: EnkaShowcaseParseResult | null = useMemo(() => {
    if (!parserMod || !isOpen) return null;
    return parserMod.parseEnkaShowcaseGear(rawAvatarInfoList);
  }, [parserMod, isOpen, rawAvatarInfoList]);

  const existingState = useMemo(() => {
    if (!isOpen) {
      return {
        profiles: {} as Record<string, OwnedCharacterProfile>,
        weapons: [] as OwnedWeapon[],
        artifacts: [] as ArtifactPiece[],
      };
    }
    return {
      profiles: getSavedProfiles(),
      weapons: getSavedWeapons(),
      artifacts: getSavedArtifacts() as ArtifactPiece[],
    };
  }, [isOpen]);

  const payload = useMemo(() => {
    if (!parserMod || !parsed) return null;
    return parserMod.buildEnkaEnrichmentPayload(existingState, parsed, options);
  }, [parserMod, parsed, existingState, options]);

  if (!isOpen) return null;

  const preview = payload?.preview;
  const totalChanges = preview
    ? preview.addedCharacters +
      preview.updatedCharacters +
      preview.addedWeapons +
      preview.updatedWeapons +
      preview.addedArtifacts +
      preview.updatedArtifacts
    : 0;

  const warningCount = parsed
    ? parsed.unmappedWeapons.length +
      parsed.unmappedArtifacts.length +
      parsed.unmappedProps.length +
      parsed.rejectedArtifacts.length +
      parsed.warnings.length
    : 0;

  const handleApply = () => {
    if (!parserMod || !parsed) return;
    setApplyError(null);

    const tx = parserMod.applyEnkaEnrichmentTransaction({
      existingProfiles: getSavedProfiles(),
      existingWeapons: getSavedWeapons(),
      existingArtifacts: getSavedArtifacts() as ArtifactPiece[],
      parsed,
      options,
      nickname,
    });

    if (!tx.success) {
      setApplyError(tx.error.userMessage);
      return;
    }

    onApplied(tx.message);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-[#121420] border border-[#2c334d] w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-100 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#24293d] flex items-start justify-between gap-3 bg-gradient-to-r from-[#141624] via-[#1a1e32] to-[#141624] shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center text-[#f3cf58] shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id={titleId} className="text-base sm:text-lg font-bold font-serif text-zinc-100">
                Enka Showcase Gear Enrichment
              </h2>
              <p id={descId} className="text-xs text-zinc-300 mt-0.5 leading-relaxed">
                Opt-in preview from <strong className="text-white">{nickname || 'Traveler'}</strong>&apos;s public showcase. Existing GOOD-imported builds and gear are protected by default.
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close Enka enrichment preview"
            className="shrink-0 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-zinc-300 hover:text-white hover:bg-[#22283d] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-0 space-y-4">
          {/* Showcase Limitation Notice */}
          <div className="p-3 rounded-xl bg-sky-950/50 border border-sky-400/35 text-xs text-sky-100 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong className="font-semibold text-sky-200">Showcase Limitation:</strong> Enka only exposes the up to 8–12 characters currently placed on your in-game Character Showcase (not your full inventory bag). For complete bag optimization, continue using GOOD JSON import.
            </p>
          </div>

          {loadError ? (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-400/50 text-xs text-rose-100 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          ) : !parsed || !preview ? (
            <div
              role="status"
              className="p-6 rounded-xl bg-[#161a29] border border-[#282f48] text-xs text-zinc-200 flex items-center justify-center gap-2.5"
            >
              <Loader2 className="w-4 h-4 text-[#d4af37] animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>Parsing showcase weapons &amp; artifacts…</span>
            </div>
          ) : (
            <>
              {applyError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-950/65 border border-rose-400/55 text-xs text-rose-100 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{applyError}</span>
                </div>
              )}

              {/* Detected Showcase Counts */}
              <div className="p-3 rounded-xl bg-[#151929] border border-[#282f48] flex items-start gap-2.5 text-xs text-zinc-200">
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">
                  Found <strong className="text-white">{parsed.goodResult.summary.importedCharacters}</strong> showcase character(s),{' '}
                  <strong className="text-white">{parsed.goodResult.summary.importedWeapons}</strong> weapon(s), and{' '}
                  <strong className="text-white">{parsed.goodResult.summary.importedArtifacts}</strong> validated artifact(s).{' '}
                  A pre-apply rollback snapshot is saved automatically before modifying local storage.
                </p>
              </div>

              {/* Diff Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#161a29] border border-[#282f48] space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
                    <Users className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                    <span>Characters</span>
                  </div>
                  <dl className="text-xs space-y-0.5 text-zinc-300">
                    <div className="flex justify-between">
                      <dt>New</dt>
                      <dd className="font-mono font-bold text-emerald-300">+{preview.addedCharacters}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Updated / Filled</dt>
                      <dd className="font-mono font-bold text-sky-300">{preview.updatedCharacters}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Protected / Same</dt>
                      <dd className="font-mono font-semibold text-zinc-200">{preview.skippedCharacters}</dd>
                    </div>
                  </dl>
                </div>

                <div className="p-3.5 rounded-xl bg-[#161a29] border border-[#282f48] space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
                    <Swords className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                    <span>Weapons</span>
                  </div>
                  <dl className="text-xs space-y-0.5 text-zinc-300">
                    <div className="flex justify-between">
                      <dt>Added</dt>
                      <dd className="font-mono font-bold text-emerald-300">+{preview.addedWeapons}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Updated</dt>
                      <dd className="font-mono font-bold text-sky-300">{preview.updatedWeapons}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Protected / Same</dt>
                      <dd className="font-mono font-semibold text-zinc-200">{preview.skippedWeapons}</dd>
                    </div>
                  </dl>
                </div>

                <div className="p-3.5 rounded-xl bg-[#161a29] border border-[#282f48] space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
                    <Layers className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                    <span>Artifacts</span>
                  </div>
                  <dl className="text-xs space-y-0.5 text-zinc-300">
                    <div className="flex justify-between">
                      <dt>Added</dt>
                      <dd className="font-mono font-bold text-emerald-300">+{preview.addedArtifacts}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Updated</dt>
                      <dd className="font-mono font-bold text-sky-300">{preview.updatedArtifacts}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Protected / Same</dt>
                      <dd className="font-mono font-semibold text-zinc-200">{preview.skippedArtifacts}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Explicit Per-Section Opt-In Overwrite Controls */}
              <fieldset className="p-3.5 rounded-xl bg-[#141726] border border-[#282f48] space-y-2.5">
                <legend className="text-xs font-bold text-zinc-100 px-1">
                  Conflict Policy (Non-Destructive by Default)
                </legend>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  By default, existing levels, talents, equipped weapons, and artifacts stay untouched — only missing data is filled. Replaced items move to your bag (never deleted).
                </p>

                <label className="flex items-start gap-2.5 min-h-[40px] py-1 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Replace existing character levels, constellations, and talents"
                    checked={options.overwriteProfiles}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, overwriteProfiles: e.target.checked }))
                    }
                    className="mt-0.5 accent-[#d4af37] w-4 h-4 shrink-0"
                  />
                  <span>Replace existing character levels, constellations &amp; base talents</span>
                </label>

                <label className="flex items-start gap-2.5 min-h-[40px] py-1 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Replace already-equipped character weapons"
                    checked={options.overwriteWeapons}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, overwriteWeapons: e.target.checked }))
                    }
                    className="mt-0.5 accent-[#d4af37] w-4 h-4 shrink-0"
                  />
                  <span>Replace already-equipped character weapons (previous weapon returns to bag)</span>
                </label>

                <label className="flex items-start gap-2.5 min-h-[40px] py-1 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Replace already-equipped character artifacts"
                    checked={options.overwriteArtifacts}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, overwriteArtifacts: e.target.checked }))
                    }
                    className="mt-0.5 accent-[#d4af37] w-4 h-4 shrink-0"
                  />
                  <span>Replace already-equipped character artifacts (previous pieces return to bag)</span>
                </label>
              </fieldset>

              {/* Honest Unmapped / Validation Warnings */}
              {warningCount > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-950/45 border border-amber-400/45 space-y-1.5 text-xs text-amber-100">
                  <div className="flex items-center gap-1.5 font-bold text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>Parsing Notes ({warningCount})</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-[11px] text-amber-100 break-words">
                    {parsed.unmappedWeapons.slice(0, 5).map((item, i) => (
                      <li key={`mw-${i}`}>Unmapped weapon: {item}</li>
                    ))}
                    {parsed.unmappedArtifacts.slice(0, 5).map((item, i) => (
                      <li key={`ma-${i}`}>Unmapped artifact: {item}</li>
                    ))}
                    {parsed.unmappedProps.slice(0, 5).map((item, i) => (
                      <li key={`mp-${i}`}>Unmapped stat property: {item}</li>
                    ))}
                    {parsed.rejectedArtifacts.slice(0, 5).map((item, i) => (
                      <li key={`ra-${i}`}>
                        Skipped {item.charId} {item.slotKey}: {item.reasons.join('; ')}
                      </li>
                    ))}
                    {parsed.warnings.slice(0, 5).map((item, i) => (
                      <li key={`w-${i}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-[#24293d] bg-[#0e1019] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold text-zinc-200 hover:text-white hover:bg-[#1e2336] cursor-pointer"
          >
            Skip / Keep Roster Only
          </button>
          <button
            type="button"
            disabled={!parsed || parsed.goodResult.summary.importedCharacters === 0 || totalChanges === 0}
            onClick={handleApply}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold bg-[#d4af37] text-[#0a0b0e] hover:bg-[#e5c14d] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>{totalChanges > 0 ? `Apply Showcase Gear (${totalChanges})` : 'Already Up to Date'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
