import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';

// We need to re-import cache fresh for each test to reset module state
// Use dynamic import with cache busting via vi.resetModules

describe('Cache — unit tests', () => {
  it('returns undefined for missing key', async () => {
    const { get } = await import('@/lib/cache');
    expect(get('nonexistent')).toBeUndefined();
  });

  it('returns stored value immediately after set', async () => {
    const { get, set } = await import('@/lib/cache');
    set('test:key', { foo: 'bar' });
    expect(get('test:key')).toEqual({ foo: 'bar' });
  });

  it('returns undefined after TTL expires', async () => {
    const { get, set } = await import('@/lib/cache');
    set('test:ttl', 'value', 1); // 1ms TTL
    await new Promise(r => setTimeout(r, 10));
    expect(get('test:ttl')).toBeUndefined();
  });

  it('overwrites existing value with same key', async () => {
    const { get, set } = await import('@/lib/cache');
    set('test:overwrite', 'first');
    set('test:overwrite', 'second');
    expect(get('test:overwrite')).toBe('second');
  });

  it('stores different types correctly', async () => {
    const { get, set } = await import('@/lib/cache');
    set('test:number', 42);
    set('test:array', [1, 2, 3]);
    set('test:bigint-str', '1000000');
    expect(get<number>('test:number')).toBe(42);
    expect(get<number[]>('test:array')).toEqual([1, 2, 3]);
    expect(get<string>('test:bigint-str')).toBe('1000000');
  });
});

// ── Property 4: Cache Idempotence ─────────────────────────────────────────────

describe('Property 4: Cache Idempotence', () => {
  it('second get within TTL returns same value as first', async () => {
    const { get, set } = await import('@/lib/cache');
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        fc.jsonValue(),
        (key, value) => {
          const cacheKey = `prop:${key}`;
          set(cacheKey, value, 60_000);
          const first = get(cacheKey);
          const second = get(cacheKey);
          return JSON.stringify(first) === JSON.stringify(second);
        }
      )
    );
  });
});
