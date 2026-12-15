import { strFromU8, unzipSync } from 'fflate';
import { rapikan as susun, type Gabungan, type Mentah, type Sel, type Tabel } from './rapikan.js';
import { bacaXls, XlsTidakTerbaca } from './xls.js';

/**
 * Pembaca tabel untuk berkas dari portal data pemerintah: CSV, XLSX, XLS, JSON,
 * dan tabel HTML.
 *
 * Jenis berkas ditentukan dari isinya, bukan dari label portal, karena labelnya sering salah (berkas .xls
 * yang isinya CSV, "CSV" yang isinya XLSX, atau halaman HTML yang diberi label XLSX).
 */

export type { Sel, Tabel };

/** Berkas terbaca, tapi isinya bukan tabel yang didukung. Pesannya aman ditampilkan. */
export class BerkasTidakTerbaca extends Error {}

const MAKS_BARIS = 50_000;
const MAKS_KOLOM = 200;
/** Batas ukuran satu berkas di dalam XLSX setelah diekstrak, supaya zip kecil tidak bisa memenuhi memori. */
const MAKS_EKSTRAK = 60_000_000;

function rapikan(mentah: Mentah): Tabel {
  if (mentah.baris.slice(0, 15).some((b) => b.some((s) => /^kepada yth/i.test(String(s))))) {
    throw new BerkasTidakTerbaca('isinya surat, bukan tabel');
  }
  const tabel = susun(mentah);
  if (tabel) return tabel;
  throw new BerkasTidakTerbaca(
    mentah.baris.some((b) => b.some((s) => s !== null))
      ? 'tabelnya hanya berisi baris kepala'
      : 'tabelnya kosong',
  );
}

export function bacaTabel(byte: Uint8Array): Tabel {
  if (byte[0] === 0x50 && byte[1] === 0x4b) return rapikan(bacaXlsx(byte));
  if (byte[0] === 0xd0 && byte[1] === 0xcf) {
    try {
      return rapikan(palingTerisi(bacaXls(byte, { maksBaris: MAKS_BARIS, maksKolom: MAKS_KOLOM })));
    } catch (e) {
      if (e instanceof BerkasTidakTerbaca) throw e;
      throw new BerkasTidakTerbaca(e instanceof XlsTidakTerbaca ? e.message : 'berkas .xls-nya rusak');
    }
  }
  const awal = strFromU8(byte.subarray(0, 12), true);
  if (/^(\x89PNG|\xff\xd8\xff|GIF8|BM.{4}\0\0\0\0|RIFF....WEBP)/s.test(awal)) {
    throw new BerkasTidakTerbaca('isinya gambar');
  }
  if (awal.startsWith('%PDF-')) throw new BerkasTidakTerbaca('isinya PDF');
  const teks = dekode(byte).trim();
  if (teks.slice(0, 5000).includes('\0')) throw new BerkasTidakTerbaca('isinya bukan teks atau tabel');
  if (!teks) throw new BerkasTidakTerbaca('berkasnya kosong');
  if (teks.startsWith('<')) {
    // Sebagian portal mengirim tabel HTML polos sebagai ".xls". Halaman web sungguhan hampir selalu punya <script>.
    const tabel = /<table\b/i.test(teks) && !/<script\b/i.test(teks) ? bacaHtml(teks) : null;
    if (!tabel || tabel.baris.length < 2) throw new BerkasTidakTerbaca('isinya halaman web, bukan tabel');
    return rapikan(tabel);
  }
  if (teks.startsWith('{') || teks.startsWith('[')) return dariJson(teks);
  return rapikan({ baris: bacaCsv(teks), gabungan: [] });
}

function dekode(byte: Uint8Array): string {
  if (byte[0] === 0xff && byte[1] === 0xfe) return new TextDecoder('utf-16le').decode(byte);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(byte);
  } catch {
    return new TextDecoder('windows-1252').decode(byte);
  }
}

// ---------- CSV ----------

function bacaCsv(teks: string): Sel[][] {
  const baris1 = teks.slice(0, 5000);
  const pemisah = [',', ';', '\t', '|'].sort((a, b) => baris1.split(b).length - baris1.split(a).length)[0]!;
  const hasil: Sel[][] = [];
  let baris: Sel[] = [];
  let sel = '';
  let dikutip = false;
  const tutupSel = () => {
    baris.push(sel.trim() || null);
    sel = '';
  };
  for (let i = 0; i < teks.length && hasil.length < MAKS_BARIS; i++) {
    const c = teks[i]!;
    if (dikutip) {
      if (c !== '"') sel += c;
      else if (teks[i + 1] === '"') sel += teks[++i];
      else dikutip = false;
    } else if (c === '"' && !sel.trim()) {
      dikutip = true;
      sel = '';
    } else if (c === pemisah) tutupSel();
    else if (c === '\n') {
      tutupSel();
      hasil.push(baris);
      baris = [];
    } else if (c !== '\r') sel += c;
  }
  if (sel || baris.length) {
    tutupSel();
    hasil.push(baris);
  }
  return hasil;
}

