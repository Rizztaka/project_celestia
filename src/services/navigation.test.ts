import { describe, it, expect } from 'vitest';
import {
  parseNavigationHash,
  formatNavigationHash,
} from './navigation';

describe('M14.3 Navigation & URL Hash Routing', () => {
  it('parses #team-optimizer with 4 valid canonical team IDs', () => {
    const route = parseNavigationHash('#team-optimizer?team=RaidenShogun,Xiangling,Xingqiu,Bennett');
    expect(route).toEqual({
      tab: 'artifacts',
      artifactSubTab: 'team_optimizer',
      teamIds: ['RaidenShogun', 'Xiangling', 'Xingqiu', 'Bennett'],
    });
  });

  it('falls back safely to teams on invalid or unknown hashes', () => {
    expect(parseNavigationHash('')).toEqual({ tab: 'teams' });
    expect(parseNavigationHash('#nonexistent-route')).toEqual({ tab: 'teams' });
    expect(parseNavigationHash('#overview')).toEqual({ tab: 'teams' });
    expect(parseNavigationHash('#account')).toEqual({ tab: 'roster', openModal: 'account' });
  });

  it('ignores malformed, duplicate, or unknown character IDs in team query param', () => {
    const dupRoute = parseNavigationHash('#team-optimizer?team=Bennett,Bennett,Xiangling,Xingqiu');
    expect(dupRoute).toEqual({ tab: 'artifacts', artifactSubTab: 'team_optimizer' });

    const unknownRoute = parseNavigationHash('#team-optimizer?team=Bennett,FakeHero,Xiangling,Xingqiu');
    expect(unknownRoute).toEqual({ tab: 'artifacts', artifactSubTab: 'team_optimizer' });

    const shortRoute = parseNavigationHash('#team-optimizer?team=Bennett,Xiangling');
    expect(shortRoute).toEqual({ tab: 'artifacts', artifactSubTab: 'team_optimizer' });
  });

  it('formats routes deterministically and round-trips through parseNavigationHash', () => {
    const hash = formatNavigationHash({
      tab: 'artifacts',
      artifactSubTab: 'team_optimizer',
      teamIds: ['RaidenShogun', 'Xiangling', 'Xingqiu', 'Bennett'],
    });
    expect(hash).toBe('#team-optimizer?team=RaidenShogun,Xiangling,Xingqiu,Bennett');
    expect(parseNavigationHash(hash)).toEqual({
      tab: 'artifacts',
      artifactSubTab: 'team_optimizer',
      teamIds: ['RaidenShogun', 'Xiangling', 'Xingqiu', 'Bennett'],
    });
    expect(formatNavigationHash({ tab: 'pulls' })).toBe('#pulls');
    expect(formatNavigationHash({ tab: 'artifacts', artifactSubTab: 'encyclopedia' })).toBe('#artifacts?sub=encyclopedia');
  });

  it('parses, round-trips, and validates 8-character #team-optimizer?half1=...&half2=... deep links', () => {
    const h1: [string, string, string, string] = ['Xiangling', 'Xingqiu', 'Bennett', 'RaidenShogun'];
    const h2: [string, string, string, string] = ['Neuvillette', 'Furina', 'KaedeharaKazuha', 'Xilonen'];
    const hash = formatNavigationHash({
      tab: 'artifacts',
      artifactSubTab: 'team_optimizer',
      abyssHalf1Ids: h1,
      abyssHalf2Ids: h2,
    });
    expect(hash).toBe(
      '#team-optimizer?half1=Xiangling,Xingqiu,Bennett,RaidenShogun&half2=Neuvillette,Furina,KaedeharaKazuha,Xilonen',
    );
    expect(parseNavigationHash(hash)).toEqual({
      tab: 'artifacts',
      artifactSubTab: 'team_optimizer',
      abyssHalf1Ids: h1,
      abyssHalf2Ids: h2,
    });

    // Cross-half duplicate rejected
    expect(
      parseNavigationHash(
        '#team-optimizer?half1=Xiangling,Xingqiu,Bennett,RaidenShogun&half2=Xiangling,Furina,KaedeharaKazuha,Xilonen',
      ),
    ).toEqual({ tab: 'artifacts', artifactSubTab: 'team_optimizer' });

    // Dual Traveler elements across halves rejected
    expect(
      parseNavigationHash(
        '#team-optimizer?half1=TravelerDendro,Nahida,Xingqiu,KukiShinobu&half2=TravelerPyro,Bennett,Xiangling,Mavuika',
      ),
    ).toEqual({ tab: 'artifacts', artifactSubTab: 'team_optimizer' });
  });
});
