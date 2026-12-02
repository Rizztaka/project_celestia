import type { Element } from '../types/genshin';
import type { AbyssCycleConfig } from './abyss-schedules';

export const DEFAULT_ACTIVE_ABYSS_CYCLE_ID = 'cycle-7-2';

export const VALID_ABYSS_CYCLE_IDS = new Set([
  'cycle-7-2',
  'cycle-7-1',
  'cycle-5-3',
  'cycle-5-2',
  'cycle-5-1',
  'custom-sandbox',
]);

const DEFAULT_RES: Record<Element | 'Physical', number> = {
  Pyro: 10,
  Hydro: 10,
  Anemo: 10,
  Electro: 10,
  Dendro: 10,
  Cryo: 10,
  Geo: 10,
  Physical: 10,
};

/**
 * Lightweight Custom Sandbox cycle template decoupled from historical ABYSS_CYCLES
 * so initial startup persistence/schemas do not pull the full schedule archive.
 * Parity with `createCustomSandboxCycle()` in `abyss-schedules.ts` is enforced by `data-integrity.test.ts`.
 */
export function createDefaultCustomSandboxCycle(): AbyssCycleConfig {
  return {
    id: 'custom-sandbox',
    version: 'Custom',
    phase: 'Sandbox',
    name: 'Custom Sandbox · Interactive Simulator',
    buffDescription:
      'User-configured combat sandbox with custom enemy shields, resistances, and mechanics.',
    isCustom: true,
    chambers: [
      {
        chamber: 1,
        firstHalf: {
          enemies: [
            {
              id: 'consecrated-scorpion',
              name: 'Consecrated Scorpion',
              level: 100,
              hp: 1450000,
              baseRes: { ...DEFAULT_RES, Electro: 40 },
              weaknessNote: 'High Electro RES; destroy Phagocytic Energy Block to paralyze',
              wave: 1,
              count: 1,
              movementTraits: ['Aggressive', 'Burrowing'],
              targetingNote: 'Bait its tail-dive into the Eremite spawn so AoE hits both.',
            },
            {
              id: 'eremite-floral-ring-dancer',
              name: 'Eremite Floral Ring-Dancer',
              level: 100,
              hp: 1150000,
              baseRes: { ...DEFAULT_RES, Dendro: 50 },
              weaknessNote: 'High Dendro RES; interrupt spirit summon with sustained heavy hits',
              wave: 2,
              count: 1,
              movementTraits: ['Multi-Wave', 'Aggressive'],
              targetingNote: 'Focus the summoned Spirit of Omen to inflict RES drop and stun.',
            },
          ],
          mechanics: {
            targetProfile: 'Mixed',
            waveCount: 2,
            movementTraits: ['Aggressive', 'Multi-Wave'],
            positioningTip: 'Play near the arena edge to keep the Scorpion from pushing you out of buff circles.',
            recommendedElements: ['Cryo', 'Pyro', 'Hydro'],
            chamberBuff: {
              description: 'Favors Cryo/Hydro/Pyro frontload with interruption resistance.',
              favoredElements: ['Cryo', 'Hydro', 'Pyro'],
              favoredTags: ['Shielder', 'Hyperarmor', 'AoE'],
            },
            description: 'Aggressive multi-target beasts requiring strong crowd control and frontloaded bursts.',
          },
        },
        secondHalf: {
          enemies: [
            {
              id: 'abyss-lector-pyro',
              name: 'Abyss Lector: Fathomless Flames',
              level: 100,
              hp: 1350000,
              baseRes: { ...DEFAULT_RES, Pyro: 50 },
              shieldType: 'Pyro',
              shieldUnits: 36,
              weaknessNote: 'Rapid Hydro shield breaking (Furina, Xingqiu, Yelan)',
              wave: 2,
              count: 1,
              movementTraits: ['Stationary', 'Multi-Wave'],
              targetingNote: 'Destroy the Darkfire Furnace meteor immediately to strip ~25% of its Pyro ward.',
            },
            {
              id: 'pyro-abyss-mage',
              name: 'Pyro Abyss Mage',
              level: 100,
              hp: 420000,
              baseRes: { ...DEFAULT_RES, Pyro: 50 },
              shieldType: 'Pyro',
              shieldUnits: 12,
              wave: 1,
              count: 2,
              movementTraits: ['Teleporting', 'Multi-Wave'],
              targetingNote: 'Run to the arena edge so both Pyro Mages teleport together for an AoE Hydro swirl.',
            },
          ],
          mechanics: {
            targetProfile: 'Mixed',
            waveCount: 2,
            movementTraits: ['Teleporting', 'Multi-Wave'],
            positioningTip: 'Pull wave 1 Mages to the wall, then hug the Lector to cleave its Darkfire Furnace.',
            shieldType: 'Pyro',
            shieldUnits: 36,
            recommendedElements: ['Hydro', 'Electro'],
            prohibitedElements: ['Pyro'],
            chamberBuff: {
              description: 'Rapid Hydro application accelerates both waves and triggers Polestar resonance.',
              favoredElements: ['Hydro', 'Electro'],
              favoredArchetypes: ['Electro-Charged', 'Lunar-Charged', 'Freeze', 'Hyperbloom'],
            },
            description: 'Intense Pyro shields requiring rapid Hydro or elemental shield-shredding.',
          },
        },
      },
      {
        chamber: 2,
        firstHalf: {
          enemies: [
            {
              id: 'maguu-kenki-trio',
              name: 'Maguu Kenki: Lone Gale & Galloping Frost',
              level: 100,
              hp: 2200000,
              baseRes: { ...DEFAULT_RES, Anemo: 30, Cryo: 30 },
              weaknessNote: 'High burst AoE damage; keep both targets grouped during sword wave slashes',
              wave: 1,
              count: 2,
              movementTraits: ['Aggressive', 'Teleporting'],
              targetingNote: 'Open by dashing toward Galloping Frost so Lone Gale dashes onto your position.',
            },
          ],
          mechanics: {
            favorsAoE: true,
            targetProfile: 'AoE',
            waveCount: 1,
            movementTraits: ['Aggressive', 'Teleporting'],
            positioningTip: 'Avoid standing inside Cryo field ticks; iframe synchronized dash slashes.',
            recommendedElements: ['Pyro', 'Electro', 'Dendro'],
            chamberBuff: {
              description: 'Strong AoE cleave and defensive sustain minimize downtime.',
              favoredElements: ['Pyro', 'Electro', 'Dendro'],
              favoredTags: ['AoE', 'Sustain', 'Shielder'],
            },
            description: 'Close-quarters dual automaton burst; heavy sustained survivability and AoE required.',
          },
        },
        secondHalf: {
          enemies: [
            {
              id: 'ruin-drake-skywatch',
              name: 'Ruin Drake: Skywatch',
              level: 100,
              hp: 1750000,
              baseRes: { ...DEFAULT_RES, Physical: 50 },
              weaknessNote: 'Requires Bow aimed shot to hit wing turbines and ground unit',
              wave: 1,
              count: 1,
              movementTraits: ['Airborne'],
              targetingNote: 'Aim at both glowing wing cores right after lift-off to trigger a long stun and clear absorbed RES.',
            },
          ],
          mechanics: {
            requiresBow: true,
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Airborne'],
            positioningTip: 'Bring a Bow user to ground the Drake before committing long burst windows.',
            recommendedElements: ['Hydro', 'Cryo', 'Electro'],
            chamberBuff: {
              description: 'Single-target burst during the grounded stun window maximizes DPS.',
              favoredElements: ['Hydro', 'Cryo', 'Electro'],
              favoredTags: ['Single-Target', 'Polestar'],
            },
            description: 'Airborne Ruin Drake demands ranged bow shot on exposed power core to force crash.',
          },
        },
      },
      {
        chamber: 3,
        firstHalf: {
          enemies: [
            {
              id: 'stellar-abyss-sovereign',
              name: 'Stellar Sovereign: Polestar Core',
              level: 100,
              hp: 3100000,
              baseRes: { ...DEFAULT_RES },
              weaknessNote: 'High single-target HP pool; Nightsoul and Polestar attacks accelerate shield shatter',
              wave: 1,
              count: 1,
              movementTraits: ['Stationary', 'Aggressive'],
              targetingNote: 'Stay behind its frontal shockwave cone and unload sustained single-target rotations.',
            },
          ],
          mechanics: {
            favorsNightsoul: true,
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Stationary', 'Aggressive'],
            positioningTip: 'Time Nightsoul or Polestar burst hits during core exposure to maximize stagger uptime.',
            recommendedElements: ['Pyro', 'Hydro', 'Cryo'],
            chamberBuff: {
              description: 'Rewards Nightsoul/Polestar single-target hypercarries with high sustained DPS.',
              favoredElements: ['Pyro', 'Hydro', 'Cryo'],
              favoredTags: ['Nightsoul', 'Polestar', 'Single-Target'],
            },
            description: 'Single-target massive HP boss with high kinetic shockwaves; rewards focused carry rotation.',
          },
        },
        secondHalf: {
          enemies: [
            {
              id: 'iniquitous-baptist-polestar',
              name: 'Iniquitous Baptist: Polestar Ward',
              level: 100,
              hp: 2700000,
              baseRes: { ...DEFAULT_RES, Electro: 50 },
              shieldType: 'Electro',
              shieldUnits: 32,
              weaknessNote: 'Electro ward broken swiftly by Cryo, Pyro, and Dendro',
              wave: 1,
              count: 1,
              movementTraits: ['Teleporting'],
              targetingNote: 'It teleports to the center before channeling elemental rings; save off-field applicators for shield phases.',
            },
          ],
          mechanics: {
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Teleporting'],
            positioningTip: 'Break the elemental ward immediately to trigger an extended low-RES stun window.',
            shieldType: 'Electro',
            shieldUnits: 32,
            rotatingShields: ['Electro', 'Cryo', 'Pyro'],
            recommendedElements: ['Pyro', 'Cryo', 'Dendro'],
            chamberBuff: {
              description: 'Multi-element reaction teams rapidly cycle through Baptist elemental wards.',
              favoredElements: ['Pyro', 'Cryo', 'Dendro', 'Hydro'],
              favoredArchetypes: ['Hyperbloom', 'National', 'Melt', 'Lunar-Bloom', 'Rainbow'],
            },
            description: 'Sequential elemental barrier; multi-element reaction team required.',
          },
        },
      },
    ],
  };
}
