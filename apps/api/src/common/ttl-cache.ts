/**
 * A small in-memory cache for data that many requests read and almost nobody changes (a published
 * paper while 1,500 students sit it). Entries expire after `ttlMs`, the oldest is dropped past
 * `max`, and concurrent misses for the same key share one load instead of each hitting the database.
 * A ttl of 0 turns it off: every call loads.
 */
export class TtlCache<V> {
  private readonly entries = new Map<string, { value: V; expires: number }>();
  private readonly loading = new Map<string, Promise<V>>();

  constructor(
    private readonly ttlMs: number,
    private readonly max = 100,
  ) {}

  async get(key: string, load: () => Promise<V>): Promise<V> {
    if (this.ttlMs <= 0) return load();

    const hit = this.entries.get(key);
    if (hit && hit.expires > Date.now()) return hit.value;

    const inflight = this.loading.get(key);
    if (inflight) return inflight;

    const promise = load()
      .then((value) => {
        this.entries.delete(key);
        this.entries.set(key, { value, expires: Date.now() + this.ttlMs });
        while (this.entries.size > this.max) {
          const oldest = this.entries.keys().next().value;
          if (oldest === undefined) break;
          this.entries.delete(oldest);
        }
        return value;
      })
      .finally(() => this.loading.delete(key));
    this.loading.set(key, promise);
    return promise;
  }

  delete(key: string) {
    this.entries.delete(key);
  }

  clear() {
    this.entries.clear();
  }
}
