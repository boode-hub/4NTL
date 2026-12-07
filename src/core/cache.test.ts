import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../../tests/helpers';
import { TtlCache } from './cache';

function setup(options: { maxEntries?: number; pruneEvery?: number } = {}) {
  const store = new MemoryStore();
  let now = 1_000;
  const cache = new TtlCache<string>(store, {
    prefix: 'c:',
    maxEntries: options.maxEntries ?? 10,
    pruneEvery: options.pruneEvery ?? 1,
    now: () => now,
  });
  return {
    store,
    cache,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('TtlCache', () => {
  it('returns stored values with their timestamp until they expire', async () => {
    const { cache, advance } = setup();
    await cache.set('k', 'v', 100);
    expect(await cache.get('k')).toEqual({ value: 'v', storedAt: 1_000 });
    advance(99);
    expect(await cache.get('k')).toBeDefined();
    advance(1);
    expect(await cache.get('k')).toBeUndefined();
  });

  it('when the store is full, makes room (expired, then older entries) instead of failing from then on', async () => {
    const { cache, store, advance } = setup({ maxEntries: 100, pruneEvery: 100 });
    const set = store.set.bind(store);
    // A store that holds 4 entries, like storage.session's 10 MB.
    store.set = (items) =>
      store.data.size >= 4 && !Object.keys(items).every((key) => store.data.has(key))
        ? Promise.reject(new Error('QUOTA_BYTES quota exceeded'))
        : set(items);
    for (const key of ['a', 'b', 'c', 'd']) {
      await cache.set(key, 'v', key === 'a' ? 10 : 1_000);
      advance(1);
    }
    advance(10); // 'a' expires
    await cache.set('e', 'v', 1_000);
    expect([...store.data.keys()].sort()).toEqual(['c:c', 'c:d', 'c:e']);
    await cache.set('f', 'v', 1_000);
    expect(await cache.get('f')).toBeDefined();
  });

  it('deletes expired entries when read', async () => {
    const { cache, store, advance } = setup();
    await cache.set('k', 'v', 10);
    advance(10);
    await cache.get('k');
    expect(store.data.has('c:k')).toBe(false);
  });

  it('does not store anything when the TTL is zero (caching disabled)', async () => {
    const { cache, store } = setup();
    await cache.set('k', 'v', 0);
    expect(store.data.size).toBe(0);
  });

  it('ignores malformed entries', async () => {
    const { cache, store } = setup();
    await store.set({ 'c:bad': 'not an entry', 'c:worse': { value: 1 } });
    expect(await cache.get('bad')).toBeUndefined();
    expect(await cache.get('worse')).toBeUndefined();
  });

  it('evicts the oldest entries beyond maxEntries', async () => {
    const { cache, advance } = setup({ maxEntries: 2 });
    await cache.set('a', '1', 1_000);
    advance(1);
    await cache.set('b', '2', 1_000);
    advance(1);
    await cache.set('c', '3', 1_000);
    expect(await cache.get('a')).toBeUndefined();
    expect(await cache.get('b')).toBeDefined();
    expect(await cache.get('c')).toBeDefined();
  });

  it('sweeps expired entries during pruning', async () => {
    const { cache, store, advance } = setup({ pruneEvery: 2 });
    await cache.set('old', 'x', 5); // first write prunes (nothing to do)
    advance(10);
    await cache.set('new1', 'y', 1_000);
    expect(store.data.has('c:old')).toBe(true); // not yet: prunes every 2nd write
    await cache.set('new2', 'z', 1_000);
    expect(store.data.has('c:old')).toBe(false);
  });

  it('clear() only removes its own namespace', async () => {
    const { cache, store } = setup();
    await store.set({ 'settings.v1': { keep: true } });
    await cache.set('a', '1', 1_000);
    await cache.clear();
    expect([...store.data.keys()]).toEqual(['settings.v1']);
    await cache.clear(); // no-op when empty
  });
});

describe('removeWhere', () => {
  it('drops only the matching entries', async () => {
    const store = new MemoryStore();
    const cache = new TtlCache<string>(store, { prefix: 'c:', maxEntries: 10 });
    await cache.set('library|process:a.exe', 'x', 60_000);
    await cache.set('virustotal|ipv4:8.8.8.8', 'y', 60_000);
    await cache.removeWhere((key) => key.startsWith('library|'));
    expect(await cache.get('library|process:a.exe')).toBeUndefined();
    expect((await cache.get('virustotal|ipv4:8.8.8.8'))?.value).toBe('y');
  });
});
