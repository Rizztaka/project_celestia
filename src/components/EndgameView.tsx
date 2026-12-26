import React, { useState, useEffect, Suspense } from 'react';
import type { Character, OwnedCharacterProfile, OwnedWeapon } from '../types/genshin';
import { Swords, Crown } from 'lucide-react';
import { LazyCharacterDetailModal } from './LazyCharacterDetailModal';
import { FeatureErrorBoundary } from './FeatureErrorBoundary';
import { createRetryableLazy } from './createRetryableLazy';
import { ViewSkeleton } from './skeletons/ViewSkeleton';
import { ImaginariumTheaterView } from './ImaginariumTheaterView';

const preloadAbyssSubtabSection = () =>
  import('./AbyssSubtabSection').then((m) => ({ default: m.AbyssSubtabSection }));

const LazyAbyssSubtabSection = createRetryableLazy(
  preloadAbyssSubtabSection,
  2,
  'endgame-abyss-subtab',
);

interface EndgameViewProps {
  ownedIds: string[];
  profiles?: Record<string, OwnedCharacterProfile>;
  weapons?: OwnedWeapon[];
  evaluatedAt?: string;
  onOptimizeBothHalves?: (
    half1Ids: [string, string, string, string],
    half2Ids: [string, string, string, string],
  ) => void;
}

function getCurrentUtcDateString(): string {
  const now = new Date();
  if (Number.isNaN(now.getTime())) {
    return '';
  }
  const yyyy = String(now.getUTCFullYear()).padStart(4, '0');
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const EndgameView: React.FC<EndgameViewProps> = ({
  ownedIds,
  profiles,
  weapons,
  evaluatedAt,
  onOptimizeBothHalves,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'theater' | 'abyss'>('theater');
  const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(null);
  const [abyssRetrySeed, setAbyssRetrySeed] = useState<number>(0);
  const [defaultEvaluatedAt, setDefaultEvaluatedAt] = useState<string>(() => getCurrentUtcDateString());

  useEffect(() => {
    if (evaluatedAt === undefined && activeSubTab === 'abyss') {
      const next = getCurrentUtcDateString();
      setDefaultEvaluatedAt((prev) => (prev === next ? prev : next));
    }
  }, [evaluatedAt, activeSubTab]);

  const abyssEvaluatedAt = evaluatedAt !== undefined ? evaluatedAt : defaultEvaluatedAt;

  return (
    <div className="space-y-6">
      {/* Top Endgame Navigation Switcher */}
      <div
        role="tablist"
        aria-label="Endgame Modes"
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[#121420] p-1.5 rounded-2xl border border-[#24293d] shadow-md"
      >
        <button
          id="endgame-tab-theater"
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'theater'}
          aria-controls="endgame-panel-theater"
          onClick={() => setActiveSubTab('theater')}
          className={`min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            activeSubTab === 'theater'
              ? 'bg-[#d4af37] text-[#0a0b0e] shadow-md'
              : 'text-zinc-300 hover:text-white hover:bg-[#1a1e2e]'
          }`}
        >
          <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Imaginarium Theater (Visionary)</span>
        </button>

        <button
          id="endgame-tab-abyss"
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'abyss'}
          aria-controls="endgame-panel-abyss"
          onMouseEnter={() => {
            void preloadAbyssSubtabSection().catch(() => {});
          }}
          onFocus={() => {
            void preloadAbyssSubtabSection().catch(() => {});
          }}
          onClick={() => setActiveSubTab('abyss')}
          className={`min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            activeSubTab === 'abyss'
              ? 'bg-[#d4af37] text-[#0a0b0e] shadow-md'
              : 'text-zinc-300 hover:text-white hover:bg-[#1a1e2e]'
          }`}
        >
          <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Spiral Abyss Floor 12 (Dual Half)</span>
        </button>
      </div>

      {/* Sub-tab 1: Imaginarium Theater */}
      {activeSubTab === 'theater' && (
        <div
          id="endgame-panel-theater"
          role="tabpanel"
          aria-labelledby="endgame-tab-theater"
        >
          <ImaginariumTheaterView
            ownedIds={ownedIds}
            profiles={profiles}
            evaluatedAt={evaluatedAt}
          />
        </div>
      )}

      {/* Sub-tab 2: Spiral Abyss Floor 12 (Lazy-loaded on demand) */}
      {activeSubTab === 'abyss' && (
        <div
          id="endgame-panel-abyss"
          role="tabpanel"
          aria-labelledby="endgame-tab-abyss"
          className="space-y-6"
        >
          <FeatureErrorBoundary
            key={`abyss-subtab-${abyssRetrySeed}`}
            feature="endgame-abyss-subtab"
            fallbackTitle="Unable to Load Spiral Abyss Floor 12"
            onRetry={() => {
              LazyAbyssSubtabSection.reset();
              setAbyssRetrySeed((s) => s + 1);
            }}
          >
            <Suspense fallback={<ViewSkeleton type="endgame" />}>
              <LazyAbyssSubtabSection
                ownedIds={ownedIds}
                profiles={profiles}
                weapons={weapons}
                abyssEvaluatedAt={abyssEvaluatedAt}
                onSelectCharacter={setSelectedCharacter}
                onOptimizeBothHalves={onOptimizeBothHalves}
              />
            </Suspense>
          </FeatureErrorBoundary>
        </div>
      )}

      {/* Character Details Modal */}
      {selectedCharacter && (
        <LazyCharacterDetailModal
          character={selectedCharacter}
          onClose={() => setSelectedCharacter(null)}
          isOwned={ownedIds.includes(selectedCharacter.id)}
          profile={profiles ? profiles[selectedCharacter.id] : undefined}
        />
      )}
    </div>
  );
};
