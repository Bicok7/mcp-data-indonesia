import { z } from 'zod';
import { fetchJson, fetchText, SourceError, type FetchLike } from '../http.js';

const BASE = 'https://wilayah.id/api/';
export const WILAYAH_SOURCE = 'wilayah.id (kode wilayah Kemendagri)';

/** Basis data yang sama dalam satu berkas, untuk ditarik sekaligus. */
const BASE_MASSAL = 'https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/';
export const WILAYAH_MASSAL_SOURCE = 'cahyadsn/wilayah (kode wilayah Kemendagri)';
export const PROFIL_SOURCE = 'penduduk menurut Kemendagri 2025 dan luas menurut Badan Informasi Geospasial';

/** Kode Kemendagri: 32 (provinsi), 32.73 (kabupaten/kota), 32.73.01 (kecamatan), 32.73.01.1001 (desa/kelurahan). */
export const KODE_WILAYAH = /^\d{2}(\.\d{2}(\.\d{2}(\.\d{4})?)?)?$/;

const listResponse = z.object({ data: z.array(z.object({ code: z.string(), name: z.string() })) });

export const wilayahSchema = z.object({
  kode: z.string().describe('Kode wilayah Kemendagri, misalnya 32.73 untuk Kota Bandung'),
  nama: z.string(),
  tingkat: z.enum(['provinsi', 'kabupaten/kota', 'kecamatan', 'desa/kelurahan']),
});

export type Wilayah = z.infer<typeof wilayahSchema>;
export type Tingkat = Wilayah['tingkat'];

const TINGKAT: Tingkat[] = ['provinsi', 'kabupaten/kota', 'kecamatan', 'desa/kelurahan'];
const BERKAS = ['regencies', 'districts', 'villages'];

/** Tingkat wilayah dari kodenya: 1 bagian = provinsi, 4 bagian = desa/kelurahan. */
export function tingkatKode(kode: string): Tingkat {
  return TINGKAT[kode.split('.').length - 1]!;
}

/** Wilayah satu tingkat di bawah `kodeInduk`, atau semua provinsi kalau tanpa induk. */
export async function fetchWilayah(fetchImpl: FetchLike, kodeInduk?: string): Promise<Wilayah[]> {
  if (kodeInduk !== undefined && !KODE_WILAYAH.test(kodeInduk)) {
    throw new RangeError(`Kode wilayah "${kodeInduk}" tidak dikenal. Contoh kode: 32, 32.73, atau 32.73.01.`);
  }
  const bagian = kodeInduk ? kodeInduk.split('.').length : 0;
  if (bagian === 4)
    throw new RangeError('Desa/kelurahan adalah tingkat paling bawah, tidak punya wilayah di bawahnya.');
  const url = kodeInduk ? `${BASE}${BERKAS[bagian - 1]}/${kodeInduk}.json` : `${BASE}provinces.json`;

  const parsed = listResponse.safeParse(await fetchJson(fetchImpl, url, WILAYAH_SOURCE));
  if (!parsed.success) throw new SourceError('Format data wilayah berubah.', WILAYAH_SOURCE, false);
  return parsed.data.data.map((w) => ({ kode: w.code, nama: w.name, tingkat: TINGKAT[bagian]! }));
}

/** Isi tuple VALUES di berkas SQL: teks berkutip tunggal (kutip di dalamnya ditulis dua kali) dan angka. */
function bacaTuple(sql: string): string[][] {
  return [
    ...sql.matchAll(/^\s*\(((?:'(?:[^']|'')*'|[\d.]+)(?:\s*,\s*(?:'(?:[^']|'')*'|[\d.]+))*)\)\s*[,;]/gm),
  ].map((m) =>
    [...m[1]!.matchAll(/'((?:[^']|'')*)'|([\d.]+)/g)].map((s) =>
      (s[1]?.replace(/''/g, "'") ?? s[2]!).replace(/\s+/g, ' ').trim(),
    ),
  );
}

/** Semua wilayah Indonesia sampai desa/kelurahan (lebih dari 91 ribu) dengan satu request. */
export async function fetchSemuaWilayah(fetchImpl: FetchLike): Promise<{ kode: string; nama: string }[]> {
  const sql = await fetchText(fetchImpl, `${BASE_MASSAL}wilayah.sql`, WILAYAH_MASSAL_SOURCE, {
    timeoutMs: 60_000,
  });
  const wilayah = bacaTuple(sql)
    .filter(([kode, nama]) => nama && KODE_WILAYAH.test(kode!))
    .map(([kode, nama]) => ({ kode: kode!, nama: nama! }));
  if (!wilayah.some((w) => w.kode.length === 2) || !wilayah.some((w) => w.kode.length === 13))
    throw new SourceError('Format data wilayah berubah.', WILAYAH_MASSAL_SOURCE, false);
  return wilayah;
}

