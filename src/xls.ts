/**
 * Pembaca minimal untuk Excel lama (.xls, format BIFF8 di dalam wadah OLE2). Masih banyak dipakai di portal
 * data daerah. Yang dibaca hanya nilai sel: teks, angka, tanggal, dan hasil rumus yang tersimpan di berkas.
 */

import type { Mentah, Sel } from './rapikan.js';

export class XlsTidakTerbaca extends Error {}

const UJUNG = 0xfffffffa; // Di atas ini penanda khusus (bebas, akhir rantai), bukan nomor sektor.

/** Ambil satu stream dari wadah OLE2. */
function bacaStream(byte: Uint8Array, nama: string[]): Uint8Array | null {
  const v = new DataView(byte.buffer, byte.byteOffset, byte.byteLength);
  const u32 = (i: number) => v.getUint32(i, true);
  const ukuran = 1 << v.getUint16(30, true);
  const ukuranMini = 1 << v.getUint16(32, true);
  const awalSektor = (s: number) => (s + 1) * ukuran;
  const perSektor = ukuran / 4;

  const sektorFat: number[] = [];
  for (let i = 0; i < 109; i++) if (u32(76 + i * 4) < UJUNG) sektorFat.push(u32(76 + i * 4));
  for (let s = u32(68), n = 0; s < UJUNG && n < u32(72); n++) {
    for (let i = 0; i < perSektor - 1; i++) {
      const f = u32(awalSektor(s) + i * 4);
      if (f < UJUNG) sektorFat.push(f);
    }
    s = u32(awalSektor(s) + (perSektor - 1) * 4);
  }
  const fat = (s: number) => u32(awalSektor(sektorFat[Math.floor(s / perSektor)]!) + (s % perSektor) * 4);

  const rantai = (mulai: number): Uint8Array => {
    const potongan: Uint8Array[] = [];
    // Batas jumlah sektor mencegah rantai yang melingkar di berkas rusak.
    for (let s = mulai, n = 0; s < UJUNG && n <= byte.length / ukuran; s = fat(s), n++)
      potongan.push(byte.subarray(awalSektor(s), awalSektor(s) + ukuran));
    return gabung(potongan);
  };

  const direktori = rantai(u32(48));
  const d = new DataView(direktori.buffer, direktori.byteOffset, direktori.byteLength);
  const entri: { nama: string; mulai: number; panjang: number }[] = [];
  for (let i = 0; i + 128 <= direktori.length; i += 128) {
    const panjangNama = d.getUint16(i + 64, true);
    if (panjangNama < 2 || panjangNama > 64) continue;
    entri.push({
      nama: new TextDecoder('utf-16le').decode(direktori.subarray(i, i + panjangNama - 2)),
      mulai: d.getUint32(i + 116, true),
      panjang: d.getUint32(i + 120, true),
    });
  }
  const akar = entri[0];
  const cari = entri.find((e) => nama.includes(e.nama));
  if (!cari || !akar) return null;
  if (cari.panjang >= u32(56)) return rantai(cari.mulai).subarray(0, cari.panjang);

  // Stream kecil disimpan di "mini stream" milik entri akar, dengan FAT sendiri.
  const mini = rantai(akar.mulai);
  const miniFat = rantai(u32(60));
  const m = new DataView(miniFat.buffer, miniFat.byteOffset, miniFat.byteLength);
  const potongan: Uint8Array[] = [];
  for (let s = cari.mulai, n = 0; s < UJUNG && n <= mini.length / ukuranMini; n++) {
    potongan.push(mini.subarray(s * ukuranMini, (s + 1) * ukuranMini));
    s = m.getUint32(s * 4, true);
  }
  return gabung(potongan).subarray(0, cari.panjang);
}

function gabung(potongan: Uint8Array[]): Uint8Array {
  const hasil = new Uint8Array(potongan.reduce((n, p) => n + p.length, 0));
  let posisi = 0;
  for (const p of potongan) {
    hasil.set(p, posisi);
    posisi += p.length;
  }
  return hasil;
}