// ---------- XLSX ----------

const ENTITAS: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const lepasEntitas = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (asli, e: string) => {
    if (!e.startsWith('#')) return ENTITAS[e] ?? asli;
    const kode = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return kode > 0 && kode <= 0x10ffff ? String.fromCodePoint(kode) : '';
  });
const atribut = (tag: string, nama: string) => tag.match(new RegExp(`\\s${nama}="([^"]*)"`))?.[1];
const gabungTeks = (xml: string) =>
  lepasEntitas(
    [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
      .map((m) => m[1])
      .join(''),
  );

function nomorKolom(ref: string): number {
  let n = 0;
  for (const c of ref) {
    const k = c.charCodeAt(0) - 64;
    if (k < 1 || k > 26) break;
    n = n * 26 + k;
  }
  return n - 1;
}

/** Indeks gaya sel yang berformat tanggal. Tanggal di Excel tersimpan sebagai angka seri. */
function gayaTanggal(xml: string): Set<number> {
  const khusus = new Set(
    [...xml.matchAll(/<numFmt\b[^>]*>/g)]
      .filter((m) =>
        /[ymd]/i.test((atribut(m[0], 'formatCode') ?? '').replace(/"[^"]*"|\[[^\]]*\]|&quot;.*?&quot;/g, '')),
      )
      .map((m) => Number(atribut(m[0], 'numFmtId'))),
  );
  const daftar = xml.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] ?? '';
  const hasil = new Set<number>();
  [...daftar.matchAll(/<xf\b[^>]*>/g)].forEach((m, i) => {
    const id = Number(atribut(m[0], 'numFmtId') ?? 0);
    if ((id >= 14 && id <= 17) || id === 22 || khusus.has(id)) hasil.add(i);
  });
  return hasil;
}

function bacaXlsx(byte: Uint8Array): Mentah {
  let berkas: Record<string, Uint8Array>;
  try {
    berkas = unzipSync(byte, {
      filter: (f) =>
        /^xl\/(sharedStrings|styles)\.xml$|^xl\/worksheets\/[^/]+\.xml$/.test(f.name) &&
        f.originalSize <= MAKS_EKSTRAK,
    });
  } catch {
    throw new BerkasTidakTerbaca('berkas XLSX-nya rusak');
  }
  const teks = (nama: string) => (berkas[nama] ? strFromU8(berkas[nama]) : '');
  const string = [...teks('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(
    (m) => gabungTeks(m[1] ?? ''),
  );
  const tanggal = gayaTanggal(teks('xl/styles.xml'));
  const lembar = Object.keys(berkas)
    .filter((n) => n.startsWith('xl/worksheets/'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!lembar.length) throw new BerkasTidakTerbaca('berkas ZIP-nya bukan XLSX');

  return palingTerisi(lembar.slice(0, 5).map((nama) => bacaLembar(teks(nama), string, tanggal)));
}

/** Lembar pertama kadang cuma sampul. Pakai lembar dengan sel terisi terbanyak dari lima yang pertama. */
function palingTerisi(lembar: Mentah[]): Mentah {
  let terbaik: Mentah = { baris: [], gabungan: [] };
  let terbanyak = -1;
  for (const isi of lembar.slice(0, 5)) {
    const terisi = isi.baris.reduce((n, b) => n + b.filter((s) => s !== null).length, 0);
    if (terisi > terbanyak) [terbaik, terbanyak] = [isi, terisi];
  }
  return terbaik;
}

function bacaLembar(xml: string, string: string[], tanggal: Set<number>): Mentah {
  const hasil: Sel[][] = [];
  for (const b of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    // Baris kosong tidak ditulis di berkas, padahal letak sel gabungan dihitung dari nomor baris.
    const nomor = Number(atribut(` ${b[1]}`, 'r') ?? hasil.length + 1);
    while (hasil.length < Math.min(nomor - 1, MAKS_BARIS)) hasil.push([]);
    if (hasil.length >= MAKS_BARIS) break;
    const baris: Sel[] = [];
    for (const s of (b[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = ` ${s[1]}`;
      const ref = atribut(tag, 'r');
      const kolom = ref ? nomorKolom(ref) : baris.length;
      if (kolom < 0 || kolom >= MAKS_KOLOM) continue;
      while (baris.length < kolom) baris.push(null);
      const jenis = atribut(tag, 't');
      const isi = s[2] ?? '';
      const nilai = isi.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
      if (jenis === 'inlineStr') baris[kolom] = gabungTeks(isi).trim() || null;
      else if (nilai === undefined) baris[kolom] = null;
      else if (jenis === 's') baris[kolom] = string[Number(nilai)]?.trim() || null;
      else if (jenis === 'str') baris[kolom] = lepasEntitas(nilai).trim() || null;
      else if (jenis === 'b') baris[kolom] = nilai === '1' ? 'ya' : 'tidak';
      else if (jenis === 'e') baris[kolom] = null;
      else {
        const n = Number(nilai);
        if (!Number.isFinite(n)) baris[kolom] = lepasEntitas(nilai);
        else if (tanggal.has(Number(atribut(tag, 's') ?? -1)) && n > 0 && n < 2_958_466) {
          baris[kolom] = new Date(Math.round((n - 25569) * 86_400_000)).toISOString().slice(0, 10);
        } else baris[kolom] = Number(n.toPrecision(15));
      }
    }
    hasil.push(baris);
  }
  const gabungan = [...xml.matchAll(/<mergeCell\b[^>]*?\sref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].map(
    (m): Gabungan => [Number(m[2]) - 1, nomorKolom(m[1]!), Number(m[4]) - 1, nomorKolom(m[3]!)],
  );
  return { baris: hasil, gabungan };
}

// ---------- Tabel HTML ----------

function bacaHtml(html: string): Mentah {
  const tabel = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map((t): Mentah => {
    const baris: Sel[][] = [];
    const gabungan: Gabungan[] = [];
    // Kolom yang masih ditempati sel dari baris di atasnya (rowspan), sampai baris ke berapa.
    const terpakai: number[] = [];
    for (const b of [...t[1]!.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/tr>|$)/gi)].slice(0, MAKS_BARIS)) {
      const i = baris.length;
      const hasil: Sel[] = [];
      for (const s of b[1]!.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/t[dh]>|$)/gi)) {
        while ((terpakai[hasil.length] ?? -1) >= i) hasil.push(null);
        if (hasil.length >= MAKS_KOLOM) break;
        const isi = lepasEntitas(s[2]!.replace(/<[^>]*>/g, ' '))
          .replace(/&nbsp;|\s+/g, ' ')
          .trim();
        const rentang = (nama: string, maks: number) =>
          Math.max(
            1,
            Math.min(maks, Number(s[1]!.match(new RegExp(`${nama}\\s*=\\s*["']?(\\d+)`, 'i'))?.[1] ?? 1)),
          );
        const k = hasil.length;
        const lebar = rentang('colspan', MAKS_KOLOM - k);
        const tinggi = rentang('rowspan', MAKS_BARIS);
        if (lebar > 1 || tinggi > 1) gabungan.push([i, k, i + tinggi - 1, k + lebar - 1]);
        for (let x = 0; x < lebar; x++) {
          terpakai[k + x] = i + tinggi - 1;
          hasil.push(x ? null : isi || null);
        }
      }
      baris.push(hasil);
    }
    return { baris, gabungan };
  });
  return palingTerisi(tabel);
}

// ---------- JSON ----------

function dariJson(teks: string): Tabel {
  let json: unknown;
  try {
    json = JSON.parse(teks);
  } catch {
    throw new BerkasTidakTerbaca('JSON-nya rusak');
  }
  const daftar = cariDaftar(json, 0);
  if (!daftar) throw new BerkasTidakTerbaca('JSON-nya tidak berisi daftar data');
  const kolom = [...new Set(daftar.slice(0, 200).flatMap((o) => Object.keys(o)))].slice(0, MAKS_KOLOM);
  return {
    judulTabel: null,
    kolom,
    baris: daftar.slice(0, MAKS_BARIS).map((o) =>
      kolom.map((k) => {
        const v = o[k];
        if (v === null || v === undefined || v === '') return null;
        return typeof v === 'number' || typeof v === 'string' ? v : JSON.stringify(v);
      }),
    ),
  };
}

/** Daftar objek pertama di dalam JSON: langsung di akar, atau di bawah kunci seperti "data" atau "result". */
function cariDaftar(v: unknown, dalam: number): Record<string, unknown>[] | null {
  if (Array.isArray(v)) {
    const objek = v.filter(
      (x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x),
    );
    return objek.length ? objek : null;
  }
  if (!v || typeof v !== 'object' || dalam > 3) return null;
  for (const isi of Object.values(v)) {
    const hasil = cariDaftar(isi, dalam + 1);
    if (hasil) return hasil;
  }
  return null;
}
