/**
 * Pencarian langsung tanpa model: kata kunci di kalimat pendek seperti "cabai jatim" atau "maghrib surabaya"
 * diterjemahkan ke satu panggilan tool MCP. Aturannya sengaja sederhana dan bisa ditebak; untuk pertanyaan
 * yang lebih bebas, pakai Konsol yang lewat model.
 */

export type Tafsiran =
  | {
      tool: string;
      argumen: Record<string, unknown>;
      /** Kata kunci ini mungkin hanya nama daerah. Kalau memang ada daerahnya, cari_wilayah lebih tepat. */
      mungkinWilayah?: string;
    }
  | { tool: null; pesan: string };

const PROVINSI: [string[], string][] = [
  [['jatim', 'jawa timur'], 'Jawa Timur'],
  [['jateng', 'jawa tengah'], 'Jawa Tengah'],
  [['jabar', 'jawa barat'], 'Jawa Barat'],
  [['diy', 'jogja', 'yogya', 'yogyakarta', 'jogjakarta'], 'Yogyakarta'],
  [['dki', 'dki jakarta'], 'Jakarta'],
  [['banten'], 'Banten'],
  [['bali'], 'Bali'],
  [['ntb', 'nusa tenggara barat'], 'Nusa Tenggara Barat'],
  [['ntt', 'nusa tenggara timur'], 'Nusa Tenggara Timur'],
  [['aceh', 'nad'], 'Aceh'],
  [['sumut', 'sumatera utara', 'sumatra utara'], 'Sumatera Utara'],
  [['sumbar', 'sumatera barat', 'sumatra barat'], 'Sumatera Barat'],
  [['sumsel', 'sumatera selatan', 'sumatra selatan'], 'Sumatera Selatan'],
  [['riau'], 'Riau'],
  [['kepri', 'kepulauan riau'], 'Kepulauan Riau'],
  [['jambi'], 'Jambi'],
  [['bengkulu'], 'Bengkulu'],
  [['lampung'], 'Lampung'],
  [['babel', 'bangka belitung'], 'Bangka Belitung'],
  [['kalbar', 'kalimantan barat'], 'Kalimantan Barat'],
  [['kalteng', 'kalimantan tengah'], 'Kalimantan Tengah'],
  [['kalsel', 'kalimantan selatan'], 'Kalimantan Selatan'],
  [['kaltim', 'kalimantan timur'], 'Kalimantan Timur'],
  [['kaltara', 'kalimantan utara'], 'Kalimantan Utara'],
  [['sulut', 'sulawesi utara'], 'Sulawesi Utara'],
  [['sulteng', 'sulawesi tengah'], 'Sulawesi Tengah'],
  [['sulsel', 'sulawesi selatan'], 'Sulawesi Selatan'],
  [['sultra', 'sulawesi tenggara'], 'Sulawesi Tenggara'],
  [['sulbar', 'sulawesi barat'], 'Sulawesi Barat'],
  [['gorontalo'], 'Gorontalo'],
  [['malut', 'maluku utara'], 'Maluku Utara'],
  [['maluku'], 'Maluku'],
  [['papua barat daya'], 'Papua Barat Daya'],
  [['papua barat'], 'Papua Barat'],
  [['papua selatan'], 'Papua Selatan'],
  [['papua tengah'], 'Papua Tengah'],
  [['papua pegunungan'], 'Papua Pegunungan'],
  [['papua'], 'Papua'],
];

const KOMODITAS: [string, string][] = [
  ['beras', 'beras'],
  ['cabai', 'cabai'],
  ['cabe', 'cabai'],
  ['bawang merah', 'bawang merah'],
  ['bawang putih', 'bawang putih'],
  ['bawang', 'bawang'],
  ['daging sapi', 'daging sapi'],
  ['daging ayam', 'daging ayam'],
  ['daging', 'daging'],
  ['ayam', 'ayam'],
  ['sapi', 'sapi'],
  ['telur', 'telur'],
  ['gula', 'gula'],
  ['minyak', 'minyak'],
  ['jagung', 'jagung'],
  ['kedelai', 'kedelai'],
  ['tepung', 'tepung'],
  ['garam', 'garam'],
  ['ikan', 'ikan'],
  ['gabah', 'gabah'],
];