const u16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const u32 = (b: Uint8Array, i: number) => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0;
const f64 = (b: Uint8Array, i: number) => new DataView(b.buffer, b.byteOffset + i, 8).getFloat64(0, true);

/** Teks dengan satu atau dua byte per huruf, tergantung bit pertama di byte tanda. */
function huruf(b: Uint8Array, i: number, jumlah: number, lebar: boolean): string {
  return lebar
    ? new TextDecoder('utf-16le').decode(b.subarray(i, i + jumlah * 2))
    : new TextDecoder('latin1').decode(b.subarray(i, i + jumlah));
}

/**
 * Tabel teks bersama. Record Excel maksimal sekitar 8 KB, jadi tabel panjang dilanjutkan di record CONTINUE.
 * Kalau terpotong di tengah teks, potongan berikutnya diawali lagi dengan byte tanda.
 */
function bacaSst(record: Uint8Array[]): string[] {
  const hasil: string[] = [];
  const jumlah = u32(record[0]!, 4);
  let r = 0;
  let i = 8;
  const pastikan = () => {
    while (r < record.length && i >= record[r]!.length) {
      i -= record[r]!.length;
      r++;
    }
    return r < record.length;
  };
  while (hasil.length < jumlah && pastikan()) {
    let b = record[r]!;
    let sisa = u16(b, i);
    const tanda = b[i + 2]!;
    i += 3;
    let ekor = 0;
    if (tanda & 8) {
      ekor += u16(b, i) * 4;
      i += 2;
    }
    if (tanda & 4) {
      ekor += u32(b, i);
      i += 4;
    }
    let lebar = Boolean(tanda & 1);
    let teks = '';
    while (sisa > 0) {
      if (i >= b.length) {
        b = record[++r]!;
        if (!b) return hasil;
        lebar = Boolean(b[0]! & 1);
        i = 1;
      }
      const ambil = Math.min(sisa, Math.floor((b.length - i) / (lebar ? 2 : 1)));
      if (ambil <= 0) return hasil;
      teks += huruf(b, i, ambil, lebar);
      i += ambil * (lebar ? 2 : 1);
      sisa -= ambil;
    }
    hasil.push(teks);
    i += ekor;
  }
  return hasil;
}

/** Angka ringkas 30 bit: bilangan bulat atau 30 bit teratas dari double, bisa dibagi 100. */
function angkaRk(rk: number): number {
  let n: number;
  if (rk & 2) n = (rk | 0) >> 2;
  else {
    const d = new DataView(new ArrayBuffer(8));
    d.setUint32(4, rk & 0xfffffffc, true);
    n = d.getFloat64(0, true);
  }
  return rk & 1 ? n / 100 : n;
}

