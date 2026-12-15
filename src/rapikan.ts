/**
 * Mengubah isi mentah satu lembar kerja menjadi tabel yang bisa dibaca: satu nama untuk tiap kolom, satu hal
 * untuk tiap baris. Berkas instansi umumnya dibuat untuk dicetak, jadi kepalanya bertingkat dengan sel
 * gabungan, ada baris "(1) (2) (3)" di bawahnya, dan catatan lepas di luar tabel.
 */

export type Sel = string | number | null;
/** Sel gabungan: baris awal, kolom awal, baris akhir, kolom akhir (semuanya termasuk). */
export type Gabungan = [number, number, number, number];
export type Mentah = { baris: Sel[][]; gabungan: Gabungan[] };
export type Tabel = {
  judulTabel: string | null;
  /** Kolom di bawah kepala bertingkat ditulis "Kelompok › Kolom". */
  kolom: string[];
  baris: Sel[][];
  /** Keterangan di bawah tabel, dan apa saja yang tidak ikut ditampilkan. */
  catatan?: string[];
};

export const PEMISAH_KELOMPOK = ' › ';
/** Kepala tabel paling dalam yang masih wajar; lebih dari ini hampir pasti sudah masuk isi. */
const MAKS_KEPALA = 6;

const bersih = (s: Sel | undefined) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    // "Protes- tan": kata yang dipatah supaya muat di kolom cetak.
    .replace(/([a-z])- (?!dan |atau )([a-z])/g, '$1$2')
    // "U r a i a n": huruf yang direnggangkan sebagai hiasan.
    .replace(/(?<!\S)(?:[a-z] ){3,}[a-z](?!\S)|^N O$/gi, (s) => s.replace(/ /g, ''))
    .trim();
const terisi = (b: Sel[]) => b.filter((s) => s !== null).length;
const tahun = (s: Sel) => /^(19|20)\d\d\*{0,2}$/.test(bersih(s));
const berupaAngka = (s: Sel) => typeof s === 'number' || /^-?[\d.,]*\d%?$/.test(s ?? '');
/** Penanda butir seperti "a.", "1)", atau "IV". */
const BUTIR = /^[-–•]$/;
const PENANDA = /^((\d{1,3}|[a-z]|[ivx]{1,5})\s?[.)]?|[-–•])$/i;
const satuan = (s: Sel) => typeof s === 'string' && /^\([^)]*[a-z%²³][^)]*\)$/i.test(s) && s.length <= 25;

/** "Tabel 4.5 | Banyaknya ..." atau "Bulan : | Juli": keterangan di atas tabel, bukan kepalanya. */
const barisJudul = (b: Sel[]) =>
  /^(tabel|table|lampiran)\b/i.test(bersih(b.find((s) => s !== null))) ||
  (terisi(b) <= 2 && b.some((s) => typeof s === 'string' && /:$/.test(s))) ||
  b.includes(':');

/** Sebagian berkas langsung mulai dari data, jadi baris pertamanya bukan kepala tabel. */
function tanpaKepala(isi: Sel[][], i: number): boolean {
  const ini = isi[i]!.filter((s) => s !== null);
  const angka = ini.filter((s) => berupaAngka(s) && !tahun(s));
  // "No | Keterangan | Satuan | 24 | 25 | 26" tetap kepala: nomornya berurutan ke samping.
  const berurutan = angka.every((s, j) => j === 0 || Number(s) === Number(angka[j - 1]) + 1);
  return angka.length >= 2 && (!berurutan || bersih(isi[i + 1]?.[0]) === String(Number(isi[i]![0]) + 1));
}

