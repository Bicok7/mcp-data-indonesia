import { z } from 'zod';
import { fetchJson, fetchText, SourceError, USER_AGENT, type FetchLike } from '../http.js';
import { bacaTabel, BerkasTidakTerbaca, type Tabel } from '../tabel.js';

/**
 * Satu Data Indonesia (data.go.id): katalog yang mengumpulkan ratusan ribu dataset dari portal kementerian,
 * lembaga, provinsi, dan kabupaten/kota.
 *
 * Portalnya tidak lagi membuka API CKAN untuk umum, tapi halaman pencariannya memuat hasil CKAN lengkap
 * sebagai data Next.js di dalam HTML. Data itulah yang dibaca di sini. Berkasnya sendiri ada di server
 * masing-masing instansi.
 */

const BASE = 'https://data.go.id/dataset';
export const DATASET_SOURCE = 'Satu Data Indonesia (data.go.id)';

const MAKS_BYTE = 15_000_000;

export const datasetSchema = z.object({
  id: z.string().describe('Dipakai sebagai argumen id di ambil_dataset'),
  judul: z.string(),
  penjelasan: z.string().nullable().describe('Penjelasan dari instansi pemilik; null kalau tidak diisi'),
  instansi: z.string(),
  diperbarui: z.string().nullable(),
  format: z.array(z.string()),
  halaman: z.string().describe('Halaman dataset di data.go.id'),
});
export type Berkas = { format: string; url: string };
export type Dataset = z.infer<typeof datasetSchema> & { berkas: Berkas[] };

const teksBebas = z.string().nullish();
const hasilCkan = z.array(
  z.object({
    name: z.string(),
    title: teksBebas,
    notes: teksBebas,
    metadata_modified: teksBebas,
    organization: z.object({ title: teksBebas }).nullish(),
    resources: z.array(z.object({ format: teksBebas, url: teksBebas })).nullish(),
  }),
);

/** Buang tag HTML dan spasi berlebih dari teks yang ditulis instansi. */
const bersih = (s: string | null | undefined) =>
  (s ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

/** Ambil nilai JSON (objek atau larik) yang dimulai di posisi tertentu pada teks yang lebih panjang. */
function potongJson(teks: string, mulai: number): unknown {
  let dalam = 0;
  let dikutip = false;
  for (let i = mulai; i < teks.length; i++) {
    const c = teks[i];
    if (dikutip) {
      if (c === '\\') i++;
      else if (c === '"') dikutip = false;
    } else if (c === '"') dikutip = true;
    else if (c === '[' || c === '{') dalam++;
    else if ((c === ']' || c === '}') && --dalam === 0) return JSON.parse(teks.slice(mulai, i + 1));
  }
  throw new Error('JSON terpotong');
}

export function bacaHalamanPencarian(html: string): { total: number; dataset: Dataset[] } {
  const berubah = () =>
    new SourceError('Format halaman pencarian data.go.id berubah.', DATASET_SOURCE, false);
  let muatan: string;
  let mentah: unknown;
  let total: number;
  try {
    muatan = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)]
      .map((m) => JSON.parse(m[1]!) as string)
      .join('');
    const i = muatan.indexOf('"results":[');
    if (i < 0) throw berubah();
    mentah = potongJson(muatan, i + '"results":'.length);
    total = Number(muatan.match(/"count":(\d+),"facets"/)?.[1] ?? NaN);
  } catch {
    throw berubah();
  }
  // Teks panjang dipisah Next.js ke barisnya sendiri ("26:T1f4,<500 byte teks>") dan dirujuk sebagai "$26".
  const teksRujukan = (s: string | null | undefined) => {
    const id = s?.match(/^\$([0-9a-f]+)$/)?.[1];
    if (!id) return s;
    const m = muatan.match(new RegExp(`(?:^|[^0-9a-f])${id}:T([0-9a-f]+),`));
    if (!m) return null;
    const mulai = m.index! + m[0].length;
    const byte = parseInt(m[1]!, 16);
    return Buffer.from(muatan.slice(mulai, mulai + byte), 'utf8')
      .subarray(0, byte)
      .toString('utf8');
  };
  const parsed = hasilCkan.safeParse(mentah);
  if (!parsed.success) throw berubah();
  const dataset = parsed.data.map((d): Dataset => {
    const berkas = (d.resources ?? [])
      .filter((r) => r.url?.trim())
      .map((r) => ({ format: (r.format || 'tidak disebut').toUpperCase(), url: r.url!.trim() }));
    return {
      id: d.name,
      judul: bersih(teksRujukan(d.title)) || d.name,
      penjelasan: bersih(teksRujukan(d.notes)).slice(0, 600) || null,
      instansi: bersih(d.organization?.title) || 'Instansi tidak disebut',
      diperbarui: d.metadata_modified?.slice(0, 10) ?? null,
      format: [...new Set(berkas.map((b) => b.format))],
      halaman: `${BASE}/dataset/${encodeURIComponent(d.name)}`,
      berkas,
    };
  });
  return { total: Number.isFinite(total) ? total : dataset.length, dataset };
}

