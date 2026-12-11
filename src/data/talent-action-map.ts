import type { Element, RotationActionType } from '../types/genshin';
import type { EffectConfidence } from '../types/team-optimizer';
import { getCharacterCoreById } from './characters-core';
import { getTalentScaling, type TalentScalingData } from './talent-scaling';

export type HitScalingStat = 'atk' | 'hp' | 'def' | 'eleMas';

export interface ActionHitSpec {
  id: string;
  label: string;
  attackType: 'normal' | 'charged' | 'plunge' | 'skill' | 'burst';
  scalingStat: HitScalingStat;
  multiplier: number;
  hitsPerRotation: number;
  element: Element | 'Physical';
  canReact: boolean;
  reactionShare: number;
  snapshots: boolean;
  relativeTimeStartRatio: number;
  relativeTimeEndRatio: number;
  confidence: EffectConfidence;
}

interface CuratedHitDefinition {
  id: string;
  label: string;
  talentSlot: 'normal' | 'skill' | 'burst';
  paramKey: string;
  attackType: ActionHitSpec['attackType'];
  scalingStat: HitScalingStat;
  hitsPerRotation: number;
  useCharacterElement?: boolean;
  elementOverride?: Element | 'Physical';
  canReact: boolean;
  reactionShare: number;
  snapshots: boolean;
  relativeTimeStartRatio: number;
  relativeTimeEndRatio: number;
  confidence?: EffectConfidence;
}

