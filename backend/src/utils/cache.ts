interface CacheEntry<T> {
  value: T;
  storedAt: number;
  freshUntil: number;
}

export class TtlCache<T> {
  private entry: CacheEntry<T> | null = null;

  constructor(
    private readonly ttlMs: number,
    private readonly staleMs: number,
  ) {}

  get(now = Date.now()): { value: T; stale: boolean } | null {
    if (!this.entry) {
      return null;
    }
    if (now > this.entry.storedAt + this.staleMs) {
      this.entry = null;
      return null;
    }
    return {
      value: this.entry.value,
      stale: now > this.entry.freshUntil,
    };
  }

  set(value: T, now = Date.now()): void {
    this.entry = {
      value,
      storedAt: now,
      freshUntil: now + this.ttlMs,
    };
  }

  clear(): void {
    this.entry = null;
  }
}
