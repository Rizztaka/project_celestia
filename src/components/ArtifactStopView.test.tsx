import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as storage from '../services/storage';
import { ArtifactSlotCard } from './ArtifactSlotCard';

type HookRunner = {
  useState: <T>(initial: T | (() => T)) => [T, (next: T | ((prev: T) => T)) => void];
  useMemo: <T>(factory: () => T, deps?: readonly unknown[]) => T;
  useCallback: <T extends (...args: never[]) => unknown>(fn: T, deps?: readonly unknown[]) => T;
  useRef: <T>(initial: T) => { current: T };
  useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => void;
  useDeferredValue: <T>(value: T) => T;
  useId: () => string;
};

let activeHookRunner: HookRunner | null = null;

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const hooks = {
    useState: (<T,>(initial: T | (() => T)) =>
      activeHookRunner ? activeHookRunner.useState(initial) : actual.useState(initial)) as typeof actual.useState,
    useMemo: (<T,>(factory: () => T, deps?: readonly unknown[]) =>
      activeHookRunner ? activeHookRunner.useMemo(factory, deps) : actual.useMemo(factory, deps as never)) as typeof actual.useMemo,
    useCallback: (<T extends (...args: never[]) => unknown>(fn: T, deps?: readonly unknown[]) =>
      activeHookRunner ? activeHookRunner.useCallback(fn, deps) : actual.useCallback(fn, deps as never)) as typeof actual.useCallback,
    useRef: (<T,>(initial: T) =>
      activeHookRunner ? activeHookRunner.useRef(initial) : actual.useRef(initial)) as typeof actual.useRef,
    useEffect: ((effect: () => void | (() => void), deps?: readonly unknown[]) => {
      if (activeHookRunner) {
        activeHookRunner.useEffect(effect, deps);
        return;
      }
      actual.useEffect(effect, deps);
    }) as typeof actual.useEffect,
    useDeferredValue: (<T,>(value: T) =>
      activeHookRunner ? activeHookRunner.useDeferredValue(value) : actual.useDeferredValue(value)) as typeof actual.useDeferredValue,
    useId: (() =>
      activeHookRunner ? activeHookRunner.useId() : actual.useId()) as typeof actual.useId,
  };
  const actualDefault = (actual as { default?: Record<string, unknown> }).default;
  return {
    ...actual,
    ...hooks,
    default: {
      ...(actualDefault ?? actual),
      ...hooks,
    },
  };
});

import * as React from 'react';
import { ArtifactStopView, EncyclopediaSetCard } from './ArtifactStopView';

function decodeHtmlEntities(html: string): string {
  return html
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function extractElementInnerHtmlByAttr(html: string, attrPattern: RegExp): string[] {
  const results: string[] = [];
  const openTagRe = /<([a-zA-Z0-9-]+)([^>]*)>/g;
  let match: RegExpExecArray | null;

  while ((match = openTagRe.exec(html)) !== null) {
    const tagName = match[1];
    const attrs = match[2];
    if (!attrPattern.test(attrs)) continue;

    let depth = 1;
    const contentStart = openTagRe.lastIndex;
    const tagRe = new RegExp(`<(\\/)?${tagName}\\b([^>]*)>`, 'g');
    tagRe.lastIndex = contentStart;

    let innerMatch: RegExpExecArray | null;
    while ((innerMatch = tagRe.exec(html)) !== null) {
      const isClosing = Boolean(innerMatch[1]);
      const isSelfClosing = innerMatch[2].trimEnd().endsWith('/');
      if (isClosing) {
        depth -= 1;
        if (depth === 0) {
          results.push(html.slice(contentStart, innerMatch.index));
          break;
        }
      } else if (!isSelfClosing) {
        depth += 1;
      }
    }
  }

  return results;
}

function hasNestedButtons(html: string): boolean {
  const tokenRe = /<(\/)?button\b[^>]*>/g;
  let depth = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(html)) !== null) {
    if (match[1]) {
      depth -= 1;
    } else {
      depth += 1;
      if (depth > 1) return true;
    }
  }
  return false;
}

function extractDisclosureAriaControls(html: string): string[] {
  const ids: string[] = [];
  const re = /aria-controls="([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    // Only collect reliability panel controls (exclude tablist panel aria-controls)
    if (!match[1].startsWith('artifact-panel-')) {
      ids.push(match[1]);
    }
  }
  return ids;
}

