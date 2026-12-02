import { describe, expect, it } from 'vitest';
import { BoundedLruCache, canonicalDigest } from './bounded-cache';

describe('BoundedLruCache', () => {
  it('enforces maxEntries capacity and evicts least-recently-used keys', () => {
    const cache = new BoundedLruCache<string, number>(3);

    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect(cache.size).toBe(3);

    // Accessing 'a' refreshes its recency, making 'b' the least recently used.
    expect(cache.get('a')).toBe(1);

    cache.set('d', 4);
    expect(cache.size).toBe(3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
    expect(cache.get('d')).toBe(4);
  });

  it('overwrites existing keys cleanly without growing past capacity', () => {
    const cache = new BoundedLruCache<string, number>(2);
    cache.set('x', 10);
    cache.set('y', 20);
    cache.set('x', 99);

    expect(cache.size).toBe(2);
    expect(cache.get('x')).toBe(99);

    cache.set('z', 30);
    expect(cache.get('y')).toBeUndefined();
    expect(cache.get('x')).toBe(99);
    expect(cache.get('z')).toBe(30);

    cache.clear();
    expect(cache.size).toBe(0);
  });

  it('rejects invalid capacities', () => {
    expect(() => new BoundedLruCache(0)).toThrow(RangeError);
    expect(() => new BoundedLruCache(-2)).toThrow(RangeError);
    expect(() => new BoundedLruCache(Number.NaN)).toThrow(RangeError);
  });

  it('produces deterministic canonical digests independent of property order and undefined fields', () => {
    const a = {
      z: [1, { b: 2, a: undefined, c: true }],
      a: { y: 'ok', x: null },
    };
    const b = {
      a: { x: null, y: 'ok', omitted: undefined },
      z: [1, { c: true, b: 2 }],
    };

    expect(canonicalDigest(a)).toBe(canonicalDigest(b));
    expect(canonicalDigest({ z: [2, 1] })).not.toBe(canonicalDigest({ z: [1, 2] }));
    expect(canonicalDigest([undefined])).toBe('[null]');
    expect(canonicalDigest([undefined])).not.toBe(canonicalDigest([]));
  });
});
