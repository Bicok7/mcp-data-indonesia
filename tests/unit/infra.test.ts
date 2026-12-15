import { describe, expect, it } from 'vitest';
import { StaleWhileErrorCache } from '../../src/cache.js';
import { fetchJson, SourceError } from '../../src/http.js';
import { fakeFetch, networkDown } from '../helpers.js';

describe('fetchJson', () => {
  it('mengulang sekali kalau HTTP 5xx, lalu berhasil', async () => {
    const { impl, calls } = fakeFetch({ x: [{ status: 503 }, { body: { ok: true } }] });
    expect(await fetchJson(impl, 'https://contoh/x', 'Sumber')).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
  });

  it('tidak mengulang HTTP 4xx', async () => {
    const { impl, calls } = fakeFetch({ x: { status: 404 } });
    await expect(fetchJson(impl, 'https://contoh/x', 'Sumber')).rejects.toMatchObject({
      message: 'Sumber menolak permintaan (HTTP 404).',
      retryable: false,
    });
    expect(calls).toHaveLength(1);
  });

  it('jaringan putus dua kali menghasilkan SourceError yang bisa dicoba lagi', async () => {
    const { impl, calls } = fakeFetch({ x: networkDown() });
    await expect(fetchJson(impl, 'https://contoh/x', 'BMKG')).rejects.toMatchObject({
      message: 'Tidak bisa terhubung ke BMKG.',
      retryable: true,
    });
    expect(calls).toHaveLength(2);
  });

  it('timeout memberi pesan yang menyebut batas waktunya', async () => {
    const slow = async () => {
      throw new DOMException('timeout', 'TimeoutError');
    };
    await expect(fetchJson(slow, 'https://contoh/x', 'BMKG', { timeoutMs: 8000 })).rejects.toThrow(
      'BMKG tidak menjawab dalam 8 detik.',
    );
  });
});

describe('StaleWhileErrorCache', () => {
  const clock = () => {
    let t = 1_000_000;
    return { now: () => t, advance: (ms: number) => (t += ms) };
  };

  it('memakai cache selama TTL, lalu mengambil ulang', async () => {
    const c = clock();
    const cache = new StaleWhileErrorCache(c.now);
    let calls = 0;
    const load = async () => ++calls;
    expect((await cache.get('k', 1000, load)).value).toBe(1);
    c.advance(999);
    expect((await cache.get('k', 1000, load)).value).toBe(1);
    c.advance(1);
    expect((await cache.get('k', 1000, load)).value).toBe(2);
  });

  it('kalau sumber gagal, mengembalikan data lama dengan tanda dan alasannya', async () => {
    const c = clock();
    const cache = new StaleWhileErrorCache(c.now);
    await cache.get('k', 1000, async () => 'lama');
    c.advance(5000);
    const r = await cache.get('k', 1000, async () => {
      throw new SourceError('BMKG sedang bermasalah (HTTP 502).', 'BMKG', true);
    });
    expect(r).toMatchObject({
      value: 'lama',
      stale: true,
      staleReason: 'BMKG sedang bermasalah (HTTP 502).',
    });
  });

  it('data yang terlalu lama tidak dipakai lagi', async () => {
    const c = clock();
    const cache = new StaleWhileErrorCache(c.now, 10_000);
    await cache.get('k', 1000, async () => 'lama');
    c.advance(10_001);
    await expect(
      cache.get('k', 1000, async () => {
        throw new SourceError('mati', 'BMKG', true);
      }),
    ).rejects.toThrow('mati');
  });

  it('error yang bukan dari sumber (bug) tidak disembunyikan oleh data lama', async () => {
    const c = clock();
    const cache = new StaleWhileErrorCache(c.now);
    await cache.get('k', 1000, async () => 'lama');
    c.advance(2000);
    await expect(
      cache.get('k', 1000, async () => {
        throw new TypeError('bug');
      }),
    ).rejects.toThrow('bug');
  });

  it('permintaan bersamaan berbagi satu request ke sumber', async () => {
    const cache = new StaleWhileErrorCache();
    let calls = 0;
    const load = () => new Promise<number>((resolve) => setTimeout(() => resolve(++calls), 10));
    const results = await Promise.all([
      cache.get('k', 1000, load),
      cache.get('k', 1000, load),
      cache.get('k', 1000, load),
    ]);
    expect(results.map((r) => r.value)).toEqual([1, 1, 1]);
    expect(calls).toBe(1);
  });
});
