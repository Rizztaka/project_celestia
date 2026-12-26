import { CANONICAL_CHARACTER_IDS } from '../data/character-ids';

export type AppTabId = 'teams' | 'pulls' | 'endgame' | 'artifacts' | 'roster';
export type ArtifactSubTabId = 'optimizer' | 'team_optimizer' | 'encyclopedia';

export interface NavigationRoute {
  tab: AppTabId;
  artifactSubTab?: ArtifactSubTabId;
  teamIds?: [string, string, string, string];
  abyssHalf1Ids?: [string, string, string, string];
  abyssHalf2Ids?: [string, string, string, string];
  openModal?: 'account';
}

const VALID_TABS = new Set<AppTabId>(['teams', 'pulls', 'endgame', 'artifacts', 'roster']);
const VALID_ARTIFACT_SUBTABS = new Set<ArtifactSubTabId>([
  'optimizer',
  'team_optimizer',
  'encyclopedia',
]);

function isTravelerId(id: string): boolean {
  return id.startsWith('Traveler') || id === 'Aether' || id === 'Lumine';
}

function hasDuplicateOrDualTraveler(ids: readonly string[]): boolean {
  let travelerCount = 0;
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) return true;
    seen.add(id);
    if (isTravelerId(id)) {
      travelerCount += 1;
      if (travelerCount > 1) return true;
    }
  }
  return false;
}

function parseValidTeamIds(rawTeam: string | null): [string, string, string, string] | undefined {
  if (!rawTeam) return undefined;
  const parts = rawTeam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length !== 4) return undefined;
  if (!parts.every((id) => CANONICAL_CHARACTER_IDS.has(id))) return undefined;
  if (hasDuplicateOrDualTraveler(parts)) return undefined;
  return [parts[0], parts[1], parts[2], parts[3]];
}

function parseValidAbyssDualIds(
  query: URLSearchParams | null,
): {
  abyssHalf1Ids: [string, string, string, string];
  abyssHalf2Ids: [string, string, string, string];
} | undefined {
  if (!query) return undefined;
  const h1 = parseValidTeamIds(query.get('half1'));
  const h2 = parseValidTeamIds(query.get('half2'));
  if (!h1 || !h2) return undefined;
  if (hasDuplicateOrDualTraveler([...h1, ...h2])) return undefined;
  return { abyssHalf1Ids: h1, abyssHalf2Ids: h2 };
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
    const dual = parseValidAbyssDualIds(query);
    if (dual) {
      return {
        tab: 'artifacts',
        artifactSubTab: 'team_optimizer',
        ...dual,
      };
    }
    const teamIds = parseValidTeamIds(query?.get('team') ?? null);
    return teamIds
      ? { tab: 'artifacts', artifactSubTab: 'team_optimizer', teamIds }
      : { tab: 'artifacts', artifactSubTab: 'team_optimizer' };
  }
  if (path === 'artifacts') {
    const sub = query?.get('sub') as ArtifactSubTabId | null;
    if (sub && VALID_ARTIFACT_SUBTABS.has(sub)) {
      if (sub === 'team_optimizer') {
        const dual = parseValidAbyssDualIds(query);
        if (dual) {
          return { tab: 'artifacts', artifactSubTab: sub, ...dual };
        }
        const teamIds = parseValidTeamIds(query?.get('team') ?? null);
        return teamIds
          ? { tab: 'artifacts', artifactSubTab: sub, teamIds }
          : { tab: 'artifacts', artifactSubTab: sub };
      }
      return { tab: 'artifacts', artifactSubTab: sub };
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
      route.abyssHalf1Ids &&
      route.abyssHalf2Ids &&
      route.abyssHalf1Ids.length === 4 &&
      route.abyssHalf2Ids.length === 4 &&
      [...route.abyssHalf1Ids, ...route.abyssHalf2Ids].every((id) =>
        CANONICAL_CHARACTER_IDS.has(id),
      ) &&
      !hasDuplicateOrDualTraveler([...route.abyssHalf1Ids, ...route.abyssHalf2Ids])
    ) {
      const h1 = route.abyssHalf1Ids.map((id) => encodeURIComponent(id)).join(',');
      const h2 = route.abyssHalf2Ids.map((id) => encodeURIComponent(id)).join(',');
      return `#team-optimizer?half1=${h1}&half2=${h2}`;
    }
    if (
      route.teamIds &&
      route.teamIds.length === 4 &&
      route.teamIds.every((id) => CANONICAL_CHARACTER_IDS.has(id)) &&
      !hasDuplicateOrDualTraveler(route.teamIds)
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