export type Profil = { penduduk?: number; luasKm2?: number };

/** Jumlah penduduk dan luas tiap provinsi dan kabupaten/kota. */
export async function fetchProfilWilayah(fetchImpl: FetchLike): Promise<Record<string, Profil>> {
  const [penduduk, luas] = await Promise.all(
    ['wilayah_penduduk.sql', 'wilayah_luas.sql'].map((b) =>
      fetchText(fetchImpl, BASE_MASSAL + b, WILAYAH_MASSAL_SOURCE, { timeoutMs: 15_000 }),
    ),
  );
  const hasil: Record<string, Profil> = {};
  for (const t of bacaTuple(penduduk!)) {
    if (t.length === 5 && KODE_WILAYAH.test(t[0]!)) hasil[t[0]!] = { penduduk: Number(t[4]) };
  }
  for (const t of bacaTuple(luas!)) {
    if (t.length !== 3) continue;
    // Di berkas luas, kode sempat tersimpan sebagai angka: "11.10" jadi "11.1", dan "31" jadi "31.0".
    const kode = t[0]!.replace(/^(\d\d)\.0$/, '$1').replace(/^(\d\d\.\d)$/, '$10');
    if (KODE_WILAYAH.test(kode)) (hasil[kode] ??= {}).luasKm2 = Number(t[2]);
  }
  if (!hasil['11']?.penduduk) throw new SourceError('Format data penduduk berubah.', PROFIL_SOURCE, false);
  return hasil;
}

const AWALAN =
  /^(provinsi|kabupaten|kab\.?|kota administrasi|kota adm\.?|kota|kecamatan|kec\.?|kelurahan|desa)\s+/;

/** "Kota Adm. Jakarta Selatan" dan "jakarta selatan" jadi sama-sama "jakarta selatan". */
export function normalisasiNama(nama: string): string {
  let n = nama
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (let i = 0; i < 2; i++) n = n.replace(AWALAN, '');
  return n.replace(/\./g, '').trim();
}

/**
 * Urutkan wilayah yang cocok dengan teks pencarian: nama persis, lalu awalan, lalu sebagian.
 * Kalau pencarian menyebut "kota" atau "kabupaten", jenis itu didahulukan (Kota Bandung vs Kabupaten Bandung).
 */
export function cariNama<T extends { nama: string }>(daftar: T[], query: string): T[] {
  const q = normalisasiNama(query);
  if (!q) return [];
  const mauKota = /\bkota\b/i.test(query);
  const mauKab = /\b(kabupaten|kab)\b/i.test(query);
  return daftar
    .map((w) => {
      const n = normalisasiNama(w.nama);
      let skor = n === q ? 3 : n.startsWith(q) ? 2 : n.includes(q) ? 1 : 0;
      if (skor && mauKota && /^kota/i.test(w.nama)) skor += 0.5;
      if (skor && mauKab && /^kab/i.test(w.nama)) skor += 0.5;
      // Tanpa keterangan, "Bandung" lebih mungkin berarti kotanya.
      if (skor && !mauKota && !mauKab && /^kota/i.test(w.nama)) skor += 0.1;
      return { w, skor };
    })
    .filter((x) => x.skor > 0)
    .sort((a, b) => b.skor - a.skor)
    .map((x) => x.w);
}

export type KabKota = Wilayah & { provinsi: string };

/** Semua kabupaten/kota (sekitar 514). Diambil per provinsi, beberapa sekaligus. */
export async function fetchSemuaKabKota(fetchImpl: FetchLike): Promise<KabKota[]> {
  const provinsi = await fetchWilayah(fetchImpl);
  const hasil: KabKota[] = [];
  for (let i = 0; i < provinsi.length; i += 8) {
    const batch = provinsi.slice(i, i + 8);
    const daftar = await Promise.all(batch.map((p) => fetchWilayah(fetchImpl, p.kode)));
    daftar.forEach((d, j) => hasil.push(...d.map((w) => ({ ...w, provinsi: batch[j]!.nama }))));
  }
  return hasil;
}
