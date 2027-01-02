import React, { Suspense, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  ArtifactSlot,
  Character,
  OwnedCharacterProfile,
  OwnedWeapon,
} from '../types/genshin';
import type { IndexedArtifactPiece } from '../types/team-optimizer';
import { FeatureErrorBoundary } from './FeatureErrorBoundary';
import { createRetryableLazy } from './createRetryableLazy';

export type CharacterDetailTab = 'equipped' | 'build' | 'talents' | 'constellations';

export interface CharacterDetailModalProps {
  character: Character | null;
  onClose: () => void;
  isOwned: boolean;
  onToggleOwned?: (id: string) => void;
  profile?: OwnedCharacterProfile;
  onUpdateProfile?: (profile: OwnedCharacterProfile) => void;
  profiles?: Record<string, OwnedCharacterProfile>;
  onUpdateProfiles?: (profiles: Record<string, OwnedCharacterProfile>) => void;
  weapons?: OwnedWeapon[];
  onUpdateWeapons?: (weapons: OwnedWeapon[]) => void;
  onSelectCharacter?: (char: Character) => void;
  evaluatedAt?: string;
  defaultTab?: CharacterDetailTab;
  equippedArtifacts?: Partial<Record<ArtifactSlot, IndexedArtifactPiece>>;
  artifactsLoaded?: boolean;
}

let modalLoaderPromise: Promise<{ default: React.ComponentType<CharacterDetailModalProps> }> | null = null;

export function preloadCharacterDetailModal() {
  if (!modalLoaderPromise) {
    modalLoaderPromise = import('./CharacterDetailModal')
      .then((m) => ({
        default: m.CharacterDetailModal,
      }))
      .catch((err) => {
        modalLoaderPromise = null;
        throw err;
      });
  }
  return modalLoaderPromise;
}

const LazyModal = createRetryableLazy(preloadCharacterDetailModal, 2, 'character-detail-modal');

const ModalLoadingFallback: React.FC<{ onClose: () => void; characterName: string }> = ({
  onClose,
  characterName,
}) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-label={`Loading ${characterName} details`}
    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
    onClick={onClose}
  >
    <div
      role="status"
      className="bg-[#121420] border border-[#2c334d] rounded-2xl px-6 py-5 shadow-2xl flex items-center gap-3 text-xs text-zinc-200"
      onClick={(e) => e.stopPropagation()}
    >
      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none text-[#d4af37]" aria-hidden="true" />
      <span>Loading {characterName} kit &amp; build details…</span>
    </div>
  </div>
);

export const LazyCharacterDetailModal: React.FC<CharacterDetailModalProps> = (props) => {
  const [retrySeed, setRetrySeed] = useState(0);

  if (!props.character) return null;

  const handleRetry = () => {
    modalLoaderPromise = null;
    LazyModal.reset();
    setRetrySeed((s) => s + 1);
  };

  return (
    <FeatureErrorBoundary
      key={retrySeed}
      feature="character-detail-modal"
      variant="modal"
      fallbackTitle="Unable to Open Character Details"
      onRetry={handleRetry}
      onClose={props.onClose}
    >
      <Suspense
        fallback={<ModalLoadingFallback onClose={props.onClose} characterName={props.character.name} />}
      >
        <LazyModal {...props} />
      </Suspense>
    </FeatureErrorBoundary>
  );
};
