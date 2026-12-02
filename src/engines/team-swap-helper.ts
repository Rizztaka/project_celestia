import { CHARACTERS_CORE as CHARACTERS } from '../data/characters-core';
import { getWeaponCoreByKey } from '../data/weapons-core';
import {
  TEMPLATES,
  calculateCompatibilityScore,
  calculateInvestmentScore,
  determineBenchmarkTier,
  calculatePracticalPerformanceScore,
  calculateDamageOutputInfo,
} from './team-generator';
import {
  calculateComfortScore,
  evaluateEnergyBattery,
  detectBennettC6Conflict,
  detectDualCarryContention,
  detectFurinaHealerDeficit,
} from './team-rules';
import { generateTeamExplanation } from './team-explain';
import { synthesizeTeamRotation } from './rotation-synthesizer';
import {
  rankWeaponsForCharacter,
  scoreWeaponForCharacter,
  assignOptimalTeamWeapons,
} from './weapon-solver';
import type {
  Character,
  OwnedCharacterProfile,
  OwnedWeapon,
  TeamRecommendation,
  TeamWeaponAssignment,
  WeaponScoreResult,
} from '../types/genshin';

export { rankWeaponsForCharacter };

/**
 * Recomputes scores, explanation, weapon assignments, and stepped rotation
 * after replacing a single member inside a recommended team.
 */
export function recomputeSwappedTeam(
  team: TeamRecommendation,
  originalId: string,
  newMember: Character,
  ownedIds: string[],
  weaponBag: OwnedWeapon[],
  profiles?: Record<string, OwnedCharacterProfile>,
): TeamRecommendation {
  const newMembers = team.members.map((m) => (m.id === originalId ? newMember : m));
  const template = TEMPLATES.find((tpl) => tpl.archetype === team.archetype) || {
    name: team.archetype,
    archetype: team.archetype,
    leadTags: [],
    supportTags: [],
    rotation: team.rotation,
    baseSynergy: 90,
  };
  const updatedWeaponAssignments = assignOptimalTeamWeapons(newMembers, weaponBag, profiles);
  const compatibilityScore = calculateCompatibilityScore(
    newMembers,
    template,
    profiles,
    updatedWeaponAssignments,
  );
  const investmentScore = calculateInvestmentScore(newMembers, profiles, updatedWeaponAssignments);
  const benchmarkTier = determineBenchmarkTier(
    template.archetype,
    compatibilityScore,
    newMembers,
  );
  const ownedSet = new Set(ownedIds);
  const pool = CHARACTERS.filter((c) => ownedSet.has(c.id));
  const explanation = generateTeamExplanation(
    newMembers,
    template,
    pool,
    profiles,
    updatedWeaponAssignments,
    (mList) => calculateCompatibilityScore(mList, template, profiles, updatedWeaponAssignments),
  );
  const comfortScore = calculateComfortScore(newMembers, profiles);
  const energyBattery = evaluateEnergyBattery(newMembers, updatedWeaponAssignments);
  const bennettConflict = detectBennettC6Conflict(newMembers, profiles);
  const dualCarry = detectDualCarryContention(newMembers);
  const furinaDeficit = detectFurinaHealerDeficit(newMembers);
  const hasCriticalConflict =
    bennettConflict.hasConflict ||
    dualCarry.hasContention ||
    furinaDeficit.severity === 'severe';

  const practicalPerformanceScore = calculatePracticalPerformanceScore(
    compatibilityScore,
    comfortScore,
    investmentScore,
    energyBattery.status,
    hasCriticalConflict,
  );

  const damageOutput = calculateDamageOutputInfo(
    template.archetype,
    benchmarkTier,
    compatibilityScore,
    investmentScore,
  );

  const stepped = synthesizeTeamRotation(newMembers);

  return {
    ...team,
    members: newMembers,
    synergyScore: compatibilityScore,
    compositionCompatibilityScore: compatibilityScore,
    comfortScore,
    rotation: stepped.summaryString || team.rotation,
    steppedRotation: stepped,
    weaponAssignments: updatedWeaponAssignments,
    scores: {
      compatibilityScore,
      investmentScore,
      benchmarkTier,
      practicalPerformanceScore,
      damageOutput,
    },
    explanation,
  };
}