const CURATED_CHARACTER_HITS: Record<string, CuratedHitDefinition[]> = {
  Xiangling: [
    {
      id: 'xiangling_pyronado_swing',
      label: 'Pyronado Swing',
      talentSlot: 'burst',
      paramKey: 'param4',
      attackType: 'burst',
      scalingStat: 'atk',
      hitsPerRotation: 12,
      canReact: true,
      reactionShare: 0.85,
      snapshots: true,
      relativeTimeStartRatio: 0.35,
      relativeTimeEndRatio: 1.0,
      confidence: 'verified_data',
    },
    {
      id: 'xiangling_guoba',
      label: 'Guoba Flame',
      talentSlot: 'skill',
      paramKey: 'param1',
      attackType: 'skill',
      scalingStat: 'atk',
      hitsPerRotation: 4,
      canReact: true,
      reactionShare: 0.5,
      snapshots: true,
      relativeTimeStartRatio: 0.4,
      relativeTimeEndRatio: 0.75,
      confidence: 'verified_data',
    },
  ],
  Bennett: [
    {
      id: 'bennett_passion_overload',
      label: 'Passion Overload Tap',
      talentSlot: 'skill',
      paramKey: 'param1',
      attackType: 'skill',
      scalingStat: 'atk',
      hitsPerRotation: 2,
      canReact: true,
      reactionShare: 0.5,
      snapshots: false,
      relativeTimeStartRatio: 0.25,
      relativeTimeEndRatio: 0.35,
      confidence: 'verified_data',
    },
    {
      id: 'bennett_fantastic_voyage',
      label: 'Fantastic Voyage',
      talentSlot: 'burst',
      paramKey: 'param1',
      attackType: 'burst',
      scalingStat: 'atk',
      hitsPerRotation: 1,
      canReact: true,
      reactionShare: 1.0,
      snapshots: false,
      relativeTimeStartRatio: 0.2,
      relativeTimeEndRatio: 0.28,
      confidence: 'verified_data',
    },
  ],
  Xingqiu: [
    {
      id: 'xingqiu_rainsword',
      label: 'Guhua Raincutter Sword',
      talentSlot: 'burst',
      paramKey: 'param1',
      attackType: 'burst',
      scalingStat: 'atk',
      hitsPerRotation: 36,
      canReact: false,
      reactionShare: 0,
      snapshots: false,
      relativeTimeStartRatio: 0.15,
      relativeTimeEndRatio: 0.95,
      confidence: 'verified_data',
    },
    {
      id: 'xingqiu_skill',
      label: 'Fatal Rainscreen',
      talentSlot: 'skill',
      paramKey: 'param1',
      attackType: 'skill',
      scalingStat: 'atk',
      hitsPerRotation: 2,
      canReact: false,
      reactionShare: 0,
      snapshots: false,
      relativeTimeStartRatio: 0.15,
      relativeTimeEndRatio: 0.25,
      confidence: 'verified_data',
    },
  ],
  Yelan: [
    {
      id: 'yelan_exquisite_throw',
      label: 'Exquisite Throw',
      talentSlot: 'burst',
      paramKey: 'param2',
      attackType: 'burst',
      scalingStat: 'hp',
      hitsPerRotation: 30,
      canReact: false,
      reactionShare: 0,
      snapshots: false,
      relativeTimeStartRatio: 0.15,
      relativeTimeEndRatio: 0.95,
      confidence: 'verified_data',
    },
    {
      id: 'yelan_skill',
      label: 'Lingering Lifeline',
      talentSlot: 'skill',
      paramKey: 'param1',
      attackType: 'skill',
      scalingStat: 'hp',
      hitsPerRotation: 1,
      canReact: true,
      reactionShare: 0.5,
      snapshots: false,
      relativeTimeStartRatio: 0.15,
      relativeTimeEndRatio: 0.22,
      confidence: 'verified_data',
    },
  ],
  Furina: [
    {
      id: 'furina_salon_solitaire',
      label: 'Salon Solitaire Combined Ticks',
      talentSlot: 'skill',
      paramKey: 'param2',
      attackType: 'skill',
      scalingStat: 'hp',
      hitsPerRotation: 24,
      canReact: false,
      reactionShare: 0,
      snapshots: false,
      relativeTimeStartRatio: 0.05,
      relativeTimeEndRatio: 0.98,
      confidence: 'verified_data',
    },
  ],
  HuTao: [
    {
      id: 'hutao_charged',
      label: 'Blood Blossom + Charged Attack',
      talentSlot: 'normal',
      paramKey: 'param7',
      attackType: 'charged',
      scalingStat: 'atk',
      hitsPerRotation: 9,
      canReact: true,
      reactionShare: 0.95,
      snapshots: false,
      relativeTimeStartRatio: 0.45,
      relativeTimeEndRatio: 0.95,
      confidence: 'verified_data',
    },
    {
      id: 'hutao_burst',
      label: 'Spirit Soother',
      talentSlot: 'burst',
      paramKey: 'param2',
      attackType: 'burst',
      scalingStat: 'atk',
      hitsPerRotation: 1,
      canReact: true,
      reactionShare: 1.0,
      snapshots: false,
      relativeTimeStartRatio: 0.9,
      relativeTimeEndRatio: 0.98,
      confidence: 'verified_data',
    },
  ],
  Neuvillette: [
    {
      id: 'neuvillette_equitable_judgment',
      label: 'Equitable Judgment Tick',
      talentSlot: 'normal',
      paramKey: 'param5',
      attackType: 'charged',
      scalingStat: 'hp',
      hitsPerRotation: 24,
      canReact: false,
      reactionShare: 0,
      snapshots: false,
      relativeTimeStartRatio: 0.4,
      relativeTimeEndRatio: 0.95,
      confidence: 'verified_data',
    },
  ],
  Nahida: [
    {
      id: 'nahida_tri_karma',
      label: 'Tri-Karma Purification',
      talentSlot: 'skill',
      paramKey: 'param3',
      attackType: 'skill',
      scalingStat: 'atk',
      hitsPerRotation: 7,
      canReact: true,
      reactionShare: 0.8,
      snapshots: false,
      relativeTimeStartRatio: 0.1,
      relativeTimeEndRatio: 0.95,
      confidence: 'verified_data',
    },
  ],
  RaidenShogun: [
    {
      id: 'raiden_musou_shinsetsu',
      label: 'Musou Shinsetsu Initial Slash',
      talentSlot: 'burst',
      paramKey: 'param1',
      attackType: 'burst',
      scalingStat: 'atk',
      hitsPerRotation: 1,
      canReact: false,
      reactionShare: 0,
      snapshots: false,
      relativeTimeStartRatio: 0.5,
      relativeTimeEndRatio: 0.58,
      confidence: 'verified_data',
    },
    {
      id: 'raiden_musou_isshin_combo',
      label: 'Musou Isshin Combo Hits',
      talentSlot: 'burst',
      paramKey: 'param4',
      attackType: 'burst',
      scalingStat: 'atk',
      hitsPerRotation: 12,
      canReact: false,
      reactionShare: 0,
      snapshots: false,
      relativeTimeStartRatio: 0.58,
      relativeTimeEndRatio: 0.98,
      confidence: 'verified_data',
    },
  ],
  Mavuika: [
    {
      id: 'mavuika_sunfell_slice',
      label: 'Hour of Burning Skies Initial',
      talentSlot: 'burst',
      paramKey: 'param1',
      attackType: 'burst',
      scalingStat: 'atk',
      hitsPerRotation: 1,
      canReact: true,
      reactionShare: 1.0,
      snapshots: false,
      relativeTimeStartRatio: 0.45,
      relativeTimeEndRatio: 0.55,
      confidence: 'verified_data',
    },
    {
      id: 'mavuika_flamestrider_ca',
      label: 'Flamestrider Charged Slashes',
      talentSlot: 'burst',
      paramKey: 'param3',
      attackType: 'charged',
      scalingStat: 'atk',
      hitsPerRotation: 8,
      canReact: true,
      reactionShare: 0.5,
      snapshots: false,
      relativeTimeStartRatio: 0.55,
      relativeTimeEndRatio: 0.98,
      confidence: 'verified_data',
    },
  ],
  Nefer: [
    {
      id: 'nefer_shadow_dance_ca',
      label: 'Shadow Dance Enhanced CA',
      talentSlot: 'normal',
      paramKey: 'param5',
      attackType: 'charged',
      scalingStat: 'atk',
      hitsPerRotation: 6,
      canReact: true,
      reactionShare: 0.75,
      snapshots: false,
      relativeTimeStartRatio: 0.45,
      relativeTimeEndRatio: 0.98,
      confidence: 'community_reference',
    },
  ],
  KaedeharaKazuha: [
    {
      id: 'kazuha_chihayaburu',
      label: 'Chihayaburu + Plunge',
      talentSlot: 'skill',
      paramKey: 'param3',
      attackType: 'skill',
      scalingStat: 'atk',
      hitsPerRotation: 2,
      canReact: true,
      reactionShare: 1.0,
      snapshots: false,
      relativeTimeStartRatio: 0.25,
      relativeTimeEndRatio: 0.4,
      confidence: 'verified_data',
    },
  ],
  Fischl: [
    {
      id: 'fischl_oz_hits',
      label: 'Oz Coordinated Strikes',
      talentSlot: 'skill',
      paramKey: 'param1',
      attackType: 'skill',
      scalingStat: 'atk',
      hitsPerRotation: 12,
      canReact: true,
      reactionShare: 0.6,
      snapshots: true,
      relativeTimeStartRatio: 0.15,
      relativeTimeEndRatio: 0.85,
      confidence: 'verified_data',
    },
  ],
};