/** Urutan penting: nama yang lebih panjang ("dolar singapura") dicek sebelum yang pendek ("dolar"). */
const MATA_UANG: [string, string][] = [
  ['dolar singapura', 'SGD'],
  ['dollar singapura', 'SGD'],
  ['dolar australia', 'AUD'],
  ['dolar hongkong', 'HKD'],
  ['dolar hong kong', 'HKD'],
  ['dolar kanada', 'CAD'],
  ['dolar amerika', 'USD'],
  ['dolar as', 'USD'],
  ['dolar', 'USD'],
  ['dollar', 'USD'],
  ['euro', 'EUR'],
  ['yen', 'JPY'],
  ['ringgit', 'MYR'],
  ['won', 'KRW'],
  ['yuan', 'CNY'],
  ['renminbi', 'CNY'],
  ['poundsterling', 'GBP'],
  ['pound', 'GBP'],
  ['baht', 'THB'],
  ['franc', 'CHF'],
  ['rupee', 'INR'],
  ['peso', 'PHP'],
  ['rupiah', 'IDR'],
];
const KODE_UANG =
  /\b(usd|eur|jpy|sgd|myr|aud|cny|krw|gbp|thb|chf|inr|php|hkd|cad|nzd|idr|sek|nok|dkk|try|zar|brl|mxn)\b/;

const BULAN = [
  ['januari', 'jan'],
  ['februari', 'feb'],
  ['maret', 'mar'],
  ['april', 'apr'],
  ['mei'],
  ['juni', 'jun'],
  ['juli', 'jul'],
  ['agustus', 'agu', 'agt'],
  ['september', 'sep', 'sept'],
  ['oktober', 'okt'],
  ['november', 'nov'],
  ['desember', 'des'],
];

/** Kata yang dibuang saat mengambil nama tempat dari sisa kalimat. */
const KATA_ISI = new Set(
  (
    'di ke dari untuk yang apa saja berapa gimana bagaimana ada hari ini besok lusa sekarang jam pukul ' +
    'jadwal waktu harga cuaca prakiraan hujan suhu tidak nggak gak ya dong deh sih tolong cek lihat info ' +
    'sholat shalat salat imsak imsakiyah subuh dzuhur zuhur ashar asar maghrib magrib isya terbit dhuha ' +
    'bulan sebulan penuh minggu kode wilayah daftar semua cari peringatan dini ekstrem kecamatan kelurahan desa nya ' +
    'tanggal tahun dan atau yg dgn dengan'
  ).split(' '),
);

const ada = (teks: string, pola: RegExp) => pola.test(teks);
const judul = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

function cariProvinsi(teks: string): { nama: string; cocok: string } | null {
  let terbaik: { nama: string; cocok: string } | null = null;
  for (const [alias, nama] of PROVINSI) {
    for (const a of alias) {
      if (new RegExp(`\\b${a}\\b`).test(teks) && (!terbaik || a.length > terbaik.cocok.length)) {
        terbaik = { nama, cocok: a };
      }
    }
  }
  return terbaik;
}

function cariBulan(teks: string, hariIni: string): string | null {
  for (const [i, nama] of BULAN.entries()) {
    const m = teks.match(new RegExp(`\\b(${nama.join('|')})\\b(?:\\s+(\\d{4}))?`));
    if (m) return `${m[2] ?? hariIni.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`;
  }
  return null;
}

