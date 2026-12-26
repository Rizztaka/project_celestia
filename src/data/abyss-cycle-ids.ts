import type { Element } from '../types/genshin';
import type { AbyssCycleConfig } from './abyss-schedules';

export const DEFAULT_ACTIVE_ABYSS_CYCLE_ID = 'cycle-7-3';

export const VALID_ABYSS_CYCLE_IDS = new Set([
  'cycle-7-3',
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
              id: 'chimeric-winged-lion',
              name: 'Chimeric Winged Lion',
              level: 95,
              hp: 4704138,
              baseRes: { ...DEFAULT_RES, Electro: 50, Anemo: 50 },
              shieldType: 'Electro',
              shieldUnits: 12,
              weaknessNote: '12U Electro ward; Stellar reactions stun (-20% Elec/Anemo, -60% other).',
              wave: 1,
              count: 1,
              movementTraits: ['Aggressive', 'Airborne'],
            },
          ],
          mechanics: {
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Aggressive', 'Airborne'],
            shieldType: 'Electro',
            shieldUnits: 12,
            recommendedElements: ['Cryo', 'Pyro', 'Dendro', 'Electro'],
            description: 'Electro/Anemo boss; disrupt ward with Stellar Glimmer.',
          },
        },
        secondHalf: {
          enemies: [
            {
              id: 'watcher-fallen-vigil',
              name: 'Watcher: Fallen Vigil',
              level: 95,
              hp: 5178868,
              baseRes: { ...DEFAULT_RES },
              weaknessNote: 'Hit 2 distinct PECH elements to spawn 6.67% HP stars (345,258 each).',
              wave: 1,
              count: 1,
              movementTraits: ['Stationary', 'Aggressive'],
            },
          ],
          mechanics: {
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Stationary', 'Aggressive'],
            recommendedElements: ['Anemo', 'Pyro', 'Hydro', 'Electro', 'Cryo'],
            description: 'Dual-element recording check; break stars before nuke.',
          },
        },
      },
      {
        chamber: 2,
        firstHalf: {
          enemies: [
            {
              id: 'immortal-construct',
              name: 'Immortal Construct',
              level: 98,
              hp: 7583462,
              baseRes: { ...DEFAULT_RES, Pyro: 50 },
              weaknessNote: 'Stellar Glimmer halts Lifeflare heal and breaks 9-layer ward.',
              wave: 1,
              count: 1,
              movementTraits: ['Stationary', 'Aggressive'],
            },
          ],
          mechanics: {
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Stationary', 'Aggressive'],
            recommendedElements: ['Cryo', 'Electro', 'Anemo', 'Hydro'],
            prohibitedElements: ['Pyro'],
            description: '50% Pyro RES; suppress Lifeflare ward with Stellar reactions.',
          },
        },
        secondHalf: {
          enemies: [
            {
              id: 'battle-hardened-glacial-wolf',
              name: 'Battle-Hardened Glacial Wolf',
              level: 98,
              hp: 5279068,
              baseRes: { ...DEFAULT_RES, Anemo: 50 },
              shieldType: 'Cryo',
              shieldUnits: 12,
              weaknessNote: 'Pyro/Electro Swirl breaks 12U Cryo spirit ward.',
              wave: 1,
              count: 1,
              movementTraits: ['Aggressive', 'Teleporting'],
            },
          ],
          mechanics: {
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Aggressive', 'Teleporting'],
            shieldType: 'Cryo',
            shieldUnits: 12,
            recommendedElements: ['Pyro', 'Electro', 'Anemo'],
            description: '50% Anemo RES wolf; break Cryo ward via Pyro/Electro Swirl.',
          },
        },
      },
      {
        chamber: 3,
        firstHalf: {
          enemies: [
            {
              id: 'battle-hardened-chimeric-volkodlak-archer',
              name: 'Battle-Hardened Chimeric Volkodlak Archer',
              level: 100,
              hp: 6757637,
              baseRes: { ...DEFAULT_RES, Pyro: -20, Cryo: 40, Geo: 40, Dendro: 40 },
              weaknessNote: 'Pyro -20% RES; break Hindering Roots with Stellar reactions.',
              wave: 1,
              count: 1,
              movementTraits: ['Burrowing', 'Aggressive'],
            },
          ],
          mechanics: {
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Burrowing', 'Aggressive'],
            recommendedElements: ['Pyro', 'Electro', 'Anemo'],
            description: '40% Cryo/Geo/Dendro RES; disrupt roots with Stellar procs.',
          },
        },
        secondHalf: {
          enemies: [
            {
              id: 'primo-geovishap-cryo',
              name: 'Primo Geovishap (Cryo)',
              level: 100,
              hp: 5239030,
              baseRes: { ...DEFAULT_RES, Geo: 50, Cryo: 30, Physical: 30 },
              weaknessNote: 'Reflect Primordial Shower with Cryo/Geo shield for -50% RES.',
              wave: 1,
              count: 1,
              movementTraits: ['Aggressive', 'Burrowing'],
            },
          ],
          mechanics: {
            targetProfile: 'Single-Target',
            waveCount: 1,
            movementTraits: ['Aggressive', 'Burrowing'],
            recommendedElements: ['Pyro', 'Electro', 'Anemo', 'Hydro'],
            description: 'Cryo-infused Primo Geovishap; counter breath with shield.',
          },
        },
      },
    ],
  };
}
