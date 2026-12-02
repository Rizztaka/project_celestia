/**
 * Bounded LRU cache backed by ES Map insertion order.
 * Entries are refreshed on `get` and the oldest entry is evicted once capacity is exceeded.
 */
export class BoundedLruCache<K, V> {
  private readonly maxEntries: number;
  private readonly cache = new Map<K, V>();

  constructor(maxEntries: number) {
    if (!Number.isFinite(maxEntries) || maxEntries < 1) {
      throw new RangeError(`BoundedLruCache maxEntries must be >= 1, received ${maxEntries}`);
    }
    this.maxEntries = Math.floor(maxEntries);
  }

  get size(): number {
    return this.cache.size;
  }

  get(key: K): V | undefined {
    if (!this.cache.has(key)) {
      return undefined;
    }
    const value = this.cache.get(key) as V;
    // Refresh recency while leaving key/value untouched.
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value as K;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
  }

  clear(): void {
    this.cache.clear();
  }
}

function appendCanonicalValue(value: unknown, parts: string[]): void {
  if (value === null || typeof value !== 'object') {
    parts.push(JSON.stringify(value) ?? 'null');
    return;
  }
  if (Array.isArray(value)) {
    parts.push('[');
    for (let i = 0; i < value.length; i++) {
      if (i > 0) parts.push(',');
      appendCanonicalValue(value[i], parts);
    }
    parts.push(']');
    return;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  parts.push('{');
  let wrote = false;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const entry = record[key];
    if (entry === undefined) continue;
    if (wrote) parts.push(',');
    parts.push(JSON.stringify(key), ':');
    appendCanonicalValue(entry, parts);
    wrote = true;
  }
  parts.push('}');
}

/**
 * Serializes nested plain JSON-like values into a canonical string digest
 * without allocating cloned intermediate objects or arrays.
 */
export function canonicalDigest(value: unknown): string {
  const parts: string[] = [];
  appendCanonicalValue(value, parts);
  return parts.join('');
}

