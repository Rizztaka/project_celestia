import type { Element } from '../types/genshin';
import type {
  CharacterEnergyEvaluation,
  CombatScenarioConfig,
  EffectConfidence,
  ResolvedCharacterBuild,
  TeamBuildSnapshot,
  TeamEnergyEvaluation,
} from '../types/team-optimizer';
import { ZERO_ENERGY_SPECIAL_BURST_IDS } from './character-build-resolver';
import { CHARACTER_SYNERGY_TRAITS } from './team-rules';

interface EnergyKitProfile {
  /** Expected elemental particles generated across a ~20s rotation (verified via genshinsim/gcsim). */
  particlesPerRotation: number;
  selfFlatRefund?: number;
  teamFlatRefund?: number;
  funnelTargetElement?: Element;
  defaultOnFieldFraction: number;
  /** Number of Skill damage hits per cast for exact Sacrificial reset probability. */
  skillHitsPerCast?: number;
  /** Extra particles gained from C1 additional Skill charge or Burst Skill-CD reset. */
  c1ExtraParticles?: number;
  /** Expected hits by a Favonius holder during their on-field proc window (defaults to 3). */
  favoniusHitsPerWindow?: number;
}

/**
 * Verified per-rotation particle generation & energy profiles (68 characters).
 * Particle counts cross-checked against genshinsim/gcsim `internal/characters/*\/skill.go`
 * and KQM / Genshin Impact Wiki. Unverified new units (e.g. Anastasya, Danica) stay on fallback.
 */