function akhirBulan(bulan: string): string {
  const [y, m] = bulan.split('-').map(Number) as [number, number];
  return `${bulan}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** Sisa kalimat setelah kata kunci dan kata isi dibuang, sebagai nama tempat. */
function sisa(teks: string, buang: string[] = []): string {
  let t = ` ${teks} `;
  for (const b of buang) t = t.replace(new RegExp(`\\b${b}\\b`, 'g'), ' ');
  return t
    .split(/\s+/)
    .filter((w) => w && !KATA_ISI.has(w) && !/^\d+$/.test(w))
    .join(' ')
    .trim();
}

function jumlahUang(teks: string): number {
  const m = teks.match(/(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k|miliar|m)?\b/);
  if (!m) return 1;
  const n = Number(m[1]!.replace(',', '.'));
  const kali = { juta: 1e6, jt: 1e6, ribu: 1e3, rb: 1e3, k: 1e3, miliar: 1e9, m: 1e9 }[m[2] ?? ''] ?? 1;
  return n * kali;
}

function mataUangDi(teks: string): string[] {
  const hasil: { kode: string; posisi: number }[] = [];
  let t = teks;
  for (const [nama, kode] of MATA_UANG) {
    const i = t.search(new RegExp(`\\b${nama}\\b`));
    if (i >= 0) {
      hasil.push({ kode, posisi: i });
      t = t.replace(new RegExp(`\\b${nama}\\b`), ' '.repeat(nama.length));
    }
  }
  for (const m of t.matchAll(new RegExp(KODE_UANG, 'g'))) {
    hasil.push({ kode: m[1]!.toUpperCase(), posisi: m.index ?? 0 });
  }
  return hasil.sort((a, b) => a.posisi - b.posisi).map((h) => h.kode);
}

/**
 * Kata yang menandakan statistik, bukan harga hari ini: "produksi beras" dan "populasi sapi" bukan pertanyaan
 * untuk harga_pangan, dan "jumlah hotel bali" bukan nama wilayah.
 */
const STATISTIK =
  /\b(data|dataset|statistik|jumlah|produksi|populasi|luas|panen|konsumsi|persentase|indeks|angka|anggaran|realisasi|peternak|nelayan)\b/;

/** Singkatan provinsi ditulis lengkap, karena portal mencocokkan kata apa adanya. */
function kunciDataset(teks: string): string {
  let t = teks;
  for (const [alias, nama] of PROVINSI) {
    for (const a of alias) {
      if (a !== nama.toLowerCase() && !nama.toLowerCase().includes(a))
        t = t.replace(new RegExp(`\\b${a}\\b`, 'g'), nama.toLowerCase());
    }
  }
  return t.slice(0, 120);
}

const CONTOH =
  'Coba misalnya "cabai jatim", "cuaca sleman", "maghrib surabaya", "kurs usd", "libur mei 2027", ' +
  '"gempa dirasakan", atau topik apa saja seperti "teknologi" dan "stunting".';

export function tafsirkan(masukan: string, hariIni: string): Tafsiran {
  const teks = masukan
    .toLowerCase()
    .replace(/[^a-z0-9.,\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!teks) return { tool: null, pesan: `Ketik sesuatu. ${CONTOH}` };
  const provinsi = cariProvinsi(teks);

  if (ada(teks, /\b(status|sinkron|sinkronisasi)\b/)) return { tool: 'status_data', argumen: {} };

  const dataset: Tafsiran = { tool: 'ambil_dataset', argumen: { kataKunci: kunciDataset(teks) } };
  // "jumlah penduduk sleman" ada di data wilayah. Kalau sisanya ternyata bukan nama daerah ("penduduk miskin"),
  // server mencarinya sebagai dataset.
  if (ada(teks, /\b(penduduk|populasi|luas wilayah|luas daerah)\b/)) {
    const tempat = sisa(teks, [
      'penduduk',
      'populasi',
      'luas',
      'daerah',
      'jumlah',
      'data',
      'indonesia',
      'per',
      'provinsi',
      'se',
    ]);
    if (!tempat) return { tool: 'cari_wilayah', argumen: {} };
    if (tempat.split(' ').length <= 3)
      return { ...dataset, mungkinWilayah: judul(cariProvinsi(tempat)?.nama ?? tempat) };
  }
  if (ada(teks, STATISTIK) && !ada(teks, /\b(hari kerja|kurs|gempa|cuaca|libur)\b/)) return dataset;

  if (ada(teks, /\b(peringatan|ekstrem|ekstrim|nowcast)\b/)) {
    const wilayah = provinsi?.nama ?? judul(sisa(teks, ['cuaca']));
    return { tool: 'peringatan_cuaca', argumen: wilayah ? { wilayah } : {} };
  }

  if (ada(teks, /\b(cuaca|hujan|prakiraan|suhu)\b/)) {
    const lokasi = sisa(teks);
    if (!lokasi) return { tool: null, pesan: 'Sebutkan kota atau kabupatennya, misalnya "cuaca sleman".' };
    return { tool: 'prakiraan_cuaca', argumen: { lokasi: judul(lokasi) } };
  }

  if (
    ada(
      teks,
      /\b(sholat|shalat|salat|imsak|imsakiyah|subuh|dzuhur|zuhur|ashar|asar|maghrib|magrib|isya|buka puasa)\b/,
    )
  ) {
    const kota = sisa(teks, ['buka puasa', ...BULAN.flat()]);
    if (!kota) return { tool: null, pesan: 'Sebutkan kotanya, misalnya "maghrib surabaya".' };
    const bulan =
      cariBulan(teks, hariIni) ??
      (ada(teks, /\b(sebulan|imsakiyah|bulan ini)\b/) ? hariIni.slice(0, 7) : null);
    return { tool: 'jadwal_sholat', argumen: { kota: judul(kota), ...(bulan ? { bulan } : {}) } };
  }

  const komoditas = KOMODITAS.filter(([k]) => new RegExp(`\\b${k}\\b`).test(teks));
  if (komoditas.length || ada(teks, /\b(harga|pangan|sembako|bahan pokok)\b/)) {
    // "bawang merah" sudah mencakup "bawang"; buang kata yang lebih pendek kalau tercakup.
    const daftar = [...new Set(komoditas.map(([, k]) => k))].filter(
      (k, _, semua) => !semua.some((lain) => lain !== k && lain.includes(k)),
    );
    const produsen = ada(teks, /\b(petani|produsen|gabah)\b/);
    return {
      tool: 'harga_pangan',
      argumen: {
        ...(daftar.length ? { komoditas: daftar.length === 1 ? daftar[0] : daftar } : {}),
        ...(provinsi ? { provinsi: provinsi.nama } : {}),
        tingkat: produsen ? 'produsen' : 'konsumen',
      },
    };
  }

  const uang = mataUangDi(teks);
  if (uang.length || ada(teks, /\b(kurs|valas|tukar)\b/)) {
    let [dari, ke] = uang.length >= 2 ? [uang[0]!, uang[1]!] : [uang[0] ?? 'USD', 'IDR'];
    if (dari === 'IDR' && uang.length === 1) [dari, ke] = ['USD', 'IDR'];
    if (ada(teks, /\b(riwayat|pergerakan|grafik|tren|naik turun)\b/)) {
      const bulan = cariBulan(teks, hariIni);
      const mulai = bulan
        ? `${bulan}-01`
        : new Date(Date.parse(`${hariIni}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
      const sampai = bulan ? akhirBulan(bulan) : hariIni;
      return {
        tool: 'riwayat_kurs',
        argumen: { dari, ke, mulai, ...(sampai < hariIni ? { sampai } : {}) },
      };
    }
    const tanggal = teks.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
    return {
      tool: 'kurs',
      argumen: {
        dari,
        ke,
        jumlah: jumlahUang(teks.replace(/\b\d{4}-\d{2}-\d{2}\b/, ' ')),
        ...(tanggal ? { tanggal } : {}),
      },
    };
  }

  if (ada(teks, /\b(hari kerja)\b/)) {
    const bulan = cariBulan(teks, hariIni);
    if (!bulan) return { tool: null, pesan: 'Sebutkan bulannya, misalnya "hari kerja mei 2027".' };
    return {
      tool: 'hitung_hari_kerja',
      argumen: { dari: `${bulan}-01`, sampai: akhirBulan(bulan), cutiBersamaLibur: !ada(teks, /\bswasta\b/) },
    };
  }

  if (ada(teks, /\b(libur|tanggal merah|cuti bersama|cuti)\b/)) {
    const bulan = cariBulan(teks, hariIni);
    const tahun = Number(teks.match(/\b(20\d{2})\b/)?.[1] ?? bulan?.slice(0, 4) ?? hariIni.slice(0, 4));
    return {
      tool: 'libur_nasional',
      argumen: { tahun, ...(bulan ? { bulan: Number(bulan.slice(5)) } : {}) },
    };
  }

  if (ada(teks, /\bgempa\b/)) {
    const daftar = ada(teks, /\b(daftar|m5|dirasakan|terasa|magnitudo|besar)\b/) || provinsi;
    if (!daftar) return { tool: 'gempa_terbaru', argumen: {} };
    return {
      tool: 'daftar_gempa',
      argumen: {
        jenis: ada(teks, /\b(dirasakan|terasa)\b/) ? 'dirasakan' : 'm5',
        ...(provinsi ? { wilayah: provinsi.nama } : {}),
      },
    };
  }

  const nama = sisa(teks);
  if (nama && ada(teks, /\bkode\b|^(daftar |semua )?(kecamatan|kelurahan|desa|kabupaten|kota) /)) {
    return { tool: 'cari_wilayah', argumen: { nama: judul(nama) } };
  }
  if (teks.length < 2) return { tool: null, pesan: `Terlalu pendek. ${CONTOH}` };
  // Semua yang lain dicari di katalog dataset pemerintah.
  return { ...dataset, ...(nama && nama.split(' ').length <= 3 ? { mungkinWilayah: judul(nama) } : {}) };
}
