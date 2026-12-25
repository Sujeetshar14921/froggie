interface CacheEntry<T> {
  value: T;
  storedAt: number;
  expiresAt: number;
}

export interface PersistentCacheOptions {
  storageKey?: string;
  ttlMs: number;
  maxEntries?: number;
}

const inFlightMap = new Map<string, Promise<unknown>>();

/**
 * Deterministic fast hash (FNV-1a 32-bit in base36) for stable cache keys
 * across LaTeX sources, JD strings, and AI requests without sending duplicate hits.
 */
export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Coalesces simultaneous async calls sharing the same `key` into a single Promise
 * so strict-mode double renders or multi-component mounts never hit DB/API twice.
 */
export async function dedupeRequest<T>(
  requestKey: string,
  executor: () => Promise<T>,
): Promise<T> {
  const existing = inFlightMap.get(requestKey) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const pending = executor().finally(() => {
    inFlightMap.delete(requestKey);
  });
  inFlightMap.set(requestKey, pending);
  return pending;
}

export class PersistentCacheStore<T> {
  private readonly memory = new Map<string, CacheEntry<T>>();
  private readonly storageKey?: string;
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private hydratedFromStorage = false;

  constructor(options: PersistentCacheOptions) {
    this.storageKey = options.storageKey;
    this.ttlMs = options.ttlMs;
    this.maxEntries = options.maxEntries ?? 40;
  }

  private hydrateOnce(): void {
    if (this.hydratedFromStorage || !this.storageKey) return;
    this.hydratedFromStorage = true;

    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, CacheEntry<T>>;
      if (!parsed || typeof parsed !== 'object') return;
      const now = Date.now();
      for (const [k, entry] of Object.entries(parsed)) {
        if (entry && typeof entry.expiresAt === 'number' && entry.expiresAt > now) {
          this.memory.set(k, entry);
        }
      }
    } catch {
      // Ignore corrupt cache storage safely
    }
  }

  private flushToStorage(): void {
    if (!this.storageKey) return;
    try {
      const obj: Record<string, CacheEntry<T>> = {};
      const now = Date.now();
      for (const [k, entry] of this.memory.entries()) {
        if (entry.expiresAt > now) {
          obj[k] = entry;
        }
      }
      localStorage.setItem(this.storageKey, JSON.stringify(obj));
    } catch {
      // Ignore quota exceeded / private-mode storage failures
    }
  }

  get(key: string): T | undefined {
    this.hydrateOnce();
    const entry = this.memory.get(key);
    if (!entry) return undefined;

    if (entry.expiresAt <= Date.now()) {
      this.memory.delete(key);
      this.flushToStorage();
      return undefined;
    }

    // Refresh insertion order for lightweight LRU behavior
    this.memory.delete(key);
    this.memory.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): T {
    this.hydrateOnce();
    const now = Date.now();
    this.memory.delete(key);
    this.memory.set(key, {
      value,
      storedAt: now,
      expiresAt: now + this.ttlMs,
    });

    while (this.memory.size > this.maxEntries) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey !== undefined) {
        this.memory.delete(oldestKey);
      } else {
        break;
      }
    }

    this.flushToStorage();
    return value;
  }

  invalidate(key: string): void {
    this.hydrateOnce();
    if (this.memory.delete(key)) {
      this.flushToStorage();
    }
  }

  clear(): void {
    this.memory.clear();
    if (this.storageKey) {
      try {
        localStorage.removeItem(this.storageKey);
      } catch {
        // Ignore removal errors
      }
    }
  }
}
