import { CANONICAL_CHARACTER_IDS } from '../data/character-ids';

export type AppTabId = 'teams' | 'pulls' | 'endgame' | 'artifacts' | 'roster';
export type ArtifactSubTabId = 'optimizer' | 'team_optimizer' | 'encyclopedia';

export interface NavigationRoute {
  tab: AppTabId;
  artifactSubTab?: ArtifactSubTabId;
  teamIds?: [string, string, string, string];
  openModal?: 'account';
}

const VALID_TABS = new Set<AppTabId>(['teams', 'pulls', 'endgame', 'artifacts', 'roster']);
const VALID_ARTIFACT_SUBTABS = new Set<ArtifactSubTabId>([
  'optimizer',
  'team_optimizer',
  'encyclopedia',
]);

function parseValidTeamIds(rawTeam: string | null): [string, string, string, string] | undefined {
  if (!rawTeam) return undefined;
  const parts = rawTeam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length !== 4) return undefined;
  if (new Set(parts).size !== 4) return undefined;
  if (!parts.every((id) => CANONICAL_CHARACTER_IDS.has(id))) return undefined;
  return [parts[0], parts[1], parts[2], parts[3]];
}

export function parseNavigationHash(hash: string): NavigationRoute {
  const cleaned = (hash || '').replace(/^#\/?/, '').trim();
  if (!cleaned) {
    return { tab: 'teams' };
  }

  const qIdx = cleaned.indexOf('?');
  const path = (qIdx >= 0 ? cleaned.slice(0, qIdx) : cleaned).toLowerCase();
  const query = qIdx >= 0 ? new URLSearchParams(cleaned.slice(qIdx + 1)) : null;

  if (path === 'overview' || path === 'teams') {
    return { tab: 'teams' };
  }
  if (path === 'account') {
    return { tab: 'roster', openModal: 'account' };
  }
  if (path === 'team-optimizer') {
    const teamIds = parseValidTeamIds(query?.get('team') ?? null);
    return teamIds
      ? { tab: 'artifacts', artifactSubTab: 'team_optimizer', teamIds }
      : { tab: 'artifacts', artifactSubTab: 'team_optimizer' };
  }
  if (path === 'artifacts') {
    const sub = query?.get('sub') as ArtifactSubTabId | null;
    if (sub && VALID_ARTIFACT_SUBTABS.has(sub)) {
      const teamIds = sub === 'team_optimizer' ? parseValidTeamIds(query?.get('team') ?? null) : undefined;
      return teamIds
        ? { tab: 'artifacts', artifactSubTab: sub, teamIds }
        : { tab: 'artifacts', artifactSubTab: sub };
    }
    return { tab: 'artifacts' };
  }
  if (VALID_TABS.has(path as AppTabId)) {
    return { tab: path as AppTabId };
  }
  return { tab: 'teams' };
}

export function formatNavigationHash(route: NavigationRoute): string {
  if (route.tab === 'artifacts' && route.artifactSubTab === 'team_optimizer') {
    if (
      route.teamIds &&
      new Set(route.teamIds).size === 4 &&
      route.teamIds.every((id) => CANONICAL_CHARACTER_IDS.has(id))
    ) {
      return `#team-optimizer?team=${route.teamIds.map((id) => encodeURIComponent(id)).join(',')}`;
    }
    return '#team-optimizer';
  }
  if (route.tab === 'artifacts' && route.artifactSubTab && route.artifactSubTab !== 'optimizer') {
    return `#artifacts?sub=${route.artifactSubTab}`;
  }
  return `#${route.tab}`;
}

export function navigateToRoute(route: NavigationRoute): void {
  if (typeof window === 'undefined') return;
  const target = formatNavigationHash(route);
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}