function readParamMultiplier(
  scaling: TalentScalingData | undefined,
  slot: 'normal' | 'skill' | 'burst',
  paramKey: string,
  level: number,
): number | null {
  const block = scaling?.[slot];
  const arr = block?.parameters?.[paramKey];
  if (!Array.isArray(arr) || arr.length === 0) return null;
  const idx = Math.max(0, Math.min(arr.length - 1, Math.floor(level) - 1));
  const val = arr[idx];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export async function resolveCharacterActionScalings(
  characterId: string,
  talents: { auto: number; skill: number; burst: number },
  _actionTypes?: RotationActionType[],
): Promise<ActionHitSpec[]> {
  const char = getCharacterCoreById(characterId);
  const element: Element = char?.element ?? 'Pyro';
  const scaling = await getTalentScaling(characterId);
  const curated = CURATED_CHARACTER_HITS[char?.id ?? characterId];

  if (curated && curated.length > 0) {
    return curated.map((def) => {
      const talentLvl =
        def.talentSlot === 'normal'
          ? talents.auto
          : def.talentSlot === 'skill'
            ? talents.skill
            : talents.burst;
      const mult = readParamMultiplier(scaling, def.talentSlot, def.paramKey, talentLvl) ?? 1.5;
      return {
        id: def.id,
        label: def.label,
        attackType: def.attackType,
        scalingStat: def.scalingStat,
        multiplier: mult,
        hitsPerRotation: def.hitsPerRotation,
        element: def.elementOverride ?? element,
        canReact: def.canReact,
        reactionShare: def.reactionShare,
        snapshots: def.snapshots,
        relativeTimeStartRatio: def.relativeTimeStartRatio,
        relativeTimeEndRatio: def.relativeTimeEndRatio,
        confidence: def.confidence ?? 'verified_data',
      };
    });
  }

  // Honest role-calibrated approximation using actual Lv.1-15 scaling params where available
  const isCarry = char?.roles.includes('On-Field DPS');
  const isSub = char?.roles.includes('Off-Field DPS');
  const skillMult = readParamMultiplier(scaling, 'skill', 'param1', talents.skill) ?? 1.8;
  const burstMult = readParamMultiplier(scaling, 'burst', 'param1', talents.burst) ?? 2.6;
  const normalMult = readParamMultiplier(scaling, 'normal', 'param1', talents.auto) ?? 0.9;

  if (isCarry) {
    return [
      {
        id: `${characterId}_approx_na`,
        label: `${char?.name ?? characterId} Combo Hits (Approx)`,
        attackType: 'normal',
        scalingStat: 'atk',
        multiplier: normalMult,
        hitsPerRotation: 10,
        element,
        canReact: true,
        reactionShare: 0.4,
        snapshots: false,
        relativeTimeStartRatio: 0.45,
        relativeTimeEndRatio: 0.98,
        confidence: 'approximation',
      },
      {
        id: `${characterId}_approx_burst`,
        label: `${char?.name ?? characterId} Skill/Burst (Approx)`,
        attackType: 'burst',
        scalingStat: 'atk',
        multiplier: burstMult,
        hitsPerRotation: 2,
        element,
        canReact: true,
        reactionShare: 0.5,
        snapshots: false,
        relativeTimeStartRatio: 0.4,
        relativeTimeEndRatio: 0.6,
        confidence: 'approximation',
      },
    ];
  }

  return [
    {
      id: `${characterId}_approx_support`,
      label: `${char?.name ?? characterId} Skill/Burst Utility (Approx)`,
      attackType: isSub ? 'skill' : 'burst',
      scalingStat: 'atk',
      multiplier: isSub ? skillMult : burstMult,
      hitsPerRotation: isSub ? 6 : 2,
      element,
      canReact: true,
      reactionShare: 0.3,
      snapshots: false,
      relativeTimeStartRatio: 0.1,
      relativeTimeEndRatio: 0.8,
      confidence: 'approximation',
    },
  ];
}
