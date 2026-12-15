import { PEMISAH_KELOMPOK, type Sel } from './rapikan.js';

/**
 * Ringkasan kolom angka dari seluruh baris tabel. Model bahasa hanya melihat sebagian baris dan sering salah
 * berhitung, jadi nilai terendah, tertinggi, dan rata-ratanya dihitung di sini.
 */
export type RingkasanKolom = {
  kolom: string;
  jumlahNilai: number;
  min: number;
  minPada: string | null;
  maks: number;
  maksPada: string | null;
  rataRata: number;
  /** null untuk persentase, indeks, dan sejenisnya, yang tidak boleh dijumlahkan. */
  total: number | null;
};

const TIDAK_DIJUMLAH =
  /%|persen|percent|rata|indeks|index|rasio|ratio|harga|proporsi|prevalensi|tingkat|garis|per kapita/i;

/** Nomor urut, tahun, kode, dan koordinat berupa angka, tapi rata-ratanya tidak berarti apa-apa. */
const BUKAN_UKURAN =
  /^(no|nomor|id|tahun|bulan|tanggal|nik|npsn|nip|telp|telepon|rt|rw|kelas|periode|kolom|\(tanpa nama\))(\b|$)|\b(latitude|longitude|lat|long|lng|lintang|bujur|tahun|pos|telepon)$|(^|[^a-z])(kode|id)([^a-z]|$)/i;
const MAKS_KOLOM = 8;

const JANGGAL = Symbol('tidak pasti');

/**
 * "12,5" dan "12.5" jelas, tapi "1.234" bisa berarti seribu lebih atau satu koma sekian, tergantung siapa yang
 * menulis. Kolom yang memuat nilai seperti itu tidak diringkas sama sekali.
 */
function angka(s: Sel): number | null | typeof JANGGAL {
  if (s === null || s === '-' || s === '–') return null;
  if (typeof s === 'number') return s;
  const t = s.trim();
  if (/^-?[1-9]\d{0,2}([.,])\d{3}$/.test(t)) return JANGGAL;
  // "17 824,18": spasi sebagai pemisah ribuan.
  if (/^-?\d{1,3}( \d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/ /g, '').replace(',', '.'));
  if (/^-?\d{1,3}(\.\d{3}){2,}(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d{1,3}(,\d{3}){2,}(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  // Angka dengan nol di depan adalah kode, bukan ukuran.
  if (/^-?(0|[1-9]\d{0,14})([.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return JANGGAL;
}

const rapi = (n: number) => Number(n.toPrecision(12));

/**
 * Baris total sering hanya diberi nama daerahnya ("KAB. WONOSOBO"), tanpa kata "total". Cirinya: nilainya sama
 * dengan jumlah semua baris lain.
 */
function barisTotal(nilai: (number | null)[]): number | null {
  const ada = nilai.filter((x) => x !== null);
  if (ada.length < 4) return null;
  const maks = Math.max(...ada);
  const lain = ada.reduce((a, b) => a + b, 0) - maks;
  return maks > 0 && Math.abs(lain - maks) <= maks * 0.001 ? nilai.indexOf(maks) : null;
}

export function ringkasAngka(kolom: string[], baris: Sel[][]): RingkasanKolom[] {
  const hasil = ringkas(kolom, baris);
  return 'ulangTanpa' in hasil
    ? ringkasAngka(
        kolom,
        baris.filter((b) => b !== hasil.ulangTanpa),
      )
    : hasil;
}

function ringkas(kolom: string[], baris: Sel[][]): RingkasanKolom[] | { ulangTanpa: Sel[] } {
  // Baris "Total" akan terhitung dua kali dan selalu jadi yang tertinggi.
  const isi = baris.filter(
    (b) => !b.some((s) => typeof s === 'string' && /^(grand )?(total|jumlah)\b/i.test(s)),
  );
  if (isi.length < 2) return [];
  // Daftar indikator ("a. Perpustakaan keliling", "b. Koleksi buku") mencampur ukuran yang berbeda tiap baris,
  // jadi rata-rata dan totalnya tidak berarti apa-apa.
  if (isi.filter((b) => b.some((s) => typeof s === 'string' && /^[a-z][.)]\s/.test(s))).length >= 2)
    return [];

  const nilai = kolom.map((_, i) => isi.map((b) => angka(b[i] ?? null)));
  const berupaAngka = nilai.map(
    (n) =>
      !n.includes(JANGGAL) && n.filter((x) => typeof x === 'number').length >= Math.max(2, isi.length / 2),
  );
  // Nama baris diambil dari kolom teks dengan isi paling beragam, biasanya nama daerah atau nama tempat.
  let label = -1;
  let beragam = 0;
  kolom.forEach((_, i) => {
    if (berupaAngka[i]) return;
    // Harus ada hurufnya; cap waktu dan angka yang ditulis sebagai teks bukan nama.
    const n = new Set(
      isi
        .map((b) => b[i])
        .filter((s) => typeof s === 'string' && /[a-z]{2}/i.test(s) && !/^\d{4}-\d\d-\d\d/.test(s)),
    ).size;
    if (n > beragam) [label, beragam] = [i, n];
  });
  const nama = (baris: number) => {
    const s = label < 0 ? null : isi[baris]![label];
    return s === null || s === undefined ? null : String(s).slice(0, 80);
  };

  const hasil: RingkasanKolom[] = [];
  for (const [i, k] of kolom.entries()) {
    if (hasil.length >= MAKS_KOLOM) break;
    const daun = k.split(PEMISAH_KELOMPOK).at(-1)!.trim();
    if (!berupaAngka[i] || BUKAN_UKURAN.test(daun)) continue;
    const n = nilai[i] as (number | null)[];
    const ada = n.filter((x) => x !== null);
    if (ada.every((x) => Number.isInteger(x) && x >= 1900 && x <= 2100)) continue;
    const iTotal = TIDAK_DIJUMLAH.test(k) ? null : barisTotal(n);
    if (iTotal !== null) return { ulangTanpa: isi[iTotal]! };
    if (ada.length === isi.length && ada.every((x, j) => x === ada[0]! + j)) continue;
    let min = Infinity;
    let maks = -Infinity;
    let total = 0;
    let iMin = 0;
    let iMaks = 0;
    n.forEach((x, j) => {
      if (x === null) return;
      total += x;
      if (x < min) [min, iMin] = [x, j];
      if (x > maks) [maks, iMaks] = [x, j];
    });
    hasil.push({
      kolom: k,
      jumlahNilai: ada.length,
      min,
      minPada: nama(iMin),
      maks,
      maksPada: nama(iMaks),
      rataRata: rapi(total / ada.length),
      total: TIDAK_DIJUMLAH.test(k) ? null : rapi(total),
    });
  }
  return hasil;
}