export const ENERGY_KIT_PROFILES: Record<string, EnergyKitProfile> = {
  // ── Core 20 (existing calibrated baseline) ────────────────────────────────
  Xiangling: { particlesPerRotation: 4.0, skillHitsPerCast: 4, defaultOnFieldFraction: 0.25 },
  Bennett: { particlesPerRotation: 4.5, funnelTargetElement: 'Pyro', defaultOnFieldFraction: 0.3 },
  Xingqiu: { particlesPerRotation: 5.0, skillHitsPerCast: 2, defaultOnFieldFraction: 0.2 },
  Yelan: { particlesPerRotation: 4.0, c1ExtraParticles: 4.0, defaultOnFieldFraction: 0.2 },
  RaidenShogun: { particlesPerRotation: 6.0, teamFlatRefund: 22.5, defaultOnFieldFraction: 0.45 },
  KaedeharaKazuha: { particlesPerRotation: 5.5, c1ExtraParticles: 3.0, defaultOnFieldFraction: 0.25 },
  Sucrose: { particlesPerRotation: 4.0, c1ExtraParticles: 4.0, defaultOnFieldFraction: 0.25 },
  Furina: { particlesPerRotation: 5.5, defaultOnFieldFraction: 0.2 },
  Nahida: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.25 },
  Fischl: { particlesPerRotation: 8.5, defaultOnFieldFraction: 0.15 },
  Chevreuse: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.18 },
  Zhongli: { particlesPerRotation: 3.5, defaultOnFieldFraction: 0.18 },
  Xilonen: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.2 },
  Mavuika: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.4 },
  HuTao: { particlesPerRotation: 4.5, defaultOnFieldFraction: 0.55 },
  Clorinde: { particlesPerRotation: 5.5, defaultOnFieldFraction: 0.5 },
  Alhaitham: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.55 },
  Faruzan: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.22 },
  Citlali: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.2 },
  KukiShinobu: { particlesPerRotation: 4.5, defaultOnFieldFraction: 0.18 },

  // ── Phase 11 Verified Expansion (+48 characters -> 68 total) ──────────────
  // Anemo
  Venti: { particlesPerRotation: 3.0, defaultOnFieldFraction: 0.2 },
  Jean: { particlesPerRotation: 2.67, defaultOnFieldFraction: 0.2 },
  Xianyun: { particlesPerRotation: 5.0, c1ExtraParticles: 5.0, defaultOnFieldFraction: 0.2 },
  Wanderer: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.55 },
  Xiao: { particlesPerRotation: 6.0, c1ExtraParticles: 3.0, defaultOnFieldFraction: 0.6 },
  Chasca: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.55 },
  Varka: { particlesPerRotation: 6.0, defaultOnFieldFraction: 0.55 },

  // Cryo
  Diona: { particlesPerRotation: 4.0, skillHitsPerCast: 5, defaultOnFieldFraction: 0.2 },
  Rosaria: { particlesPerRotation: 3.0, skillHitsPerCast: 2, defaultOnFieldFraction: 0.2 },
  Kaeya: { particlesPerRotation: 2.67, defaultOnFieldFraction: 0.2 },
  Shenhe: { particlesPerRotation: 3.0, c1ExtraParticles: 3.0, defaultOnFieldFraction: 0.18 },
  Eula: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.55 },
  Charlotte: { particlesPerRotation: 3.0, defaultOnFieldFraction: 0.18 },
  Layla: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.18 },
  Skirk: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.55 },
  Wriothesley: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.55 },
  Ganyu: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.5 },
  KamisatoAyaka: { particlesPerRotation: 4.5, defaultOnFieldFraction: 0.5 },
  Escoffier: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.18 },
  TravelerCryo: { particlesPerRotation: 3.0, defaultOnFieldFraction: 0.25 },
  Sandrone: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.25 },

  // Electro
  Beidou: { particlesPerRotation: 3.0, defaultOnFieldFraction: 0.18 },
  YaeMiko: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.22 },
  Cyno: { particlesPerRotation: 5.5, defaultOnFieldFraction: 0.6 },
  Keqing: { particlesPerRotation: 2.5, skillHitsPerCast: 2, defaultOnFieldFraction: 0.5 },
  KujouSara: { particlesPerRotation: 3.0, defaultOnFieldFraction: 0.18 },
  Varesa: { particlesPerRotation: 2.5, defaultOnFieldFraction: 0.55 },

  // Hydro
  Tartaglia: { particlesPerRotation: 3.5, defaultOnFieldFraction: 0.55 },
  KamisatoAyato: { particlesPerRotation: 4.5, defaultOnFieldFraction: 0.45 },
  Mona: { particlesPerRotation: 3.5, defaultOnFieldFraction: 0.2 },
  Neuvillette: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.55 },
  Mualani: { particlesPerRotation: 4.5, defaultOnFieldFraction: 0.5 },
  Aino: { particlesPerRotation: 3.0, defaultOnFieldFraction: 0.2 },

  // Pyro
  Yoimiya: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.55 },
  Diluc: { particlesPerRotation: 4.0, skillHitsPerCast: 3, defaultOnFieldFraction: 0.55 },
  Thoma: { particlesPerRotation: 3.5, defaultOnFieldFraction: 0.18 },
  Arlecchino: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.55 },
  Lyney: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.55 },
  Nicole: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.2 },
  Durin: { particlesPerRotation: 4.0, defaultOnFieldFraction: 0.2 },

  // Dendro
  Tighnari: { particlesPerRotation: 3.5, defaultOnFieldFraction: 0.45 },
  Kinich: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.55 },
  Emilie: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.15 },

  // Geo
  Albedo: { particlesPerRotation: 5.0, defaultOnFieldFraction: 0.15 },
  Chiori: { particlesPerRotation: 4.5, defaultOnFieldFraction: 0.15 },
  AratakiItto: { particlesPerRotation: 3.5, defaultOnFieldFraction: 0.55 },
  Gorou: { particlesPerRotation: 2.0, defaultOnFieldFraction: 0.18 },
  Navia: { particlesPerRotation: 3.5, defaultOnFieldFraction: 0.45 },
};

const PECH_PRIORITY: readonly Element[] = ['Pyro', 'Hydro', 'Electro', 'Cryo'];
const FAVONIUS_BASE_CRIT_PROC: readonly [number, number, number, number, number] = [0.6, 0.7, 0.8, 0.9, 1.0];
const FAVONIUS_COOLDOWNS: readonly [number, number, number, number, number] = [12, 10.5, 9, 7.5, 6];
const SACRIFICIAL_PROC_CHANCE: readonly [number, number, number, number, number] = [0.4, 0.5, 0.6, 0.7, 0.8];
const SACRIFICIAL_COOLDOWNS: readonly [number, number, number, number, number] = [30, 26, 22, 19, 16];

