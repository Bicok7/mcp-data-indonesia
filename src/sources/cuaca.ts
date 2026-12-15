import { z } from 'zod';
import { fetchJson, SourceError, type FetchLike } from '../http.js';

const BASE = 'https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=';
export const CUACA_SOURCE = 'BMKG (api.bmkg.go.id)';

const rawLokasi = z.object({
  adm4: z.string(),
  provinsi: z.string(),
  kotkab: z.string(),
  kecamatan: z.string(),
  desa: z.string(),
  lon: z.number(),
  lat: z.number(),
});

const rawSlot = z.object({
  datetime: z.string(),
  local_datetime: z.string(),
  t: z.number(),
  hu: z.number(),
  weather_desc: z.string(),
  ws: z.number(),
  wd: z.string(),
  tcc: z.number().nullish(),
  tp: z.number().nullish(),
});

const rawResponse = z.object({
  lokasi: rawLokasi,
  data: z.array(z.object({ cuaca: z.array(z.array(rawSlot)) })).min(1),
});

export const lokasiCuacaSchema = z.object({
  kode: z.string().describe('Kode desa/kelurahan (adm4) yang dipakai BMKG'),
  provinsi: z.string(),
  kotaKabupaten: z.string(),
  kecamatan: z.string(),
  desa: z.string(),
  lintang: z.number(),
  bujur: z.number(),
});

export const slotCuacaSchema = z.object({
  waktu: z.string().describe('ISO 8601 UTC'),
  waktuLokal: z.string().describe('YYYY-MM-DD HH:mm di zona waktu lokasi'),
  cuaca: z.string().describe('Misalnya Cerah, Berawan, Hujan Ringan'),
  suhu: z.number().describe('Derajat Celsius'),
  kelembapan: z.number().describe('Persen'),
  anginKmJam: z.number(),
  arahAngin: z.string().describe('Arah asal angin, misalnya NW'),
  tutupanAwan: z.number().nullable().describe('Persen'),
  curahHujanMm: z.number().nullable(),
});

export type LokasiCuaca = z.infer<typeof lokasiCuacaSchema>;
export type SlotCuaca = z.infer<typeof slotCuacaSchema>;

/** Prakiraan 3 hari per 3 jam untuk satu desa/kelurahan, dari data terbuka BMKG. */
export async function fetchPrakiraan(
  fetchImpl: FetchLike,
  adm4: string,
): Promise<{ lokasi: LokasiCuaca; prakiraan: SlotCuaca[] }> {
  const parsed = rawResponse.safeParse(await fetchJson(fetchImpl, `${BASE}${adm4}`, CUACA_SOURCE));
  if (!parsed.success)
    throw new SourceError('Format prakiraan cuaca dari BMKG berubah.', CUACA_SOURCE, false);
  const l = parsed.data.lokasi;
  const prakiraan = parsed.data.data[0]!.cuaca.flat().map((s) => ({
    waktu: new Date(s.datetime).toISOString(),
    waktuLokal: s.local_datetime.slice(0, 16),
    cuaca: s.weather_desc,
    suhu: s.t,
    kelembapan: s.hu,
    anginKmJam: s.ws,
    arahAngin: s.wd,
    tutupanAwan: s.tcc ?? null,
    curahHujanMm: s.tp ?? null,
  }));
  return {
    lokasi: {
      kode: l.adm4,
      provinsi: l.provinsi,
      kotaKabupaten: l.kotkab,
      kecamatan: l.kecamatan,
      desa: l.desa,
      lintang: l.lat,
      bujur: l.lon,
    },
    prakiraan,
  };
}
