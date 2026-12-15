import { z } from 'zod';
import { fetchJson, SourceError, type FetchLike } from '../http.js';

const BASE = 'https://api.myquran.com/v2/sholat/';
export const SHOLAT_SOURCE = 'Kemenag RI (Bimas Islam) lewat api.myquran.com';

const cariResponse = z.object({
  status: z.boolean(),
  data: z.array(z.object({ id: z.string(), lokasi: z.string() })).optional(),
});

const waktuSchema = z.object({
  date: z.string(),
  imsak: z.string(),
  subuh: z.string(),
  terbit: z.string(),
  dhuha: z.string(),
  dzuhur: z.string(),
  ashar: z.string(),
  maghrib: z.string(),
  isya: z.string(),
});

const jadwalResponse = z.object({
  status: z.literal(true),
  data: z.object({
    lokasi: z.string(),
    daerah: z.string(),
    jadwal: z.union([waktuSchema, z.array(waktuSchema)]),
  }),
});

export const jadwalSchema = z.object({
  tanggal: z.string().describe('YYYY-MM-DD'),
  imsak: z.string(),
  subuh: z.string(),
  terbit: z.string(),
  dhuha: z.string(),
  dzuhur: z.string(),
  ashar: z.string(),
  maghrib: z.string(),
  isya: z.string(),
});

export type Jadwal = z.infer<typeof jadwalSchema>;
export type KotaSholat = { id: string; lokasi: string };

export async function cariKotaSholat(fetchImpl: FetchLike, nama: string): Promise<KotaSholat[]> {
  const url = `${BASE}kota/cari/${encodeURIComponent(nama.trim().toLowerCase())}`;
  let json: unknown;
  try {
    json = await fetchJson(fetchImpl, url, SHOLAT_SOURCE);
  } catch (e) {
    // Sumber membalas 404 kalau tidak ada kota yang cocok.
    if (e instanceof SourceError && !e.retryable && e.message.includes('HTTP 404')) return [];
    throw e;
  }
  const parsed = cariResponse.safeParse(json);
  if (!parsed.success)
    throw new SourceError('Format pencarian kota jadwal sholat berubah.', SHOLAT_SOURCE, false);
  return parsed.data.status ? (parsed.data.data ?? []) : [];
}

/** Semua kabupaten/kota yang punya jadwal (sekitar 500). */
export async function fetchSemuaKotaSholat(fetchImpl: FetchLike): Promise<KotaSholat[]> {
  const parsed = cariResponse.safeParse(await fetchJson(fetchImpl, `${BASE}kota/semua`, SHOLAT_SOURCE));
  if (!parsed.success || !parsed.data.status)
    throw new SourceError('Format daftar kota jadwal sholat berubah.', SHOLAT_SOURCE, false);
  return parsed.data.data ?? [];
}

/** Jadwal satu hari (`YYYY-MM-DD`) atau satu bulan (`YYYY-MM`). */
export async function fetchJadwalSholat(
  fetchImpl: FetchLike,
  kotaId: string,
  periode: string,
): Promise<{ lokasi: string; daerah: string; jadwal: Jadwal[] }> {
  const path = periode.length === 7 ? periode.replace('-', '/') : periode;
  const parsed = jadwalResponse.safeParse(
    await fetchJson(fetchImpl, `${BASE}jadwal/${kotaId}/${path}`, SHOLAT_SOURCE),
  );
  if (!parsed.success) throw new SourceError('Format jadwal sholat berubah.', SHOLAT_SOURCE, false);
  const d = parsed.data.data;
  const daftar = Array.isArray(d.jadwal) ? d.jadwal : [d.jadwal];
  return {
    lokasi: d.lokasi,
    daerah: d.daerah,
    jadwal: daftar.map(({ date, ...waktu }) => ({ tanggal: date, ...waktu })),
  };
}