function clampRefIdx(refinement?: number): number {
  return Math.max(0, Math.min(4, Math.floor(refinement || 1) - 1));
}

function getKitProfile(member: ResolvedCharacterBuild): EnergyKitProfile {
  const preset = ENERGY_KIT_PROFILES[member.characterId];
  if (preset) return preset;
  const tags = CHARACTER_SYNERGY_TRAITS[member.characterId] ?? [];
  const isCarry = tags.includes('On-Field') || tags.includes('Carry');
  return {
    particlesPerRotation: isCarry ? 4.5 : 4.0,
    defaultOnFieldFraction: isCarry ? 0.5 : 0.2,
  };
}

function isFavoniusWeapon(member: ResolvedCharacterBuild): boolean {
  const key = member.weapon?.key ?? '';
  const name = member.weapon?.name ?? '';
  return /favonius/i.test(key) || /favonius/i.test(name);
}

function isSacrificialWeapon(member: ResolvedCharacterBuild): boolean {
  const key = member.weapon?.key ?? '';
  const name = member.weapon?.name ?? '';
  return /sacrificial/i.test(key) || /sacrificial/i.test(name);
}

function resolveVentiInfusionElement(members: ResolvedCharacterBuild[]): Element | null {
  for (const el of PECH_PRIORITY) {
    if (members.some((m) => m.element === el)) return el;
  }
  return null;
}

function computeSacrificialMultiplier(
  refinement: number | undefined,
  skillHitsPerCast: number,
  rotationSec: number,
): { multiplier: number; resetProb: number; cdSec: number; refNum: number } {
  const rIdx = clampRefIdx(refinement);
  const procChance = SACRIFICIAL_PROC_CHANCE[rIdx];
  const cdSec = SACRIFICIAL_COOLDOWNS[rIdx];
  const hits = Math.max(1, skillHitsPerCast);
  const resetProb = 1 - Math.pow(1 - procChance, hits);
  const cdUptimeFactor = Math.min(1, rotationSec / cdSec);
  return {
    multiplier: 1 + resetProb * cdUptimeFactor,
    resetProb,
    cdSec,
    refNum: rIdx + 1,
  };
}

