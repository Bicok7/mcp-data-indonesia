import { SourceError } from './http.js';

type Entry<T> = { value: T; fetchedAt: number };

export type Cached<T> = {
  value: T;
  fetchedAt: Date;
  /** true kalau sumber gagal dihubungi dan yang dikembalikan adalah data lama. */
  stale: boolean;
  staleReason?: string;
};

/**
 * Cache di memori dengan TTL. Kalau sumber gagal dan masih ada data lama (walau sudah lewat TTL),
 * data lama dikembalikan dengan tanda `stale`. Lebih berguna menjawab "gempa terakhir yang
 * diketahui pukul 08.30" daripada error, asal model tahu datanya tidak segar.
 *
 * Panggilan bersamaan untuk kunci yang sama berbagi satu request ke sumber.
 */
export class StaleWhileErrorCache {
  private readonly entries = new Map<string, Entry<unknown>>();
  private readonly inflight = new Map<string, Promise<Cached<unknown>>>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxStaleMs = 24 * 60 * 60 * 1000,
  ) {}

  async get<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<Cached<T>> {
    const entry = this.entries.get(key) as Entry<T> | undefined;
    if (entry && this.now() - entry.fetchedAt < ttlMs) {
      return { value: entry.value, fetchedAt: new Date(entry.fetchedAt), stale: false };
    }

    const pending = this.inflight.get(key) as Promise<Cached<T>> | undefined;
    if (pending) return pending;

    const request = (async (): Promise<Cached<T>> => {
      try {
        const value = await load();
        const fetchedAt = this.now();
        this.entries.set(key, { value, fetchedAt });
        return { value, fetchedAt: new Date(fetchedAt), stale: false };
      } catch (e) {
        if (entry && e instanceof SourceError && this.now() - entry.fetchedAt < this.maxStaleMs) {
          return {
            value: entry.value,
            fetchedAt: new Date(entry.fetchedAt),
            stale: true,
            staleReason: e.message,
          };
        }
        throw e;
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, request);
    return request;
  }
}