describe('ArtifactStopView Component (M9 Phase 4 — Slice 3.2)', () => {
  it('renders Sandbox reliability badge and banner by default with no saved artifacts', () => {
    const html = renderToString(<ArtifactStopView />);
    const decoded = decodeHtmlEntities(html);

    expect(decoded).toContain('When Is Artifact Farming No Longer Worth Your Resin?');
    expect(decoded).toContain('Showing baseline 5-piece estimation.');
    expect(decoded).toContain('data-reliability-tone="qualified_info"');
    expect(decoded).toContain('Sandbox');
    expect(decoded).toContain('Not Live-Actionable · Simulation');
    expect(decoded).toContain('aria-label="Artifact Stop Optimizer reliability context"');
    expect(decoded).toContain('Sandbox Simulation');

    // Legacy DataFreshnessBadge is replaced
    expect(decoded).not.toContain('Data Freshness Status:');
  });

  it('links badge and banner disclosure controls to the same mounted closed details panel', () => {
    const html = renderToString(<ArtifactStopView />);
    const controlledIds = extractDisclosureAriaControls(html);

    expect(controlledIds).toHaveLength(2);
    expect(controlledIds[0]).toBe(controlledIds[1]);
    const panelId = controlledIds[0];

    expect(html).toContain(`id="${panelId}"`);

    const panelTag = html.match(new RegExp(`<div[^>]*id="${panelId}"[^>]*>`))?.[0];
    expect(panelTag).toBeDefined();
    expect(panelTag).toContain('hidden=""');
    expect(panelTag).toContain('aria-hidden="true"');

    // Both badge and banner disclosure triggers start collapsed
    const expandedMatches = html.match(/aria-expanded="false"/g) ?? [];
    expect(expandedMatches.length).toBeGreaterThanOrEqual(2);
    expect(html).not.toMatch(/aria-controls="[^"]*"[^>]*aria-expanded="true"/);
  });

  it('includes full legacy provenance metadata and unattested dependency warnings in the mounted details panel', () => {
    const html = renderToString(<ArtifactStopView />);
    const decoded = decodeHtmlEntities(html);

    expect(decoded).toContain('Artifact Stop Optimizer — Reliability Details');
    expect(decoded).toContain('artifact_weights_v7_2');
    expect(decoded).toContain('characters_v7_2_batch7');
    expect(decoded).toContain('Provenance Matched');
    expect(decoded).toContain('Theorycraft Consensus');
    expect(decoded).toContain('2026-12-26');
    expect(decoded).toContain('statWeights, substatRollValues, mainStatTargets, setEffects');
    expect(decoded).toContain(
      'Version 7.3 substat roll tiers, marginal roll value weights, and 2pc/4pc combat set effect modifiers',
    );
    expect(html).toContain('href="https://keqingmains.com/"');
    expect(decoded).toContain('DOMAIN_CONSTANTS');
    expect(decoded).toContain('DOMAIN_PAIRS_REGISTRY');
    expect(decoded).toContain('STRONGBOX_SETS_SET');
  });

  it('maintains valid disclosure structure with zero nested buttons or interactive controls inside status/alert regions', () => {
    const html = renderToString(<ArtifactStopView />);

    expect(hasNestedButtons(html)).toBe(false);

    const reliabilityContainers = extractElementInnerHtmlByAttr(
      html,
      /\bdata-reliability-container="(?:status|alert)"/,
    );
    for (const containerHtml of reliabilityContainers) {
      const statusRegions = extractElementInnerHtmlByAttr(containerHtml, /\brole="status"/);
      for (const content of statusRegions) {
        expect(content).not.toMatch(/<button\b/i);
      }
      const alertRegions = extractElementInnerHtmlByAttr(containerHtml, /\brole="alert"/);
      for (const content of alertRegions) {
        expect(content).not.toMatch(/<button\b/i);
      }
    }
  });

  it('reframes isolated Total Roll Value as a single-character heuristic and links to Team Artifact Optimizer (M14.5)', () => {
    const html = decodeHtmlEntities(renderToString(<ArtifactStopView evaluatedAt="2026-11-24" />));
    expect(html).toContain('Single-Character Stat Heuristic (uRV)');
    expect(html).toContain('Open 4-Char Team Optimizer');
  });

  it('renders EncyclopediaSetCard icons with explicit dimensions, lazy loading, and async decoding', () => {
    const sampleSet = {
      id: '15049',
      name: 'Epochal Advent',
      minRarity: 4,
      maxRarity: 5,
      icon: 'https://enka.network/ui/UI_RelicIcon_15049_4.png',
      effect2Pc: 'ATK +18%.',
      effect4Pc: 'Sample 4pc bonus.',
      isCombatSet: true,
      pieces: {
        flower: {
          name: 'Blossom of Grace',
          icon: 'https://enka.network/ui/UI_RelicIcon_15049_4.png',
          description: 'Sample lore.',
        },
      },
    };
    const html = renderToString(
      <EncyclopediaSetCard
        set={sampleSet}
        isExpanded={true}
        recommenders={[
          {
            id: 'Anastasya',
            name: 'Anastasya',
            element: 'Cryo',
            weapon: 'Bow',
            rarity: 5,
            icon: 'https://enka.network/ui/UI_AvatarIcon_Anastasya.png',
            roles: ['On-Field DPS'],
          } as never,
        ]}
        onToggleExpand={() => {}}
        onSelectCharacter={() => {}}
      />,
    );

    const imgTags = html.match(/<img\b[^>]*>/g) ?? [];
    expect(imgTags).toHaveLength(3);
    for (const tag of imgTags) {
      expect(tag).toContain('loading="lazy"');
      expect(tag).toContain('decoding="async"');
      expect(tag).toMatch(/\bwidth="\d+"/);
      expect(tag).toMatch(/\bheight="\d+"/);
    }
  });

  describe('M11.4 Render & Memoization Stability', () => {
    afterEach(() => {
      activeHookRunner = null;
      vi.restoreAllMocks();
    });

    it('wraps ArtifactSlotCard and EncyclopediaSetCard in React.memo and skips re-reading getSavedArtifacts on slider/disclosure updates', () => {
      expect((ArtifactSlotCard as unknown as { $$typeof?: symbol }).$$typeof).toBe(
        Symbol.for('react.memo'),
      );
      expect((EncyclopediaSetCard as unknown as { $$typeof?: symbol }).$$typeof).toBe(
        Symbol.for('react.memo'),
      );

      const getSavedArtifactsSpy = vi.spyOn(storage, 'getSavedArtifacts').mockReturnValue([]);

      const stateSlots: unknown[] = [];
      const memoSlots: Array<{ deps?: readonly unknown[]; value: unknown }> = [];
      const refSlots: Array<{ current: unknown }> = [];
      let stateIdx = 0;
      let memoIdx = 0;
      let refIdx = 0;
      const setters: {
        slider: ((v: number) => void) | null;
        disclosure: ((fn: (prev: boolean) => boolean) => void) | null;
      } = { slider: null, disclosure: null };

      activeHookRunner = {
        useState: (<T,>(initial: T | (() => T)) => {
          const i = stateIdx++;
          if (!(i in stateSlots)) {
            stateSlots[i] = typeof initial === 'function' ? (initial as () => T)() : initial;
          }
          const setter = (next: T | ((prev: T) => T)) => {
            stateSlots[i] =
              typeof next === 'function' ? (next as (prev: T) => T)(stateSlots[i] as T) : next;
          };
          if (initial === 65) setters.slider = setter as unknown as (v: number) => void;
          if (i === 5) {
            setters.disclosure = setter as unknown as (fn: (prev: boolean) => boolean) => void;
          }
          return [stateSlots[i] as T, setter];
        }) as HookRunner['useState'],
        useMemo: (<T,>(factory: () => T, deps?: readonly unknown[]) => {
          const i = memoIdx++;
          const prev = memoSlots[i];
          const same =
            prev &&
            prev.deps &&
            deps &&
            prev.deps.length === deps.length &&
            prev.deps.every((d, k) => Object.is(d, deps[k]));
          if (!same) {
            memoSlots[i] = { deps, value: factory() };
          }
          return memoSlots[i].value as T;
        }) as HookRunner['useMemo'],
        useCallback: (<T extends (...args: never[]) => unknown>(fn: T) => fn) as HookRunner['useCallback'],
        useRef: (<T,>(initial: T) => {
          const i = refIdx++;
          if (!(i in refSlots)) refSlots[i] = { current: initial };
          return refSlots[i] as { current: T };
        }) as HookRunner['useRef'],
        useEffect: () => {},
        useDeferredValue: <T,>(v: T) => v,
        useId: () => 'm11-test-id',
      };

      const renderPass = () => {
        stateIdx = 0;
        memoIdx = 0;
        refIdx = 0;
        (ArtifactStopView as unknown as (p: Record<string, unknown>) => React.ReactNode)({});
      };

      renderPass();
      expect(getSavedArtifactsSpy).toHaveBeenCalledTimes(1);

      // Update critRate slider and toggle disclosure panel multiple times
      setters.slider?.(72.5);
      renderPass();
      setters.slider?.(80.1);
      renderPass();
      setters.disclosure?.((p) => !p);
      renderPass();

      expect(getSavedArtifactsSpy).toHaveBeenCalledTimes(1);
    });
  });
});