/** Semua lembar yang terlihat, masing-masing sebagai baris dan kolom. */
export function bacaXls(
  byte: Uint8Array,
  { maksBaris, maksKolom }: { maksBaris: number; maksKolom: number },
): Mentah[] {
  let buku: Uint8Array | null;
  try {
    buku = bacaStream(byte, ['Workbook']);
  } catch {
    throw new XlsTidakTerbaca('berkas .xls-nya rusak');
  }
  if (!buku) throw new XlsTidakTerbaca('formatnya Excel 95 atau lebih lama yang belum didukung');

  const formatTanggal = new Set<number>([14, 15, 16, 17, 22]);
  const formatXf: number[] = [];
  let string: string[] = [];
  let sejak1904 = false;
  const lembar: Mentah[] = [];
  const tersembunyi = new Set<number>();
  let kini: Mentah | null = null;
  let tungguTeks: [number, number] | null = null;

  const isi = (baris: number, kolom: number, nilai: Sel) => {
    if (!kini || baris >= maksBaris || kolom >= maksKolom) return;
    while (kini.baris.length <= baris) kini.baris.push([]);
    const b = kini.baris[baris]!;
    while (b.length < kolom) b.push(null);
    b[kolom] = nilai;
  };
  const angka = (n: number, xf: number): Sel => {
    if (!Number.isFinite(n)) return null;
    const seri = sejak1904 ? n + 1462 : n;
    if (formatTanggal.has(formatXf[xf] ?? 0) && seri > 0 && seri < 2_958_466)
      return new Date(Math.round((seri - 25569) * 86_400_000)).toISOString().slice(0, 10);
    return Number(n.toPrecision(15));
  };

  for (let i = 0; i + 4 <= buku.length;) {
    const jenis = u16(buku, i);
    const panjang = u16(buku, i + 2);
    const awal = i;
    const d = buku.subarray(i + 4, i + 4 + panjang);
    i += 4 + panjang;
    if (d.length < panjang) break;
    switch (jenis) {
      case 0x0809: // Awal bagian: 0x10 lembar kerja; selain itu pengaturan buku atau grafik.
        kini = null;
        if (u16(d, 2) === 0x10) {
          kini = { baris: [], gabungan: [] };
          if (!tersembunyi.has(awal)) lembar.push(kini);
        }
        break;
      case 0x002f:
        throw new XlsTidakTerbaca('berkasnya dikunci kata sandi');
      case 0x0022:
        sejak1904 = u16(d, 0) === 1;
        break;
      case 0x0085:
        if (d[4]! & 3) tersembunyi.add(u32(d, 0));
        break;
      case 0x041e: {
        const pola = huruf(d, 5, u16(d, 2), Boolean(d[4]! & 1));
        if (/[ymd]/i.test(pola.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))) formatTanggal.add(u16(d, 0));
        break;
      }
      case 0x00e0:
        formatXf.push(u16(d, 2));
        break;
      case 0x00fc: {
        const record = [d];
        while (i + 4 <= buku.length && u16(buku, i) === 0x003c) {
          const n = u16(buku, i + 2);
          record.push(buku.subarray(i + 4, i + 4 + n));
          i += 4 + n;
        }
        string = bacaSst(record);
        break;
      }
      case 0x00fd:
        isi(u16(d, 0), u16(d, 2), string[u32(d, 6)]?.trim() || null);
        break;
      case 0x0204:
        isi(u16(d, 0), u16(d, 2), huruf(d, 9, u16(d, 6), Boolean(d[8]! & 1)).trim() || null);
        break;
      case 0x0203:
        isi(u16(d, 0), u16(d, 2), angka(f64(d, 6), u16(d, 4)));
        break;
      case 0x027e:
        isi(u16(d, 0), u16(d, 2), angka(angkaRk(u32(d, 6)), u16(d, 4)));
        break;
      case 0x00bd:
        for (let k = 0; 4 + (k + 1) * 6 <= panjang - 2; k++)
          isi(u16(d, 0), u16(d, 2) + k, angka(angkaRk(u32(d, 6 + k * 6)), u16(d, 4 + k * 6)));
        break;
      case 0x0205:
        if (!d[7]) isi(u16(d, 0), u16(d, 2), d[6] ? 'ya' : 'tidak');
        break;
      case 0x0006:
        if (u16(d, 12) !== 0xffff) isi(u16(d, 0), u16(d, 2), angka(f64(d, 6), u16(d, 4)));
        else if (d[6] === 0) tungguTeks = [u16(d, 0), u16(d, 2)];
        else if (d[6] === 1) isi(u16(d, 0), u16(d, 2), d[8] ? 'ya' : 'tidak');
        break;
      case 0x00e5: // Sel gabungan: baris awal, baris akhir, kolom awal, kolom akhir.
        for (let k = 0; k < u16(d, 0) && 2 + (k + 1) * 8 <= panjang; k++) {
          const p = 2 + k * 8;
          kini?.gabungan.push([u16(d, p), u16(d, p + 4), u16(d, p + 2), u16(d, p + 6)]);
        }
        break;
      case 0x0207: // Hasil rumus yang berupa teks datang di record sesudahnya.
        if (tungguTeks) isi(...tungguTeks, huruf(d, 3, u16(d, 0), Boolean(d[2]! & 1)).trim() || null);
        tungguTeks = null;
        break;
    }
  }
  return lembar;
}