function computeSelfFlatRefund(
  receiver: ResolvedCharacterBuild,
  profile: EnergyKitProfile,
  team: TeamBuildSnapshot,
  rotationSec: number,
  notes: string[],
): number {
  let refund = profile.selfFlatRefund ?? 0;

  if (receiver.characterId === 'Venti' && receiver.ascension >= 4) {
    refund += 15;
    notes.push("Venti A4 (Stormeye) restores +15 flat Energy to Venti after Wind's Grand Ode.");
  }
  if (receiver.characterId === 'Jean' && receiver.ascension >= 4) {
    refund += 16;
    notes.push('Jean A4 restores +16 flat Energy (20% of Dandelion Breeze cost).');
  }
  if (receiver.characterId === 'Durin') {
    const skillEnergy = Math.min(48, 6 + Math.max(0, Math.floor(receiver.talents.skill) - 1) * 3);
    refund += skillEnergy;
    notes.push(`Durin Essential Transmutation restores +${skillEnergy} flat Energy (Skill Lv.${receiver.talents.skill}).`);
  }
  if (receiver.characterId === 'Xingqiu' && receiver.constellation >= 6) {
    refund += 9;
    notes.push('Xingqiu C6 restores +9 flat Energy across Raincutter waves.');
  }
  if (receiver.characterId === 'YaeMiko' && receiver.constellation >= 1) {
    refund += 24;
    notes.push('Yae Miko C1 restores +24 flat Energy (3 Tenko Thunderbolts × 8).');
  }
  if (receiver.characterId === 'Diona' && receiver.constellation >= 1) {
    refund += 15;
    notes.push('Diona C1 restores +15 flat Energy when Signature Mix ends.');
  }
  if (receiver.characterId === 'Thoma' && receiver.constellation >= 4) {
    refund += 15;
    notes.push('Thoma C4 restores +15 flat Energy after Crimson Ooyoroi.');
  }
  if (receiver.characterId === 'Rosaria' && receiver.constellation >= 4) {
    refund += 5;
    notes.push('Rosaria C4 restores +5 flat Energy on Ravaging Confession CRIT.');
  }
  if (receiver.characterId === 'Kaeya' && receiver.constellation >= 6) {
    refund += 15;
    notes.push('Kaeya C6 restores +15 flat Energy on Glacial Waltz.');
  }
  if (receiver.characterId === 'Albedo' && receiver.constellation >= 1) {
    refund += 8.4;
    notes.push('Albedo C1 restores +8.4 flat Energy (7 Transient Blossoms × 1.2).');
  }
  if (receiver.characterId === 'Arlecchino' && receiver.constellation >= 4) {
    refund += 15;
    notes.push('Arlecchino C4 restores +15 flat Energy on absorbing Blood-Debt Directive.');
  }
  if (receiver.characterId === 'Furina' && receiver.constellation >= 4) {
    refund += 12;
    notes.push('Furina C4 restores ~+12 flat Energy per rotation (3 procs × 4).');
  }
  if (receiver.characterId === 'Navia' && receiver.constellation >= 1) {
    refund += 6;
    notes.push('Navia C1 restores +6 flat Energy (conservative 2 Shrapnel × 3).');
  }
  if (receiver.characterId === 'Citlali' && receiver.constellation >= 4) {
    refund += 8;
    notes.push('Citlali C4 restores +8 flat Energy per Spiritvessel Skull trigger.');
  }
  if (receiver.characterId === 'Kinich' && receiver.constellation >= 4) {
    refund += 5;
    notes.push('Kinich C4 restores +5 flat Energy.');
  }
  if (receiver.characterId === 'Mualani' && receiver.constellation >= 4) {
    refund += 8;
    notes.push('Mualani C4 restores +8 flat Energy.');
  }
  if (receiver.characterId === 'Varesa' && receiver.constellation >= 2) {
    refund += 11.5;
    notes.push('Varesa C2 restores +11.5 flat Energy.');
  }
  if (receiver.characterId === 'Ganyu' && receiver.constellation >= 1) {
    refund += 6;
    notes.push('Ganyu C1 restores ~+6 flat Energy (3 Frostflake Arrows × 2).');
  }
  if (receiver.characterId === 'Faruzan' && receiver.constellation >= 4) {
    refund += 4;
    notes.push('Faruzan C4 restores ~+4 flat Energy (2 vortices × 2).');
  }
  if (receiver.characterId === 'Danica' && receiver.constellation >= 1) {
    refund += 20;
    notes.push('Danica C1 restores +20 flat Energy on Will to Purge / Will to Protect.');
  }
  if (receiver.characterId === 'Aino' && receiver.constellation >= 4) {
    refund += 10;
    notes.push('Aino C4 restores +10 flat Energy.');
  }
  if (receiver.characterId === 'Escoffier' && receiver.constellation >= 4) {
    const cr = Math.max(0, Math.min(1, receiver.staticStats.critRatePct / 100));
    const bonus = Math.round(cr * 10 * 10) / 10;
    refund += bonus;
    notes.push(`Escoffier C4 restores ~+${bonus} flat Energy (CRIT-weighted over 5 heal ticks).`);
  }
  if (receiver.characterId === 'TravelerCryo' && receiver.constellation >= 1) {
    notes.push('Traveler (Cryo) C1 Energy (+5 per Stellar Glimmer hit) is omitted until Stellar reaction formulas are modeled.');
  }
  if (receiver.weapon?.key === 'ExaiphanesBlade' && receiver.characterId.startsWith('Traveler')) {
    const rIdx = clampRefIdx(receiver.weapon.refinement);
    const energyPerProc = [3, 3, 5, 5, 5][rIdx];
    const procs = Math.max(1, Math.floor((rotationSec - 2) / 5));
    const bonus = procs * energyPerProc;
    refund += bonus;
    notes.push(`Exaiphanes Blade (R${rIdx + 1}) restores +${bonus} flat Energy (${procs}×${energyPerProc}, 5s CD, works off-field).`);
  }

  // Silence unused team parameter warning while keeping signature ready for team-gated refunds
  void team;
  return refund;
}

