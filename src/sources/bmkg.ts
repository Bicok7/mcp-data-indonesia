import { z } from 'zod';
import { fetchJson, SourceError, type FetchLike } from '../http.js';

const BASE = 'https://data.bmkg.go.id/DataMKG/TEWS/';
export const BMKG_SOURCE = 'BMKG (data.bmkg.go.id)';

/** Bentuk mentah dari BMKG. Semua angka dikirim sebagai teks, misalnya "5.2" dan "10 km". */
const rawQuake = z.object({
  Tanggal: z.string(),
  Jam: z.string(),
  DateTime: z.string(),
  Coordinates: z.string(),
  Magnitude: z.string(),
  Kedalaman: z.string(),
  Wilayah: z.string(),
  Potensi: z.string().optional(),
  Dirasakan: z.string().optional(),
  Shakemap: z.string().optional(),
});

export const quakeSchema = z.object({
  waktu: z.string().describe('Waktu kejadian, ISO 8601 UTC'),
  waktuWib: z.string().describe('Tanggal dan jam seperti ditulis BMKG, dalam WIB'),
  magnitudo: z.number(),
  kedalamanKm: z.number(),
  lintang: z.number().describe('Derajat, positif = lintang utara'),
  bujur: z.number().describe('Derajat, positif = bujur timur'),
  wilayah: z.string(),
  potensiTsunami: z.string().nullable(),
  dirasakan: z.string().nullable().describe('Skala MMI dan daerah yang merasakan, kalau ada'),
  peta: z.string().nullable().describe('URL gambar peta guncangan (shakemap), kalau ada'),
});

export type Quake = z.infer<typeof quakeSchema>;

function toNumber(text: string, field: string): number {
  const n = Number.parseFloat(text.replace(',', '.'));
  if (!Number.isFinite(n))
    throw new SourceError(`Format ${field} dari BMKG berubah: "${text}".`, BMKG_SOURCE, false);
  return n;
}

export function parseQuake(raw: unknown): Quake {
  const parsed = rawQuake.safeParse(raw);
  if (!parsed.success) throw new SourceError('Format data gempa dari BMKG berubah.', BMKG_SOURCE, false);
  const q = parsed.data;
  const [lat, lon] = q.Coordinates.split(',');
  const dash = (v?: string) => (v && v.trim() !== '-' && v.trim() !== '' ? v.trim() : null);
  const waktu = new Date(q.DateTime);
  if (Number.isNaN(waktu.getTime())) {
    throw new SourceError(`Format waktu dari BMKG berubah: "${q.DateTime}".`, BMKG_SOURCE, false);
  }

  return {
    waktu: waktu.toISOString(),
    waktuWib: `${q.Tanggal} ${q.Jam}`,
    magnitudo: toNumber(q.Magnitude, 'magnitudo'),
    kedalamanKm: toNumber(q.Kedalaman, 'kedalaman'),
    lintang: toNumber(lat ?? '', 'koordinat'),
    bujur: toNumber(lon ?? '', 'koordinat'),
    wilayah: q.Wilayah.trim(),
    potensiTsunami: dash(q.Potensi),
    dirasakan: dash(q.Dirasakan),
    peta: dash(q.Shakemap) ? `${BASE}${q.Shakemap!.trim()}` : null,
  };
}

/** BMKG mengirim objek tunggal untuk autogempa dan array untuk daftar. */
function extract(json: unknown): unknown[] {
  const gempa = (json as { Infogempa?: { gempa?: unknown } })?.Infogempa?.gempa;
  if (Array.isArray(gempa)) return gempa;
  if (gempa && typeof gempa === 'object') return [gempa];
  throw new SourceError('Format data gempa dari BMKG berubah.', BMKG_SOURCE, false);
}

export type QuakeFeed = 'terbaru' | 'm5' | 'dirasakan';

const FILES: Record<QuakeFeed, string> = {
  terbaru: 'autogempa.json',
  m5: 'gempaterkini.json',
  dirasakan: 'gempadirasakan.json',
};

export async function fetchQuakes(fetchImpl: FetchLike, feed: QuakeFeed): Promise<Quake[]> {
  const json = await fetchJson(fetchImpl, `${BASE}${FILES[feed]}`, BMKG_SOURCE);
  return extract(json).map(parseQuake);
}