/** Baris "(1) (2) (3)" di bawah kepala. Excel sering menyimpan "(1)" sebagai -1. */
function barisNomor(isi: Sel[][], i: number): boolean {
  const nomor = isi[i]!.filter((s) => s !== null).map(
    (s) => bersih(s).match(/^[(-]?(\d{1,2})\)?(\s*=.*)?$/)?.[1],
  );
  if (nomor.length < 3 || nomor.length > 99 || nomor.includes(undefined)) return false;
  if (isi[i]!.every((s) => s === null || /^\(\d{1,2}\)$/.test(bersih(s)))) return true;
  const n = nomor.map(Number);
  // Penomorannya sering terlewat atau dobel: 1, 2, 3, 3, 4.
  const lompat = n.filter((x, j) => j > 0 && x !== n[j - 1]! + 1);
  if (n[0]! > 2 || n.some((x, j) => j > 0 && (x < n[j - 1]! || x > n[j - 1]! + 2))) return false;
  if (lompat.length > (n.length >= 5 ? 2 : 0)) return false;
  // Baris data pertama juga bisa berbunyi "1, 2, 3"; bedanya, baris sesudahnya bernomor 2.
  const awal = isi[i]!.findIndex((s) => s !== null);
  return bersih(isi[i + 1]?.[awal]) !== String(n[0]! + 1);
}

/** Buang baris kosong, dan sesuaikan letak sel gabungannya. */
function padatkan({ baris, gabungan }: Mentah): Mentah {
  const letak: number[] = [];
  const isi = baris.filter((b, i) => b.some((s) => s !== null) && letak.push(i));
  const hasil: Gabungan[] = [];
  for (const [b1, k1, b2, k2] of gabungan) {
    if ((baris[b1]?.[k1] ?? null) === null) continue;
    const awal = cariLetak(letak, b1);
    let akhir = awal;
    while (letak[akhir + 1] !== undefined && letak[akhir + 1]! <= b2) akhir++;
    hasil.push([awal, k1, akhir, k2]);
  }
  return { baris: isi, gabungan: hasil };
}

function cariLetak(letak: number[], x: number): number {
  let a = 0;
  let b = letak.length;
  while (a < b) {
    const t = (a + b) >> 1;
    if (letak[t]! < x) a = t + 1;
    else b = t;
  }
  return a;
}

