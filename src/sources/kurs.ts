import { z } from 'zod';
import { fetchJson, SourceError, type FetchLike } from '../http.js';

const BASE = 'https://api.frankfurter.dev/v1/';
export const KURS_SOURCE = 'Frankfurter (kurs referensi Bank Sentral Eropa)';

const rateResponse = z.object({
  amount: z.number(),
  base: z.string(),
  date: z.string(),
  rates: z.record(z.string(), z.number()),
});

export type Rate = { dari: string; ke: string; kurs: number; tanggalKurs: string };

/**
 * Kurs referensi ECB yang diterbitkan sekitar pukul 16.00 CET pada hari kerja.
 * Ini bukan kurs JISDOR Bank Indonesia dan bukan kurs jual-beli bank, jadi selisihnya bisa beberapa persen.
 * Untuk tanggal akhir pekan atau libur, sumber mengembalikan kurs hari kerja terakhir sebelumnya.
 */
export async function fetchRate(
  fetchImpl: FetchLike,
  dari: string,
  ke: string,
  tanggal?: string,
): Promise<Rate> {
  if (dari === ke)
    return { dari, ke, kurs: 1, tanggalKurs: tanggal ?? new Date().toISOString().slice(0, 10) };

  const path = tanggal ?? 'latest';
  const url = `${BASE}${path}?from=${encodeURIComponent(dari)}&to=${encodeURIComponent(ke)}`;
  const json = await fetchJson(fetchImpl, url, KURS_SOURCE);
  const parsed = rateResponse.safeParse(json);
  if (!parsed.success)
    throw new SourceError('Format data kurs dari Frankfurter berubah.', KURS_SOURCE, false);

  const kurs = parsed.data.rates[ke];
  if (kurs === undefined) {
    throw new SourceError(`Kurs ${dari} ke ${ke} tidak tersedia di sumber ini.`, KURS_SOURCE, false);
  }
  return { dari, ke, kurs, tanggalKurs: parsed.data.date };
}

/** Mata uang yang didukung sumber (sekitar 30, termasuk IDR, USD, EUR, SGD, MYR, JPY). */
export async function fetchCurrencies(fetchImpl: FetchLike): Promise<Record<string, string>> {
  const json = await fetchJson(fetchImpl, `${BASE}currencies`, KURS_SOURCE);
  const parsed = z.record(z.string(), z.string()).safeParse(json);
  if (!parsed.success) throw new SourceError('Format daftar mata uang berubah.', KURS_SOURCE, false);
  return parsed.data;
}

const seriesResponse = z.object({
  rates: z.record(z.string(), z.record(z.string(), z.number())),
});

export type TitikKurs = { tanggal: string; kurs: number };

/** Kurs harian (hanya hari kerja ECB) dari `mulai` sampai `sampai`, keduanya YYYY-MM-DD. */
export async function fetchRateSeries(
  fetchImpl: FetchLike,
  dari: string,
  ke: string,
  mulai: string,
  sampai: string,
): Promise<TitikKurs[]> {
  const url = `${BASE}${mulai}..${sampai}?from=${encodeURIComponent(dari)}&to=${encodeURIComponent(ke)}`;
  const parsed = seriesResponse.safeParse(await fetchJson(fetchImpl, url, KURS_SOURCE));
  if (!parsed.success)
    throw new SourceError('Format riwayat kurs dari Frankfurter berubah.', KURS_SOURCE, false);
  return Object.entries(parsed.data.rates)
    .map(([tanggal, r]) => ({ tanggal, kurs: r[ke] }))
    .filter((t): t is TitikKurs => t.kurs !== undefined)
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
}

/** Semua kurs harian berbasis EUR sejak `mulai`, untuk disimpan lokal. Satu request, sekitar 2 MB sejak 2010. */
export async function fetchSemuaKursHarian(
  fetchImpl: FetchLike,
  mulai: string,
): Promise<Record<string, Record<string, number>>> {
  const parsed = seriesResponse.safeParse(
    await fetchJson(fetchImpl, `${BASE}${mulai}..`, KURS_SOURCE, { timeoutMs: 60000 }),
  );
  if (!parsed.success)
    throw new SourceError('Format riwayat kurs dari Frankfurter berubah.', KURS_SOURCE, false);
  return parsed.data.rates;
}