/** Kata yang tidak menyaring apa-apa. Portal mencari dengan logika DAN, jadi kata seperti ini bisa menihilkan hasil. */
const KATA_UMUM = new Set(
  (
    'data dataset jumlah angka daftar info informasi statistik tentang berapa apa saja yang di ke dari dan atau untuk per ' +
    'menurut berdasarkan ada adalah total banyaknya tahun hari ini sekarang terbaru tolong cari carikan tampilkan'
  ).split(' '),
);

export const normalisasiKunci = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function kataInti(kataKunci: string): string[] {
  const kata = normalisasiKunci(kataKunci).split(' ').filter(Boolean);
  const inti = kata.filter((k) => !KATA_UMUM.has(k));
  return inti.length ? inti : kata;
}

export async function cariDataset(
  fetchImpl: FetchLike,
  kataKunci: string,
  halaman = 1,
  perHalaman = 50,
): Promise<{ total: number; dataset: Dataset[] }> {
  const url = `${BASE}?${new URLSearchParams({
    q: kataInti(kataKunci).join(' '),
    perPage: String(perHalaman),
    page: String(halaman),
  })}`;
  return bacaHalamanPencarian(await fetchText(fetchImpl, url, DATASET_SOURCE, { timeoutMs: 25_000 }));
}

/**
 * Semua kata kunci disebut di judul atau nama instansinya. Portal juga mencocokkan penjelasan dan bidang lain,
 * jadi "kemiskinan jawa timur" bisa memberi data Kalimantan Barat yang metodologinya menyebut Jawa Timur.
 * Dataset seperti itu tetap ditampilkan sebagai pilihan, tapi tidak pernah diambil otomatis.
 */
export function cocokPenuh(d: Dataset, kataKunci: string): boolean {
  const teks = normalisasiKunci(`${d.judul} ${d.instansi}`);
  return kataInti(kataKunci).every((k) => teks.includes(k));
}

const usulanResponse = z.object({
  query: z.object({ searchinfo: z.object({ suggestion: z.string().optional() }).optional() }),
});

/** Ejaan yang mungkin dimaksud ("teonologi" jadi "teknologi"), dari saran pencarian Wikipedia Indonesia. */
export async function usulkanEjaan(fetchImpl: FetchLike, kataKunci: string): Promise<string | null> {
  const url = `https://id.wikipedia.org/w/api.php?${new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: kataKunci,
    srinfo: 'suggestion',
    srlimit: '1',
    format: 'json',
  })}`;
  try {
    const parsed = usulanResponse.safeParse(
      await fetchJson(fetchImpl, url, 'Wikipedia Indonesia', { timeoutMs: 5000, retries: 0 }),
    );
    const usulan = parsed.success ? normalisasiKunci(parsed.data.query.searchinfo?.suggestion ?? '') : '';
    return usulan && usulan !== normalisasiKunci(kataKunci) ? usulan : null;
  } catch {
    // Hanya bantuan; kalau gagal, pencarian tetap dilaporkan tanpa hasil.
    return null;
  }
}

const FORMAT_TABEL = /XLSX|CSV|JSON|XLS|EXCEL/;

/**
 * Urutan portal tidak selalu masuk akal ("penduduk" menampilkan konsumsi pangan lebih dulu), jadi hasil
 * diurutkan ulang: judul yang memuat kata yang dicari, lalu yang formatnya bisa dibaca, lalu yang terbaru.
 */