export function resolveWeaponDisplayMeta(weapon: OwnedWeapon): {
  rarity: number;
  name: string;
} {
  const canonical = getWeaponCoreByKey(weapon.key) || getWeaponCoreByKey(weapon.name);
  return {
    rarity: canonical?.rarity || weapon.rarity || 4,
    name: canonical?.name || weapon.name,
  };
}

export function buildQuickSwapCustomAssignments(params: {
  teamId: string;
  character: Character;
  teamMembers: Character[];
  currentAssignment?: TeamWeaponAssignment;
  selectedWeapon: OwnedWeapon;
  scoreRes: WeaponScoreResult;
  customAssignments: Record<string, Record<string, TeamWeaponAssignment>>;
  teams: TeamRecommendation[];
  weaponBag: OwnedWeapon[];
}): Record<string, TeamWeaponAssignment> {
  const {
    teamId,
    character,
    teamMembers,
    currentAssignment,
    selectedWeapon: w,
    scoreRes,
    customAssignments,
    teams,
    weaponBag,
  } = params;

  const newAssignment: TeamWeaponAssignment = {
    characterId: character.id,
    characterName: character.name,
    assignedWeapon: w,
    scoreResult: scoreRes,
    isBorrowed: Boolean(w.location && w.location !== character.id && w.location !== character.name),
    borrowedFrom: w.location,
  };

  const prevWeapon = currentAssignment?.assignedWeapon;
  const otherMemberUsingW = teamMembers.find((m) => {
    if (m.id === character.id) return false;
    const mAssign =
      customAssignments[teamId]?.[m.id] ||
      teams.find((t) => t.id === teamId)?.weaponAssignments?.find((wa) => wa.characterId === m.id);
    return mAssign?.assignedWeapon.id === w.id;
  });

  const updatedTeamCustoms: Record<string, TeamWeaponAssignment> = {
    ...(customAssignments[teamId] || {}),
    [character.id]: newAssignment,
  };

  if (otherMemberUsingW) {
    const dbPrev = prevWeapon ? getWeaponCoreByKey(prevWeapon.key) : undefined;
    if (dbPrev && dbPrev.weaponType === otherMemberUsingW.weapon && prevWeapon) {
      const swappedScore = scoreWeaponForCharacter(otherMemberUsingW, prevWeapon, teamMembers);
      updatedTeamCustoms[otherMemberUsingW.id] = {
        characterId: otherMemberUsingW.id,
        characterName: otherMemberUsingW.name,
        assignedWeapon: prevWeapon,
        scoreResult: swappedScore,
        isBorrowed: Boolean(
          prevWeapon.location &&
            prevWeapon.location !== otherMemberUsingW.id &&
            prevWeapon.location !== otherMemberUsingW.name,
        ),
        borrowedFrom: prevWeapon.location,
      };
    } else {
      const otherWeaponRanking = rankWeaponsForCharacter(
        otherMemberUsingW,
        weaponBag.filter((wb) => wb.id !== w.id),
        teamMembers,
      );
      const availableForOther = otherWeaponRanking.items;
      if (availableForOther.length > 0) {
        const bestNext = availableForOther[0];
        const nextW = bestNext.weapon as OwnedWeapon;
        updatedTeamCustoms[otherMemberUsingW.id] = {
          characterId: otherMemberUsingW.id,
          characterName: otherMemberUsingW.name,
          assignedWeapon: nextW,
          scoreResult: bestNext,
          isBorrowed: Boolean(
            nextW.location &&
              nextW.location !== otherMemberUsingW.id &&
              nextW.location !== otherMemberUsingW.name,
          ),
          borrowedFrom: nextW.location,
        };
      }
    }
  }

  return updatedTeamCustoms;
}