/** Baris pertama dan terakhir kepala tabel, dan baris pertama isinya. */
function cariKepala(isi: Sel[][], gabungan: Gabungan[]): { atas: number; bawah: number; badan: number } {
  const jumlah = isi.map(terisi);
  const lebar = [...jumlah].sort((a, b) => a - b)[Math.floor(jumlah.length * 0.75)]!;
  const cukup = Math.max(1, Math.ceil(lebar * 0.6));
  const melebar = (i: number) => gabungan.filter(([b1, k1, , k2]) => b1 === i && k2 > k1);
  const menurunLewat = (i: number) => gabungan.some(([b1, , b2]) => b1 <= i && b2 > i);

  // Sel gabungan mengisi semua kolom di bawahnya. Judul juga sering digabung selebar tabel, tapi sendirian.
  const cakupan = jumlah.map((n, i) =>
    n < 2 || i > 60 ? n : n + melebar(i).reduce((a, [, k1, , k2]) => a + (k2 - k1), 0),
  );
  const calon = (lewatiJudul: boolean) =>
    cakupan.findIndex((n, i) => n >= cukup && i < isi.length - 1 && !(lewatiJudul && barisJudul(isi[i]!)));
  let atas = calon(true);
  if (atas < 0 || atas > 15) atas = Math.max(0, calon(false));

  const iNomor = isi.slice(0, atas + MAKS_KEPALA + 1).findIndex((_, i) => i > 0 && barisNomor(isi, i));
  if (iNomor >= 0 && iNomor <= atas) atas = iNomor - 1;

  let bawah = atas;
  if (iNomor < 0 && tanpaKepala(isi, atas)) return { atas, bawah: atas - 1, badan: atas };
  for (let naik = 0; naik < 4 && atas > 0 && !barisJudul(isi[atas - 1]!); naik++) {
    const i = atas - 1;
    const ada = isi[i]!.map((s, k) => [s, k] as const).filter(([s]) => s !== null);
    const pendek = ada.every(
      ([s]) => bersih(s).length <= 60 && !/^(tabel|table|lampiran|sumber)\b/i.test(bersih(s)),
    );
    const diCelah = ada.some(([, k]) => (isi[atas]![k] ?? null) === null);
    const kelompok = melebar(i).some(([, k1]) => k1 > 0);
    const satu = ada.length === 1 && (kelompok || (diCelah && bersih(ada[0]![0]).split(' ').length <= 2));
    if (!(menurunLewat(i) && ada.length > 1) && !(pendek && (ada.length > 1 ? diCelah || kelompok : satu)))
      break;
    if (iNomor < 0 && ada.some(([s]) => typeof s === 'number' && !tahun(s))) break;
    // Sel gabungan yang juga membawahi kolom pertama adalah judul, misalnya "DATA TEKNIS" di atas "No".
    const pertama = isi[atas]!.findIndex((s) => s !== null);
    const paling = ada[0]![1];
    if (paling <= pertama && melebar(i).some(([, k1]) => k1 === paling)) break;
    atas = i;
  }

  if (iNomor > atas) return { atas, bawah: iNomor - 1, badan: iNomor + 1 };
  while (bawah - atas < MAKS_KEPALA && bawah + 2 < isi.length) {
    const j = bawah + 1;
    const ada = isi[j]!.map((s, k) => [s, k] as const).filter(([s]) => s !== null);
    const tanpaAngka = ada.every(([s]) => !berupaAngka(s) || tahun(s));
    const dalamGabungan = gabungan.some(([b1, , b2]) => b1 >= atas && b1 < j && b2 >= j);
    const kolomPertama = isi[atas]!.findIndex((s) => s !== null);
    const celah = ada.some(
      ([, k]) =>
        k > kolomPertama &&
        ((isi[bawah]![k] ?? null) === null || melebar(bawah).some(([, k1, , k2]) => k >= k1 && k <= k2)),
    );
    const lanjut =
      ada.every(([s]) => satuan(s)) ||
      (tanpaAngka && dalamGabungan) ||
      (tanpaAngka &&
        celah &&
        (isi[j]![kolomPertama] ?? null) === null &&
        ada.every(([s]) => bersih(s).length <= 80));
    if (!lanjut) break;
    bawah = j;
  }
  return { atas, bawah, badan: bawah + 1 };
}

/** Satu nama per kolom dari kepala yang mungkin bertingkat. */
function namaKolom(kepala: Sel[][], gabungan: Gabungan[], atas: number, lebar: number): string[] {
  const tingkat = kepala.map((b) => Array.from({ length: lebar }, (_, k) => bersih(b[k]) || null));
  const rentang = kepala.map(() => new Array<number>(lebar).fill(-1));
  for (const [b1, k1, , k2] of gabungan) {
    const t = b1 - atas;
    if (t < 0 || t >= kepala.length || k2 === k1) continue;
    for (let k = k1; k <= Math.min(k2, lebar - 1); k++) {
      tingkat[t]![k] = tingkat[t]![k1]!;
      rentang[t]![k] = k1;
    }
  }
  // CSV tidak menyimpan sel gabungan: kelompok hanya tertulis di kolom pertamanya, sisanya kosong.
  const adaDiBawah = (t: number, k: number) => tingkat.slice(t + 1).some((b) => b[k] !== null);
  for (let t = 0; t < tingkat.length - 1; t++) {
    for (let k = 1; k < lebar; k++) {
      // Lewati kolom sela yang tidak punya tulisan sama sekali di kepalanya.
      let p = k - 1;
      while (p > 0 && tingkat.every((b) => b[p] === null)) p--;
      if (tingkat[t]![k] !== null || tingkat[t]![p] === null) continue;
      const diAtas = tingkat.slice(0, t).some((b, u) => b[k] !== null && b[k] !== tingkat[u]![p]);
      const kiri = rentang[t]![p]!;
      const dariGabungan = gabungan.some(([b1, k1]) => b1 - atas === t && k1 === kiri);
      if (diAtas || dariGabungan || !adaDiBawah(t, k) || !adaDiBawah(t, p)) continue;
      tingkat[t]![k] = tingkat[t]![p]!;
      rentang[t]![k] = kiri < 0 ? p : kiri;
      rentang[t]![p] = rentang[t]![k]!;
    }
  }
  return Array.from({ length: lebar }, (_, k) => {
    let nama = '';
    let pemisah = '';
    for (const [t, b] of tingkat.entries()) {
      const s = b[k];
      if (s === null || s === undefined || s === 'null') continue;
      if (nama !== s && !nama.endsWith(PEMISAH_KELOMPOK + s)) {
        nama += nama ? (satuan(s) ? ' ' : pemisah) + s : s;
      }
      // Teks di atas satu kolom saja adalah nama yang dipatah ke baris berikutnya, bukan kelompok.
      pemisah = rentang[t]![k]! >= 0 ? PEMISAH_KELOMPOK : ' ';
    }
    return nama;
  });
}