export function urutkan(dataset: Dataset[], kataKunci: string): Dataset[] {
  const kata = kataInti(kataKunci);
  const nilai = (d: Dataset) => {
    const judul = normalisasiKunci(d.judul).split(' ');
    const instansi = normalisasiKunci(d.instansi);
    const cocok = kata.filter((k) => judul.includes(k) || instansi.includes(k)).length;
    const awal = kata.length > 0 && judul.slice(0, 4).includes(kata[0]!) ? 1 : 0;
    // Judul yang lebih pendek biasanya tentang topik itu sendiri, bukan salah satu turunannya.
    const kataLain = judul.filter((j) => !kata.includes(j) && !KATA_UMUM.has(j) && !/^\d+$/.test(j)).length;
    const tahun = Math.max(0, ...[...d.judul.matchAll(/\b(20[0-3]\d)\b/g)].map((m) => Number(m[1])));
    return (
      cocok * 10 +
      awal * 3 -
      Math.min(kataLain, 12) * 0.6 +
      (d.format.some((f) => FORMAT_TABEL.test(f)) ? 5 : 0) +
      (tahun ? Math.max(0, tahun - 2015) * 0.2 : 0)
    );
  };
  return dataset
    .map((d, i) => ({ d, i, n: nilai(d) }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map(({ d }) => d);
}

/** Beberapa kabupaten memakai server tanpa nama domain. Rentang privat dan khusus (RFC 6890) tetap ditolak. */
function ipPublik(ip: string): boolean {
  const [a, b, c] = ip.split('.').map(Number) as [number, number, number];
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

/** Alamat berkas ditulis oleh pihak ketiga, jadi hanya host publik yang boleh dihubungi. */
export function urlPublik(mentah: string, dasar?: URL): URL | null {
  let url: URL;
  try {
    url = new URL(mentah, dasar);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  // IPv6 memakai kurung siku. IPv4 dalam penulisan apa pun sudah dinormalkan oleh URL jadi empat angka.
  if (host.startsWith('[') || !host.includes('.')) return null;
  if (/^[\d.]+$/.test(host)) return ipPublik(host) ? url : null;
  if (/\.(local|internal|localhost|lan|home|intranet)$/.test(host)) return null;
  return url;
}

const KODE_SERTIFIKAT = /CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ALTNAME/;

/** Gagal mengambil satu berkas. `hostMati` berarti berkas lain di server yang sama juga percuma dicoba. */
export class GagalUnduh extends Error {
  constructor(
    message: string,
    readonly hostMati = false,
  ) {
    super(message);
  }
}

async function unduh(fetchImpl: FetchLike, alamat: string, timeoutMs: number): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = urlPublik(alamat);
  for (let alih = 0; alih < 5; alih++) {
    if (!url) throw new GagalUnduh('alamat berkasnya salah atau di jaringan internal instansi');
    let res: Response;
    try {
      res = await fetchImpl(url.href, {
        signal,
        redirect: 'manual',
        headers: { accept: '*/*', 'user-agent': USER_AGENT },
      });
    } catch (e) {
      const kode = String((e as { cause?: { code?: unknown } }).cause?.code ?? '');
      if (KODE_SERTIFIKAT.test(kode)) {
        throw new GagalUnduh(`sertifikat HTTPS ${url.hostname} tidak valid`, true);
      }
      throw new GagalUnduh(`${url.hostname} tidak menjawab`, true);
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      await res.body?.cancel();
      url = urlPublik(res.headers.get('location')!, url);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new GagalUnduh(
        res.status === 404 ? 'berkasnya sudah tidak ada (HTTP 404)' : `server menolak (HTTP ${res.status})`,
      );
    }
    const potongan: Uint8Array[] = [];
    let ukuran = 0;
    try {
      for await (const p of res.body as unknown as AsyncIterable<Uint8Array>) {
        ukuran += p.length;
        if (ukuran > MAKS_BYTE) throw new GagalUnduh('berkasnya lebih dari 15 MB');
        potongan.push(p);
      }
    } catch (e) {
      if (e instanceof GagalUnduh) throw e;
      throw new GagalUnduh(`unduhan dari ${url.hostname} terputus`);
    }
    const hasil = new Uint8Array(ukuran);
    let posisi = 0;
    for (const p of potongan) {
      hasil.set(p, posisi);
      posisi += p.length;
    }
    return hasil;
  }
  throw new GagalUnduh('terlalu banyak pengalihan');
}

export type IsiDataset = Tabel & { urlBerkas: string };

/** Unduh berkas pertama yang bisa dibaca dari satu dataset. */
export async function ambilIsi(
  fetchImpl: FetchLike,
  dataset: Dataset,
  timeoutMs = 10_000,
): Promise<IsiDataset> {
  const berkas = dataset.berkas
    .filter((b) => !/PDF|HTML|SHP|WMS|WFS|KML|ZIP|DOC/.test(b.format))
    .sort((a, b) => Number(FORMAT_TABEL.test(b.format)) - Number(FORMAT_TABEL.test(a.format)))
    .slice(0, 3);
  if (!berkas.length) {
    throw new GagalUnduh(
      dataset.format.length ? `hanya tersedia sebagai ${dataset.format.join(', ')}` : 'tidak punya berkas',
    );
  }
  let terakhir: GagalUnduh | undefined;
  for (const b of berkas) {
    try {
      return { ...bacaTabel(await unduh(fetchImpl, b.url, timeoutMs)), urlBerkas: b.url };
    } catch (e) {
      if (e instanceof BerkasTidakTerbaca) terakhir = new GagalUnduh(e.message);
      else if (e instanceof GagalUnduh) terakhir = e;
      else throw e;
    }
  }
  throw terakhir!;
}

export type GagalDiambil = { id: string; judul: string; alasan: string };

/**
 * Coba beberapa dataset sekaligus sesuai urutan sampai satu bisa dibaca. Banyak tautan di katalog yang mati,
 * jadi kegagalan adalah hal biasa; alasannya dikumpulkan supaya bisa disampaikan ke pengguna.
 */
export async function ambilPertama(
  fetchImpl: FetchLike,
  calon: Dataset[],
  { maks = 12, batasMs = 30_000 } = {},
): Promise<
  { dataset: Dataset; isi: IsiDataset; gagal: GagalDiambil[] } | { dataset: null; gagal: GagalDiambil[] }
> {
  const selesai = Date.now() + batasMs;
  const hostMati = new Set<string>();
  const host = (d: Dataset) => urlPublik(d.berkas[0]?.url ?? '')?.hostname ?? '';
  const gagal: GagalDiambil[] = [];
  const antre = [...calon];
  let dicoba = 0;
  // Dataset berisi satu dua baris jarang menjawab apa pun; hanya dipakai kalau tidak ada yang lebih lengkap.
  let cadangan: { dataset: Dataset; isi: IsiDataset } | null = null;
  while (antre.length && dicoba < maks && Date.now() < selesai) {
    // Tiga sekaligus, dari server yang berbeda, supaya satu portal yang mati tidak menghabiskan waktu.
    const rombongan: Dataset[] = [];
    for (let i = 0; i < antre.length && rombongan.length < 3;) {
      const d = antre[i]!;
      if (hostMati.has(host(d))) antre.splice(i, 1);
      else if (rombongan.some((r) => host(r) === host(d))) i++;
      else rombongan.push(...antre.splice(i, 1));
    }
    dicoba += rombongan.length;
    const hasil = await Promise.allSettled(rombongan.map((d) => ambilIsi(fetchImpl, d)));
    for (const [i, h] of hasil.entries()) {
      const dataset = rombongan[i]!;
      if (h.status === 'fulfilled') {
        if (h.value.baris.length > 2) return { dataset, isi: h.value, gagal };
        cadangan ??= { dataset, isi: h.value };
        continue;
      }
      if (!(h.reason instanceof GagalUnduh)) throw h.reason;
      if (h.reason.hostMati) hostMati.add(host(dataset));
      gagal.push({ id: dataset.id, judul: dataset.judul, alasan: h.reason.message });
    }
  }
  return cadangan ? { ...cadangan, gagal } : { dataset: null, gagal };
}