/**
 * Evaluates particle-flow energy balance across all 4 party members.
 * Energy Math v2 models:
 * - 68 gcsim/wiki-verified particle profiles (honest fallback for unverified new units)
 * - Canonical 3.0/1.8 same-element, 2.0/1.2 clear, and 1.0/0.6 off-element rates
 * - C1 extra E particles & passive/constellation flat Energy refunds (incl. Venti A4 PECH refund)
 * - CRIT-weighted Favonius procs (`1 - (1 - CR * refChance)^hits`)
 * - Refinement- & multi-hit-exact Sacrificial resets (R1–R5, 30/26/22/19/16s CD)
 * - Strict 0-Energy immunity for Mavuika / Skirk (even with Shimenawa's Reminiscence)
 */
export function evaluateTeamEnergy(
  team: TeamBuildSnapshot,
  scenario: CombatScenarioConfig,
  erSafetyMarginPct = 5,
): TeamEnergyEvaluation {
  const rotationSec = Math.max(12, scenario.rotationDurationOverrideSec ?? 20);
  const byCharacter: Record<string, CharacterEnergyEvaluation> = {};

  // Pre-compute team flat refunds & CRIT-weighted Favonius clear particles
  let totalFavoniusProcsPerRotation = 0;
  let globalTeamFlatRefund = 0;
  const favoniusHolders = new Map<string, number>();
  const favoniusNotes = new Map<string, string>();

  const hasPyro = team.members.some((m) => m.element === 'Pyro');
  const hasElectro = team.members.some((m) => m.element === 'Electro');
  const hasElectroReaction =
    hasElectro && team.members.some((m) => m.element === 'Hydro' || m.element === 'Cryo' || m.element === 'Dendro');

  const ventiMember = team.members.find((m) => m.characterId === 'Venti' && m.ascension >= 4);
  const ventiInfusionElement = ventiMember ? resolveVentiInfusionElement(team.members) : null;

  for (const m of team.members) {
    const profile = getKitProfile(m);
    if (profile.teamFlatRefund) {
      const talentScale = m.characterId === 'RaidenShogun' ? Math.min(1.15, 0.8 + m.talents.burst * 0.025) : 1;
      globalTeamFlatRefund += profile.teamFlatRefund * talentScale;
    }
    if (m.characterId === 'KujouSara' && m.ascension >= 4) {
      globalTeamFlatRefund += 2 * 1.2 * (m.staticStats.enerRechPct / 100);
    }
    if (isFavoniusWeapon(m)) {
      const rIdx = clampRefIdx(m.weapon?.refinement);
      const baseChance = FAVONIUS_BASE_CRIT_PROC[rIdx];
      const cd = FAVONIUS_COOLDOWNS[rIdx];
      const cr = Math.max(0, Math.min(1, m.staticStats.critRatePct / 100));
      const hits = Math.max(1, profile.favoniusHitsPerWindow ?? 3);
      const maxWindows = Math.max(1, Math.floor(rotationSec / Math.max(10, cd + 4)));
      const windowProcProb = 1 - Math.pow(1 - cr * baseChance, hits);
      const expectedProcs = maxWindows * windowProcProb;
      totalFavoniusProcsPerRotation += expectedProcs;
      favoniusHolders.set(m.characterId, expectedProcs * 3);
      favoniusNotes.set(
        m.characterId,
        `Favonius (${m.weapon?.name ?? 'Favonius'} R${rIdx + 1}): ${(windowProcProb * 100).toFixed(1)}% proc/window (${(cr * 100).toFixed(1)}% CR, ${hits} hits, ${Math.round(baseChance * 100)}% base on CRIT) → ${expectedProcs.toFixed(2)} procs × 3 clear particles.`,
      );
    }
  }

  const enemyClearParticles = Math.max(0, scenario.enemyParticlesPerSec * rotationSec * 0.45);
  let allSufficient = true;
  const deficitCharacterIds: string[] = [];
  let minConfidence: EffectConfidence = 'verified_formula';

  for (const receiver of team.members) {
    const receiverProfile = getKitProfile(receiver);
    const notes: string[] = [];
    const isZeroEnergyBurst =
      receiver.burstEnergyCost <= 0 || ZERO_ENERGY_SPECIAL_BURST_IDS.has(receiver.characterId);

    let particleEnergyAt100Er = 0;
    const receiverOnFieldShare = Math.min(0.65, Math.max(0.15, receiverProfile.defaultOnFieldFraction));

    for (const emitter of team.members) {
      const emitterProfile = getKitProfile(emitter);
      let emittedParticles = emitterProfile.particlesPerRotation;
      const isSelf = emitter.characterId === receiver.characterId;

      if (emitter.constellation >= 1 && emitterProfile.c1ExtraParticles) {
        emittedParticles += emitterProfile.c1ExtraParticles;
        if (isSelf) {
          notes.push(`${emitter.name} C1 grants +${emitterProfile.c1ExtraParticles} extra elemental particles per rotation.`);
        }
      }
      if (isSacrificialWeapon(emitter)) {
        const sac = computeSacrificialMultiplier(
          emitter.weapon?.refinement,
          emitterProfile.skillHitsPerCast ?? 1,
          rotationSec,
        );
        emittedParticles *= sac.multiplier;
        if (isSelf) {
          notes.push(
            `Sacrificial (${emitter.weapon?.name ?? 'Sacrificial'} R${sac.refNum}): ${(sac.resetProb * 100).toFixed(1)}% reset (${emitterProfile.skillHitsPerCast ?? 1} hit(s), ${sac.cdSec}s CD) → ×${sac.multiplier.toFixed(2)} Skill particles.`,
          );
        }
      }

      const sameElement = emitter.element === receiver.element;
      const isBatteryFunnel = !isSelf && sameElement && !isZeroEnergyBurst && receiver.burstEnergyCost >= 70;
      const catchOnFieldRatio = isSelf ? 0.72 : isBatteryFunnel ? 0.55 : receiverOnFieldShare;
      const baseValue = sameElement ? 3.0 : 1.0;
      const weightedPerParticle = baseValue * (catchOnFieldRatio * 1.0 + (1 - catchOnFieldRatio) * 0.6);
      particleEnergyAt100Er += emittedParticles * weightedPerParticle;
    }

    let clearParticles = enemyClearParticles;
    for (const [holderId, favParticles] of favoniusHolders.entries()) {
      const weight = holderId === receiver.characterId ? 0.9 : 0.72;
      clearParticles += favParticles * weight;
      const favNote = favoniusNotes.get(holderId);
      if (favNote && holderId === receiver.characterId) {
        notes.push(favNote);
      }
    }
    particleEnergyAt100Er += clearParticles * (receiverOnFieldShare * 2.0 + (1 - receiverOnFieldShare) * 1.2);

    if (!ENERGY_KIT_PROFILES[receiver.characterId]) {
      minConfidence = 'community_reference';
      notes.push('Particle generation estimated from role/element baseline.');
    }

    const equippedErPct = Math.round(receiver.staticStats.enerRechPct * 10) / 10;

    // 0-Energy Special Bursts (Mavuika Fighting Spirit / Skirk Serpent's Subtlety):
    // strictly immune to ER requirements and Shimenawa -15 Energy drain.
    if (isZeroEnergyBurst) {
      notes.push(
        receiver.active4pcSets.includes("Shimenawa's Reminiscence")
          ? "Special 0-Energy Burst is unaffected by Energy Recharge or Shimenawa's -15 Energy drain."
          : "Special 0-Energy Burst (Fighting Spirit / Serpent's Subtlety) does not consume Elemental Energy.",
      );
      byCharacter[receiver.characterId] = {
        characterId: receiver.characterId,
        burstCost: 0,
        flatEnergyRefund: 0,
        particleEnergyAt100Er: Math.round(particleEnergyAt100Er * 10) / 10,
        requiredErPct: 100,
        equippedErPct,
        erMarginPct: Math.round((equippedErPct - 100) * 10) / 10,
        isSufficient: true,
        burstUptimeFactor: 1,
        notes,
      };
      continue;
    }

    // Effective Burst Cost + Shimenawa -15 drain
    let effectiveCost = receiver.burstEnergyCost;
    if (receiver.active4pcSets.includes("Shimenawa's Reminiscence")) {
      effectiveCost += 15;
      notes.push("Shimenawa's Reminiscence 4pc adds +15 effective Energy cost per rotation.");
    }

    let flatRefund =
      globalTeamFlatRefund + computeSelfFlatRefund(receiver, receiverProfile, team, rotationSec, notes);

    // Team-conditional flat Energy refunds
    if (
      ventiMember &&
      ventiInfusionElement &&
      receiver.characterId !== 'Venti' &&
      receiver.element === ventiInfusionElement
    ) {
      flatRefund += 15;
      notes.push(`Venti A4 (Stormeye) restores +15 flat Energy to ${ventiInfusionElement}-infused party members.`);
    }
    if (
      hasPyro &&
      hasElectro &&
      receiver.characterId !== 'Chevreuse' &&
      (receiver.element === 'Pyro' || receiver.element === 'Electro') &&
      team.members.some((m) => m.characterId === 'Chevreuse' && m.constellation >= 1)
    ) {
      flatRefund += 6;
      notes.push('Chevreuse C1 restores +6 flat Energy on Overload (10s CD).');
    }
    if (
      hasElectroReaction &&
      receiver.characterId !== 'Cyno' &&
      team.members.some((m) => m.characterId === 'Cyno' && m.constellation >= 4)
    ) {
      flatRefund += 15;
      notes.push('Cyno C4 restores +15 flat Energy to teammates (5 Electro reactions × 3).');
    }

    const netEnergyNeeded = Math.max(0, effectiveCost - flatRefund);
    const rawRequiredEr = netEnergyNeeded <= 0 ? 100 : (netEnergyNeeded / Math.max(5, particleEnergyAt100Er)) * 100;
    const requiredErPct = Math.max(100, Math.round((rawRequiredEr + erSafetyMarginPct) * 10) / 10);
    const erMarginPct = Math.round((equippedErPct - requiredErPct) * 10) / 10;
    const isSufficient = equippedErPct >= requiredErPct;

    if (!isSufficient) {
      allSufficient = false;
      deficitCharacterIds.push(receiver.characterId);
      notes.push(`ER deficit of ${(requiredErPct - equippedErPct).toFixed(1)}% forces delayed rotation / lost Burst uptime.`);
    }

    const expectedEnergyGained = flatRefund + particleEnergyAt100Er * (equippedErPct / 100);
    const burstUptimeFactor = isSufficient
      ? 1
      : Math.max(0.4, Math.min(0.99, expectedEnergyGained / Math.max(1, effectiveCost)));

    byCharacter[receiver.characterId] = {
      characterId: receiver.characterId,
      burstCost: effectiveCost,
      flatEnergyRefund: Math.round(flatRefund * 10) / 10,
      particleEnergyAt100Er: Math.round(particleEnergyAt100Er * 10) / 10,
      requiredErPct,
      equippedErPct,
      erMarginPct,
      isSufficient,
      burstUptimeFactor: Math.round(burstUptimeFactor * 1000) / 1000,
      notes,
    };
  }

  return {
    byCharacter,
    allSufficient,
    deficitCharacterIds,
    totalFavoniusProcsPerRotation: Math.round(totalFavoniusProcsPerRotation * 100) / 100,
    confidence: minConfidence,
  };
}