const LABEL =
  /^(no|nomor|nama|kecamatan|kelurahan|desa|kabupaten|provinsi|puskesmas|bulan|jenis|uraian|lokasi|kode)\b/i;

const JUDUL = /\b(kabupaten|kota|kecamatan|provinsi|tahun|menurut)\b.*\b(19|20)\d\d\b/i;

/**
 * Judul yang digabung di atas kolom terlihat seperti kelompok. Bedanya, ia juga membawahi kolom nama baris
 * ("No", "Kecamatan") atau hampir seluruh tabel. Kelompok yang tinggal berisi satu kolom juga disatukan.
 */
function lepasJudul(nama: string[]): { nama: string[]; judul: string[] } {
  const judul: string[] = [];
  const pecah = nama.map((n) => n.split(PEMISAH_KELOMPOK));
  for (let t = 0; t < MAKS_KEPALA; t++) {
    const kelompok = new Map<string, number[]>();
    pecah.forEach((p, k) => p.length > 1 && kelompok.set(p[0]!, [...(kelompok.get(p[0]!) ?? []), k]));
    const ini = [...kelompok].find(
      ([judulnya, anggota]) =>
        anggota.length >= 2 &&
        (anggota.length >= nama.length * 0.85 ||
          (anggota.length >= nama.length / 2 && JUDUL.test(judulnya)) ||
          (anggota.length >= 3 && anggota.some((k) => LABEL.test(pecah[k]!.at(-1)!)))),
    );
    if (!ini) break;
    judul.push(ini[0]);
    for (const k of ini[1]) pecah[k]!.shift();
  }
  const semua = pecah.map((p) => p.join(PEMISAH_KELOMPOK));
  return {
    judul,
    nama: pecah.map((p, k) =>
      p.length > 1 && !semua.some((s, x) => x !== k && s.startsWith(p[0]! + PEMISAH_KELOMPOK))
        ? p.join(' ')
        : semua[k]!,
    ),
  };
}

/**
 * Sesudah daftar kecamatan sering ada baris "2024", "2023", dan seterusnya: jumlah se-kabupaten per tahun.
 * Baris itu diberi nama "Jumlah 2024", tapi hanya kalau yang pertama memang sama dengan jumlah baris di atasnya
 * atau mengikuti baris "Jumlah".
 */
function namaiJumlahTahunan(badan: Sel[][]): void {
  const lebar = badan[0]!.length;
  const k = Array.from({ length: lebar }, (_, i) => i).find(
    (i) => badan.filter((b) => typeof b[i] === 'string' && !berupaAngka(b[i]!)).length > badan.length / 2,
  );
  if (k === undefined) return;
  let awal = badan.length;
  while (awal > 0 && badan[awal - 1]![k] !== null && tahun(badan[awal - 1]![k]!)) awal--;
  if (awal === badan.length || awal < 3) return;
  const jumlahnya = Array.from({ length: lebar }, (_, i) => i).some((i) => {
    const n = badan[awal]![i];
    if (i === k || typeof n !== 'number' || n === 0) return false;
    const total = badan.slice(0, awal).reduce((a, b) => a + (typeof b[i] === 'number' ? b[i] : 0), 0);
    return Math.abs(total - n) <= Math.abs(n) * 0.001;
  });
  if (!jumlahnya && !/^(jumlah|total)\b/i.test(bersih(badan[awal - 1]![k]))) return;
  for (const b of badan.slice(awal)) b[k] = `Jumlah ${b[k]}`;
}

