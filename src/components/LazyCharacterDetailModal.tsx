import React, { Suspense, useState } from 'react';
import type { Character, OwnedCharacterProfile, OwnedWeapon } from '../types/genshin';
import { FeatureErrorBoundary } from './FeatureErrorBoundary';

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

let LazyModal = React.lazy(preloadCharacterDetailModal);

export const LazyCharacterDetailModal: React.FC<CharacterDetailModalProps> = (props) => {
  const [retrySeed, setRetrySeed] = useState(0);

  if (!props.character) return null;

  const handleRetry = () => {
    modalLoaderPromise = null;
    LazyModal = React.lazy(preloadCharacterDetailModal);
    setRetrySeed((s) => s + 1);
  };

  return (
    <FeatureErrorBoundary
      key={`${props.character.id}-${retrySeed}`}
      feature="character-detail-modal"
      variant="modal"
      fallbackTitle="Unable to Open Character Details"
      onRetry={handleRetry}
      onClose={props.onClose}
    >
      <Suspense fallback={null}>
        <LazyModal {...props} />
      </Suspense>
    </FeatureErrorBoundary>
  );
};
