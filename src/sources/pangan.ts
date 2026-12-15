import { z } from 'zod';
import { fetchJson, SourceError, type FetchLike } from '../http.js';

const BASE = 'https://api-panelhargav2.badanpangan.go.id/api/';
export const PANGAN_SOURCE = 'Panel Harga Badan Pangan Nasional (panelharga.badanpangan.go.id)';

/** 3 = harga eceran di tingkat konsumen, 1 = harga di tingkat produsen (petani/peternak). */
export const LEVEL = { konsumen: 3, produsen: 1 } as const;
export type Level = keyof typeof LEVEL;

const provincesResponse = z.object({ data: z.array(z.object({ id: z.number(), nama: z.string() })) });

const hargaResponse = z.object({
  data: z.array(
    z.object({
      name: z.string(),
      satuan: z.string(),
      today: z.number(),
      yesterday: z.number(),
      yesterday_date: z.string(),
      gap: z.number(),
      gap_percentage: z.number(),
    }),
  ),
});

export const hargaSchema = z.object({
  komoditas: z.string(),
  satuan: z.string().describe('Misalnya Rp/kg atau Rp/liter'),
  hariIni: z.number().nullable().describe('Rata-rata harga hari ini; null kalau belum ada laporan'),
  kemarin: z.number().nullable(),
  selisih: z.number().nullable(),
  persen: z.number().nullable().describe('Perubahan dibanding kemarin, persen'),
});

export type Harga = z.infer<typeof hargaSchema>;
export type ProvinsiPangan = { id: number; nama: string };

export async function fetchProvinsiPangan(fetchImpl: FetchLike): Promise<ProvinsiPangan[]> {
  const parsed = provincesResponse.safeParse(await fetchJson(fetchImpl, `${BASE}provinces`, PANGAN_SOURCE));
  if (!parsed.success)
    throw new SourceError('Format daftar provinsi Badan Pangan berubah.', PANGAN_SOURCE, false);
  return parsed.data.data;
}

/** "13-12-2026" jadi "2026-12-13". */
const isoDariDmy = (dmy: string) => dmy.split('-').reverse().join('-');

/** Harga rata-rata hari ini dan kemarin per komoditas, nasional atau satu provinsi. */
export async function fetchHargaPangan(
  fetchImpl: FetchLike,
  level: Level,
  provinsiId?: number,
): Promise<{ harga: Harga[]; tanggalKemarin: string | null }> {
  const url = `${BASE}front/harga-pangan-informasi?province_id=${provinsiId ?? ''}&city_id=&level_harga_id=${LEVEL[level]}`;
  const parsed = hargaResponse.safeParse(
    await fetchJson(fetchImpl, url, PANGAN_SOURCE, { timeoutMs: 15000 }),
  );
  if (!parsed.success) throw new SourceError('Format data harga pangan berubah.', PANGAN_SOURCE, false);
  // Nilai 0 berarti belum ada laporan, bukan harga gratis.
  const atauNull = (n: number) => (n > 0 ? n : null);
  const harga = parsed.data.data.map((h) => {
    const hariIni = atauNull(h.today);
    const kemarin = atauNull(h.yesterday);
    const ada = hariIni !== null && kemarin !== null;
    return {
      komoditas: h.name.trim(),
      satuan: h.satuan
        .replace('Rp.', 'Rp')
        .replace(/\/(kg|Kg)$/, '/kg')
        .replace(/\/Liter$/i, '/liter'),
      hariIni,
      kemarin,
      selisih: ada ? h.gap : null,
      persen: ada ? h.gap_percentage : null,
    };
  });
  const first = parsed.data.data[0];
  return { harga, tanggalKemarin: first ? isoDariDmy(first.yesterday_date) : null };
}