const unik = (nama: string[]) => {
  const pernah = new Map<string, number>();
  return nama.map((n) => {
    const ke = (pernah.get(n) ?? 0) + 1;
    pernah.set(n, ke);
    return ke === 1 ? n : `${n} (${ke})`;
  });
};

/** null kalau tidak ada isi di bawah kepalanya. */
export function rapikan(mentah: Mentah): Tabel | null {
  const { baris: isi, gabungan } = padatkan(mentah);
  if (isi.length < 2) return null;
  const { atas, bawah, badan: mulai } = cariKepala(isi, gabungan);
  if (mulai >= isi.length) return null;
  const lebar = isi.reduce((n, b) => Math.max(n, b.length), 0);
  let nama = namaKolom(isi.slice(atas, bawah + 1), gabungan, atas, lebar);
  let badan = isi.slice(mulai).map((b) => Array.from({ length: lebar }, (_, k) => b[k] ?? null));
  const catatan: string[] = [];
  const adaKepala = bawah >= atas;

  // Nama daerah yang digabung ke bawah berlaku untuk semua barisnya. Angka tidak disalin supaya tidak terhitung dua kali.
  for (const [b1, k1, b2] of gabungan) {
    const s = b1 >= mulai ? badan[b1 - mulai]![k1]! : null;
    if (typeof s !== 'string' || berupaAngka(s)) continue;
    for (let i = b1 + 1; i <= b2; i++) badan[i - mulai]![k1] ??= s;
  }

  // Berkas cetak mengulang kepala tabel di tiap halaman.
  const kepala = new Set(isi.slice(atas, bawah + 1).map((b) => JSON.stringify(b.filter((s) => s !== null))));
  badan = badan.filter((b, i) => {
    const s = b.filter((x) => x !== null);
    return (
      !(s.length > 1 && kepala.has(JSON.stringify(s))) && !(i > 0 && s.length > 3 && barisNomor(badan, i))
    );
  });

  // Keterangan di bawah tabel: "Sumber: ...", lalu apa pun sesudahnya yang hanya satu sel.
  const iSumber = badan.findIndex(
    (b, i) =>
      i > 0 &&
      /^(sumber|source|keterangan|catatan|ket|note)\b(\s*\/\s*\w+)?\s*[:.]|^\*/i.test(
        bersih(b.find((s) => s !== null)),
      ) &&
      badan.slice(i).every((x) => terisi(x) <= 2),
  );
  if (iSumber > 0) {
    for (const b of badan.splice(iSumber).slice(0, 5)) {
      const s = b
        .filter((x) => x !== null)
        .map(bersih)
        .join(' ');
      // Sesudah sumbernya biasanya tinggal tempat, tanggal, dan nama penanda tangan.
      if (/^(kepala|mengetahui|plt|nip|sekretaris|an\.|a\.n)\b|^[a-z ]+,\s.*\b(19|20)\d\d$/i.test(s)) break;
      // "Sumber: ....... (sebutkan)": formulir yang tidak diisi.
      if (!/:$|…|\.{5,}/.test(s)) catatan.push(s.slice(0, 300));
    }
  }

  const isiKolom = (k: number) => badan.reduce((n, b) => n + (b[k] === null ? 0 : 1), 0);
  const jumlahIsi = Array.from({ length: lebar }, (_, k) => isiKolom(k));
  // Datanya kadang diketik satu kolom di sebelah namanya.
  nama = nama.map((n, k) => {
    const tanpaNama = (x: number) => !nama[x] && jumlahIsi[x]! > 0;
    const tanpaIsi = (x: number) => Boolean(nama[x]) && !jumlahIsi[x];
    if (tanpaNama(k) && tanpaIsi(k - 1)) return nama[k - 1]!;
    if (tanpaNama(k) && tanpaIsi(k + 1) && !tanpaNama(k + 2)) return nama[k + 1]!;
    return tanpaIsi(k) && (tanpaNama(k + 1) || tanpaNama(k - 1)) ? '' : n;
  });
  const kepalaGabungan = (k: number) =>
    gabungan.some(([b1, k1, , k2]) => b1 >= atas && b1 <= bawah && k1 < k && k <= k2);
  const terakhirBernama = nama.findLastIndex((n) => n !== '');
  let dipakai: number[] = [];
  let kosong: string[] = [];
  let lepas = 0;
  for (let k = 0; k < lebar; k++) {
    // Kolom internal CKAN ikut terbawa di sebagian ekspor CSV.
    if (/^_(id|full_text)$/.test(nama[k]!)) continue;
    if (!jumlahIsi[k]) {
      if (nama[k]) kosong.push(nama[k]!);
      continue;
    }
    if (
      adaKepala &&
      !nama[k] &&
      k > terakhirBernama &&
      terakhirBernama >= 0 &&
      jumlahIsi[k]! < badan.length / 2
    ) {
      lepas++;
      continue;
    }
    dipakai.push(k);
  }
  if (!dipakai.length) return null;

  const namaAsli = dipakai.map((k) => nama[k]!);
  const lepasan = lepasJudul(dipakai.map((k) => nama[k]!));
  dipakai.forEach((k, j) => (nama[k] = lepasan.nama[j]!));

  // Satu nama yang membawahi dua kolom: nomor butir dan teksnya, atau teks yang digeser untuk anak butir.
  for (let j = 1; j < dipakai.length;) {
    const kiri = dipakai[j - 1]!;
    const k = dipakai[j]!;
    const senama = nama[k] === '' ? nama[kiri] !== '' : nama[k] === nama[kiri] && kepalaGabungan(k);
    const bentrok = badan.filter((b) => b[kiri] !== null && b[k] !== null);
    const bisa =
      senama &&
      (!bentrok.length ||
        (badan.some((b) => typeof b[k] === 'string' && !berupaAngka(b[k])) &&
          bentrok.every((b) => PENANDA.test(bersih(b[kiri])))) ||
        // Baris jumlah untuk beberapa tahun: "Jumlah" dan "2017" di kolom sebelahnya.
        (nama[k] === '' && badan.every((b) => b[k] === null || tahun(b[k]!))));
    if (!bisa) {
      j++;
      continue;
    }
    for (const b of badan) {
      if (b[k] !== null)
        b[kiri] =
          b[kiri] === null || BUTIR.test(bersih(b[kiri]))
            ? b[k]!
            : `${bersih(b[kiri])}${/^[.)]$/.test(bersih(b[k])) ? '' : ' '}${bersih(b[k])}`;
    }
    dipakai = dipakai.filter((x) => x !== k);
  }

  // Kolom tanpa nama yang hampir kosong berisi catatan tercecer.
  if (adaKepala) {
    const tercecer = dipakai.filter((k) => !nama[k] && isiKolom(k) <= badan.length / 4);
    if (tercecer.length < dipakai.length) {
      lepas += tercecer.length;
      dipakai = dipakai.filter((k) => !tercecer.includes(k));
    }
  }

  badan = badan
    .map((b) => dipakai.map((k) => (typeof b[k] === 'string' ? bersih(b[k]) || null : b[k]!)))
    .filter(
      (b) =>
        b.some((s) => s !== null) && !(terisi(b) === 1 && b.some((s) => /^1 2 3( \d+)*$/.test(bersih(s)))),
    );
  if (!badan.length) return null;

  // Blok tanda tangan di bawah tabel: kolom nama barisnya kosong, isinya hanya satu dua teks.
  const tandaTangan = (b: Sel[]) =>
    b.length > 3 &&
    terisi(b) <= 2 &&
    b.slice(0, 2).every((s) => s === null) &&
    b.every((s) => s === null || !berupaAngka(s));
  let akhir = badan.length;
  while (akhir > 1 && tandaTangan(badan[akhir - 1]!)) akhir--;
  badan.length = akhir;

  // Teks yang dipatah ke baris berikutnya: "yang telah mendapat -" lalu "kan Nomor NPP".
  const sambung: Sel[][] = [];
  for (const b of badan) {
    const sebelum = sambung.at(-1);
    const k = b.findIndex((s) => s !== null);
    const s = b[k];
    const atasnya = sebelum?.[k];
    if (
      dipakai.length > 1 &&
      typeof s === 'string' &&
      typeof atasnya === 'string' &&
      terisi(b) === 1 &&
      /^[a-z]/.test(s) &&
      !/^[a-z]{1,3}[.)]/.test(s)
    ) {
      sebelum![k] = /[a-z]\s?-$/.test(atasnya) ? atasnya.replace(/\s?-$/, '') + s : `${atasnya} ${s}`;
    } else sambung.push(b);
  }
  // Sel "Jumlah" yang digabung dua baris: baris pertamanya kosong.
  badan = sambung.filter(
    (b, i) =>
      !(terisi(b) === 1 && b[0] !== null && sambung[i + 1]?.[0] === b[0] && terisi(sambung[i + 1]!) > 1),
  );

  // Lembar keterangan: "Kode DSSD | 2.23", "Satuan | Orang". Baris pertamanya juga isi, bukan kepala.
  const kunciNilai =
    dipakai.length === 2 && bawah === atas && badan.some((b) => /^satuan$/i.test(bersih(b[0])));
  if (kunciNilai) badan.unshift(dipakai.map((k) => isi[atas]![k] ?? null));
  namaiJumlahTahunan(badan);

  const kolom = unik(
    dipakai.map((k, j) => {
      if (kunciNilai) return j ? 'Isi' : 'Keterangan';
      if (nama[k]) return nama[k]!;
      const s = badan.map((b) => b[j]!).filter((x) => x !== null);
      const nomor = s.filter((x) => /^\d{1,3}\.?$/.test(bersih(x))).length;
      if (j === 0 && dipakai.length > 2 && nomor >= s.length * 0.8) return 'No';
      const teks = s.filter((x) => !berupaAngka(x)).length > s.length / 2;
      const pertama = dipakai
        .slice(0, j)
        .every((x, y) => !nama[x] && badan.every((b) => b[y] === null || berupaAngka(b[y]!)));
      return teks && pertama ? 'Uraian' : '(tanpa nama)';
    }),
  );
  const tampil = new Set(dipakai.map((k) => nama[k]));
  // Kolom sela di bawah kepala yang sama, atau yang hanya tertutup judul gabungan, bukan kolom kosong.
  const daun = (n: string) => n.split(PEMISAH_KELOMPOK).at(-1)!;
  kosong = [...new Set(kosong)].filter(
    (n) =>
      !tampil.has(n) &&
      !namaAsli.some(
        (a) =>
          a.startsWith(n) ||
          daun(a) === daun(n) ||
          a.replaceAll(PEMISAH_KELOMPOK, ' ') === n.replaceAll(PEMISAH_KELOMPOK, ' '),
      ),
  );
  if (kosong.length)
    catatan.push(
      `${kosong.length} kolom tidak diisi instansinya dan tidak ditampilkan: ${kosong.slice(0, 8).join(', ')}${kosong.length > 8 ? `, dan ${kosong.length - 8} lainnya` : ''}.`,
    );
  if (lepas)
    catatan.push(`${lepas} kolom tanpa nama yang isinya tercecer tidak ditampilkan; lihat berkas asli.`);

  const judul = isi
    .slice(0, atas)
    .flatMap((b) => b.filter((s) => s !== null))
    .map(bersih)
    .concat(lepasan.judul)
    .join(' ')
    .slice(0, 300);
  return { judulTabel: judul || null, kolom, baris: badan, ...(catatan.length ? { catatan } : {}) };
}
