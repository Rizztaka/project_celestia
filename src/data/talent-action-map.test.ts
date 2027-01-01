import { describe, it, expect } from 'vitest';
import { CURATED_CHARACTER_HITS, resolveCharacterActionScalings } from './talent-action-map';
import { getTalentScaling } from './talent-scaling';

describe('M13.3 Talent Action Mapping & Lazy Talent Loader', () => {
  it('extracts exact Lv.9/Lv.10 multipliers from lazy talent-scaling JSON for core kits', async () => {
    const xianglingBurst = await resolveCharacterActionScalings('Xiangling', {
      auto: 1,
      skill: 9,
      burst: 10,
    });
    expect(xianglingBurst.some((h) => h.attackType === 'burst' && h.snapshots)).toBe(true);
    const pyronadoTick = xianglingBurst.find((h) => h.id === 'xiangling_pyronado_swing');
    expect(pyronadoTick).toBeDefined();
    expect(pyronadoTick!.multiplier).toBeGreaterThan(1.8);
    expect(pyronadoTick!.confidence).toBe('verified_data');

    const furinaActions = await resolveCharacterActionScalings('Furina', {
      auto: 1,
      skill: 10,
      burst: 10,
    });
    expect(furinaActions.some((h) => h.scalingStat === 'hp' && !h.snapshots)).toBe(true);
    // Regression guard: Salon Solitaire DMG params (param3/4/5) must never revert to skill Duration param2 (30s).
    for (const hit of furinaActions) {
      expect(hit.multiplier).toBeLessThan(0.5);
    }

    const huTaoActions = await resolveCharacterActionScalings('HuTao', { auto: 10, skill: 10, burst: 10 });
    expect(huTaoActions.find((h) => h.id === 'hutao_charged')!.multiplier).toBeCloseTo(2.42565, 3);

    const raidenActions = await resolveCharacterActionScalings('RaidenShogun', { auto: 6, skill: 9, burst: 10 });
    expect(raidenActions.find((h) => h.id === 'raiden_musou_isshin_n1')!.multiplier).toBeCloseTo(0.798, 2);

    const mavuikaActions = await resolveCharacterActionScalings('Mavuika', { auto: 1, skill: 10, burst: 10 });
    expect(mavuikaActions.find((h) => h.id === 'mavuika_flamestrider_ca')!.multiplier).toBeCloseTo(1.955, 2);

    const chascaActions = await resolveCharacterActionScalings('Chasca', { auto: 1, skill: 10, burst: 10 });
    expect(chascaActions.find((h) => h.id === 'chasca_shining_shell')!.multiplier).toBeCloseTo(2.998, 2);
  });

  it('returns explicit Approximation fallback when a kit has no custom hit map', async () => {
    const odetteActions = await resolveCharacterActionScalings('Odette', {
      auto: 9,
      skill: 9,
      burst: 9,
    });
    expect(odetteActions.length).toBeGreaterThan(0);
    expect(odetteActions.every((h) => h.confidence === 'approximation')).toBe(true);
  });

  it('extracts label-verified Lv.10 direct-element multipliers for Phase 7 v7.3 & Cryo Traveler kits', async () => {
    // Anastasya: skill.param1 (Tap Skill DMG), skill.param3 (Palestar Crown Cryo DMG), burst.param1 (To the New World Skill DMG)
    const anastasya = await resolveCharacterActionScalings('Anastasya', { auto: 6, skill: 10, burst: 10 });
    expect(anastasya.map((h) => h.id)).toEqual([
      'anastasya_tap_skill',
      'anastasya_crown_cryo',
      'anastasya_burst_init',
    ]);
    expect(anastasya.find((h) => h.id === 'anastasya_tap_skill')!.multiplier).toBeCloseTo(2.1276, 4);
    expect(anastasya.find((h) => h.id === 'anastasya_crown_cryo')!.multiplier).toBeCloseTo(1.152, 4);
    expect(anastasya.find((h) => h.id === 'anastasya_burst_init')!.multiplier).toBeCloseTo(3.6072, 4);
    expect(anastasya.every((h) => h.element === 'Cryo' && h.confidence === 'community_reference')).toBe(true);

    // Danica: skill.param1/4, burst.param1/3/4 (never CD/duration/shield/ATK bonus rows)
    const danica = await resolveCharacterActionScalings('Danica', { auto: 6, skill: 10, burst: 10 });
    expect(danica.map((h) => h.id)).toEqual([
      'danica_skill_init',
      'danica_anchor_coord',
      'danica_burst_h1',
      'danica_burst_h234',
      'danica_burst_h5',
    ]);
    expect(danica.find((h) => h.id === 'danica_skill_init')!.multiplier).toBeCloseTo(0.769536, 4);
    expect(danica.find((h) => h.id === 'danica_anchor_coord')!.multiplier).toBeCloseTo(0.68544, 4);
    expect(danica.find((h) => h.id === 'danica_burst_h1')!.multiplier).toBeCloseTo(1.346112, 4);
    expect(danica.find((h) => h.id === 'danica_burst_h234')!.multiplier).toBeCloseTo(0.212544, 4);
    expect(danica.find((h) => h.id === 'danica_burst_h5')!.multiplier).toBeCloseTo(1.558656, 4);
    // Regression guard: Danica burst.param7 (Max ATK Bonus 400) and skill.param11 (Duration 25s) must never leak in.
    for (const hit of danica) {
      expect(hit.multiplier).toBeLessThan(5);
      expect(hit.element).toBe('Electro');
    }

    // TravelerCryo: skill.param1/2, burst.param1 (never CD 15s / Duration 12s / Energy 60)
    const tCryo = await resolveCharacterActionScalings('TravelerCryo', { auto: 6, skill: 10, burst: 10 });
    expect(tCryo.map((h) => h.id)).toEqual([
      'traveler_cryo_skill',
      'traveler_cryo_ice_crystal',
      'traveler_cryo_burst_javelin',
    ]);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_skill')!.multiplier).toBeCloseTo(1.65024, 4);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_ice_crystal')!.multiplier).toBeCloseTo(0.385056, 4);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_burst_javelin')!.multiplier).toBeCloseTo(0.992358, 4);
    expect(tCryo.find((h) => h.id === 'traveler_cryo_burst_javelin')!.hitsPerRotation).toBe(3);

    // Nefer: Phase 9 replaced normal.param5 (Slither CA) with skill.param5–param8 (direct ATK+EM Phantasm Performance hits);
    // skill.param9–param11 (Shades Lunar-Bloom reaction DMG) remain intentionally excluded.
    const nefer = await resolveCharacterActionScalings('Nefer', { auto: 6, skill: 10, burst: 10 });
    expect(nefer.map((h) => h.id)).toEqual([
      'nefer_pp_1_atk',
      'nefer_pp_1_em',
      'nefer_pp_2_atk',
      'nefer_pp_2_em',
    ]);
    expect(nefer.find((h) => h.id === 'nefer_pp_1_atk')!.multiplier).toBeCloseTo(0.44352, 4);
    expect(nefer.find((h) => h.id === 'nefer_pp_1_em')!.multiplier).toBeCloseTo(0.88704, 4);
    expect(nefer.find((h) => h.id === 'nefer_pp_2_atk')!.multiplier).toBeCloseTo(0.576576, 4);
    expect(nefer.find((h) => h.id === 'nefer_pp_2_em')!.multiplier).toBeCloseTo(1.153152, 4);
    expect(nefer.filter((h) => h.canReact).map((h) => h.id)).toEqual(['nefer_pp_1_atk', 'nefer_pp_2_atk']);
    expect(nefer.every((h) => h.attackType === 'charged' && h.element === 'Dendro' && h.confidence === 'community_reference')).toBe(true);
  });

  it('verifies all 60 characters / 205 CURATED_CHARACTER_HITS paramKey labels, scaling stats, and Lv.10 ranges', async () => {
    const nonDamageLabelRe =
      /\b(CD|Cooldown|Duration|Energy Cost|Max Stacks|Charges|Stamina Cost|Interval|Trigger Interval|Shield Absorption|Regeneration|Healing|HP Consumption|Bonus Duration|Resonance(?!\s*DMG)|Points|Limit)\b/i;

    const assertScalingStatMatchesLabel = (
      tag: string,
      scalingStat: string,
      paramKey: string,
      label: string,
      rhs: string,
    ) => {
      const mentionsHp = /Max HP/i.test(rhs);
      const mentionsDef = /\bDEF\b/i.test(rhs);
      const mentionsEm = /Elemental Mastery/i.test(rhs);
      const isDualAtkEm = rhs.includes('+') && /ATK/i.test(rhs) && /Elemental Mastery/i.test(rhs);
      const isDualAtkDef = rhs.includes('+') && /ATK/i.test(rhs) && /\bDEF\b/i.test(rhs);

      if (scalingStat === 'hp') expect(mentionsHp, `${tag} expected Max HP in "${label}"`).toBe(true);
      if (scalingStat === 'def') expect(mentionsDef, `${tag} expected DEF in "${label}"`).toBe(true);
      if (scalingStat === 'eleMas') expect(mentionsEm, `${tag} expected EM in "${label}"`).toBe(true);
      if (scalingStat === 'atk' && !isDualAtkEm && !isDualAtkDef) {
        expect(mentionsHp || mentionsDef || mentionsEm, `${tag} expected ATK-scaling label, got "${label}"`).toBe(false);
      }
      if (isDualAtkEm) {
        const atkParam = rhs.match(/\{(param\d+)[^}]*\}\s*ATK/i)?.[1];
        const emParam = rhs.match(/\{(param\d+)[^}]*\}\s*Elemental Mastery/i)?.[1];
        if (scalingStat === 'atk' && atkParam) expect(paramKey).toBe(atkParam);
        if (scalingStat === 'eleMas' && emParam) expect(paramKey).toBe(emParam);
      }
      if (isDualAtkDef) {
        const atkParam = rhs.match(/\{(param\d+)[^}]*\}\s*ATK/i)?.[1];
        const defParam = rhs.match(/\{(param\d+)[^}]*\}\s*DEF/i)?.[1];
        if (scalingStat === 'atk' && atkParam) expect(paramKey).toBe(atkParam);
        if (scalingStat === 'def' && defParam) expect(paramKey).toBe(defParam);
      }
    };

    const assertNormalSlotAttackType = (tag: string, attackType: string, lhs: string) => {
      if (attackType === 'charged') {
        expect(
          /Charged|Prop Arrow|Frostflake|Pyrotechnic|Kesagiri|Wreath Arrow|Clusterbloom/i.test(lhs),
          `${tag} charged label mismatch "${lhs}"`,
        ).toBe(true);
      } else if (attackType === 'plunge') {
        expect(/Plunge/i.test(lhs), `${tag} plunge label mismatch "${lhs}"`).toBe(true);
      } else if (attackType === 'normal') {
        expect(/\d-Hit/i.test(lhs), `${tag} normal label mismatch "${lhs}"`).toBe(true);
      }
    };

    const charEntries = Object.entries(CURATED_CHARACTER_HITS);
    expect(charEntries).toHaveLength(60);

    let totalHits = 0;
    for (const [charId, defs] of charEntries) {
      const scaling = await getTalentScaling(charId);
      expect(scaling, `Missing talent scaling JSON for "${charId}"`).toBeDefined();

      for (const def of defs) {
        totalHits++;
        const tag = `${charId}.${def.id}`;
        const slotData = scaling![def.talentSlot];
        expect(slotData, `${tag} missing slot "${def.talentSlot}"`).toBeDefined();

        const arr = slotData!.parameters[def.paramKey];
        expect(Array.isArray(arr) && arr.length >= 10, `${tag} missing >=10 values for ${def.talentSlot}.${def.paramKey}`).toBe(true);

        const matchingLabels = (slotData!.labels ?? []).filter((lbl) =>
          [...lbl.matchAll(/\{(param\d+)(?::[^}]+)?\}/g)].map((m) => m[1]).includes(def.paramKey),
        );
        expect(matchingLabels, `${tag} (${def.talentSlot}.${def.paramKey}) must map to exactly 1 label row`).toHaveLength(1);

        const [lhs = '', rhs = ''] = matchingLabels[0].split('|');
        expect(nonDamageLabelRe.test(lhs), `${tag} points at non-damage row "${matchingLabels[0]}"`).toBe(false);
        assertScalingStatMatchesLabel(tag, def.scalingStat, def.paramKey, matchingLabels[0], rhs);
        if (def.talentSlot === 'normal') {
          assertNormalSlotAttackType(tag, def.attackType, lhs);
        }

        const lv1 = arr[0];
        const lv10 = arr[9];
        expect(lv1, `${tag} Lv.1 must be > 0`).toBeGreaterThan(0);
        expect(lv10, `${tag} Lv.10 must be >= Lv.1`).toBeGreaterThanOrEqual(lv1);
        // Kinich Scalespiker Cannon legitimately hits 12.37392 (1237.4%); 15.0 catches 15s-400 non-DMG leaks.
        expect(lv10, `${tag} Lv.10 ${lv10} out of sane multiplier range`).toBeLessThanOrEqual(15);
      }
    }
    expect(totalHits).toBe(205);
  });
});
