import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { CharacterCard } from './CharacterCard';
import type { Character, OwnedCharacterProfile } from '../types/genshin';

const MOCK_CHAR: Character = {
  id: 'Furina',
  name: 'Furina',
  element: 'Hydro',
  weapon: 'Sword',
  rarity: 5,
  roles: ['Buffer/Shred', 'Off-Field DPS'],
  tags: ['Hydro', 'Sword'],
  icon: 'https://enka.network/ui/UI_AvatarIcon_Furina.png',
};

const MOCK_TRAVELER: Character = {
  id: 'TravelerHydro',
  name: 'Traveler (Hydro)',
  element: 'Hydro',
  weapon: 'Sword',
  rarity: 5,
  roles: ['Off-Field DPS'],
  tags: ['Hydro', 'Sword'],
  icon: 'https://enka.network/ui/UI_AvatarIcon_PlayerBoy.png',
};

const MOCK_TRAVELER_CRYO: Character = {
  id: 'TravelerCryo',
  name: 'Traveler (Cryo)',
  element: 'Cryo',
  weapon: 'Sword',
  rarity: 5,
  roles: ['Off-Field DPS'],
  tags: ['Cryo', 'Sword'],
  icon: 'https://enka.network/ui/UI_AvatarIcon_PlayerBoy.png',
};

describe('CharacterCard Component', () => {
  const defaultProps = {
    char: MOCK_CHAR,
    isOwned: false,
    constellation: 0,
    onToggleOwned: vi.fn(),
    onStepConstellation: vi.fn(),
    onSelectCharacter: vi.fn(),
    onPrefetch: vi.fn(),
  };

  it('renders unowned character card with name, element, and weapon type without loadout strip', () => {
    const html = renderToString(<CharacterCard {...defaultProps} />);
    expect(html).toContain('Furina');
    expect(html).toContain('Hydro');
    expect(html).toContain('Sword');
    expect(html).toContain('Buffer/Shred');
    expect(html).toContain('Loadout');
    expect(html).not.toContain('C0');
    expect(html).not.toContain('data-testid="character-card-summary-Furina"');
  });

  it('renders owned character card with constellation stepper, level badge, honest unset talents, and 0/5 artifacts', () => {
    const html = renderToString(
      <CharacterCard {...defaultProps} isOwned={true} constellation={2} />,
    );
    expect(html).toContain('Furina');
    expect(html).toContain('C<!-- -->2');
    expect(html).toContain('Decrease constellation');
    expect(html).toContain('Increase constellation');
    expect(html).toContain('Lv. <!-- -->90');
    expect(html).toContain('T —');
    expect(html).toContain('0/5');
  });

  it('renders saved talents, weapon R/Lv, and artifact set badge on owned card', () => {
    const profile: OwnedCharacterProfile = {
      id: 'Furina',
      level: 80,
      constellation: 2,
      talents: { auto: 6, skill: 10, burst: 9 },
      weapon: {
        key: 'SplendorOfTranquilWaters',
        name: 'Splendor of Tranquil Waters',
        level: 90,
        refinement: 1,
        rarity: 5,
      },
    };

    const html = renderToString(
      <CharacterCard
        {...defaultProps}
        isOwned={true}
        constellation={2}
        profile={profile}
        artifactCount={5}
        artifactSetBadge="4pc"
      />,
    );
    expect(html).toContain('Splendor of Tranquil Waters');
    expect(html).toContain('R<!-- -->1<!-- --> Lv.<!-- -->90');
    expect(html).toContain('Lv. <!-- -->80');
    expect(html).toContain('T 6/10/9');
    expect(html).toContain('5/5 · 4pc');
  });

  it('renders all 7 Traveler quick-switch tags including Cryo', () => {
    const html = renderToString(
      <CharacterCard
        {...defaultProps}
        char={MOCK_TRAVELER}
        allCharacters={[MOCK_TRAVELER, MOCK_TRAVELER_CRYO, MOCK_CHAR]}
      />,
    );
    expect(html).toContain('Traveler (Hydro)');
    for (const elem of ['Anemo', 'Geo', 'Electro', 'Dendro', 'Hydro', 'Pyro', 'Cryo']) {
      expect(html).toContain(`Quick-switch to Traveler (${elem})`);
    }
  });
});
