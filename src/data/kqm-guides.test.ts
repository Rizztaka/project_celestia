import { describe, it, expect } from 'vitest';
import { CANONICAL_CHARACTER_IDS } from './character-ids';
import { KQM_GUIDES, type KqmGuideKind } from './kqm-guides';

const EXPECTED_IDS = Array.from(CANONICAL_CHARACTER_IDS)
  .filter((id) => id !== 'Traveler')
  .sort((a, b) => a.localeCompare(b));

const VALID_KINDS = new Set<KqmGuideKind>([
  'quick_guide',
  'extended_guide',
  'tcl',
  'directory_fallback',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

describe('KQM_GUIDES registry', () => {
  it('covers all 131 non-alias canonical character IDs with zero unknown keys', () => {
    expect(EXPECTED_IDS).toHaveLength(131);

    const actualIds = Object.keys(KQM_GUIDES).sort((a, b) => a.localeCompare(b));
    expect(actualIds).toHaveLength(131);
    expect(actualIds).toEqual(EXPECTED_IDS);
    expect(KQM_GUIDES['Traveler']).toBeUndefined();

    // Ensure all 7 Traveler element forms are individually registered
    for (const elem of ['Anemo', 'Geo', 'Electro', 'Dendro', 'Hydro', 'Pyro', 'Cryo']) {
      expect(KQM_GUIDES[`Traveler${elem}`]).toBeDefined();
    }
  });

  it('enforces valid HTTPS keqingmains.com origin, kind/status invariants, and ISO verifiedAt dates', () => {
    for (const [id, entry] of Object.entries(KQM_GUIDES)) {
      expect(entry.url.startsWith('https://keqingmains.com/'), `${id} must use https://keqingmains.com/`).toBe(true);
      const parsed = new URL(entry.url);
      expect(parsed.protocol, `${id} protocol`).toBe('https:');
      expect(parsed.origin, `${id} origin`).toBe('https://keqingmains.com');

      expect(VALID_KINDS.has(entry.kind), `${id} invalid kind ${entry.kind}`).toBe(true);
      expect(entry.label.trim().length, `${id} empty label`).toBeGreaterThan(0);
      expect(ISO_DATE_RE.test(entry.verifiedAt), `${id} invalid verifiedAt ${entry.verifiedAt}`).toBe(true);

      const dateObj = new Date(`${entry.verifiedAt}T00:00:00Z`);
      expect(Number.isNaN(dateObj.getTime()), `${id} unparseable verifiedAt`).toBe(false);

      if (entry.kind === 'directory_fallback') {
        expect(entry.status, `${id} directory fallback must be unavailable`).toBe('unavailable');
        expect(entry.url, `${id} directory fallback must point to KQM root`).toBe('https://keqingmains.com/');
        expect(entry.lastUpdated, `${id} directory fallback must omit lastUpdated`).toBeUndefined();
      } else {
        expect(entry.status, `${id} guide entry must be verified`).toBe('verified');
        expect(entry.url, `${id} verified guide must not point to root homepage`).not.toBe('https://keqingmains.com/');
      }
    }
  });

  it('tracks expected guide kinds for key extended-wins and v7.3/unreleased-guide fallbacks', () => {
    // Extended guides verified newer than Quick Guides
    expect(KQM_GUIDES.Keqing.kind).toBe('extended_guide');
    expect(KQM_GUIDES.Navia.kind).toBe('extended_guide');
    expect(KQM_GUIDES.Lisa.kind).toBe('extended_guide');
    expect(KQM_GUIDES.Xiao.kind).toBe('extended_guide');
    expect(KQM_GUIDES.Fischl.kind).toBe('extended_guide');
    expect(KQM_GUIDES.Kirara.kind).toBe('extended_guide');
    expect(KQM_GUIDES.Tartaglia.kind).toBe('extended_guide');
    expect(KQM_GUIDES.Kaveh.kind).toBe('extended_guide');

    // Quick guides verified newer than older Extended Guides
    expect(KQM_GUIDES.Furina.kind).toBe('quick_guide');
    expect(KQM_GUIDES.SangonomiyaKokomi.kind).toBe('quick_guide');
    expect(KQM_GUIDES.Aloy.kind).toBe('quick_guide');

    // Characters without a live Quick/Extended/TCL page yet fall back honestly
    for (const id of ['Anastasya', 'Danica', 'Mitya', 'Valeriy', 'Vesna', 'TravelerCryo']) {
      expect(KQM_GUIDES[id].kind).toBe('directory_fallback');
      expect(KQM_GUIDES[id].status).toBe('unavailable');
    }
  });
});
