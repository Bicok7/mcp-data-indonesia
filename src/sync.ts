import { RateLimitError, type FetchLike } from './http.js';
import { fetchSemuaKursHarian } from './sources/kurs.js';
import { fetchHargaPangan, fetchProvinsiPangan, type Level } from './sources/pangan.js';
import { fetchJadwalSholat, fetchSemuaKotaSholat, type Jadwal } from './sources/sholat.js';
import { fetchProfilWilayah, fetchSemuaWilayah } from './sources/wilayah.js';
import {
  ambilIsi,
  cariDataset,
  cocokPenuh,
  GagalUnduh,
  kataInti,
  urlPublik,
  urutkan,
  type Dataset,
} from './sources/dataset.js';
import type { PenyimpananLokal } from './store.js';

/** Bagian yang ditarik secara bawaan. 'dataset' hanya jalan kalau kata kuncinya diberikan. */
export const BAGIAN = ['wilayah', 'kurs', 'pangan', 'sholat'] as const;
export type Bagian = (typeof BAGIAN)[number] | 'dataset';

export type OpsiSinkron = {
  bagian?: readonly Bagian[];
  kursSejak?: string;
  /** Bulan jadwal sholat yang ditarik, YYYY-MM. Bawaan: bulan ini. */
  bulanSholat?: string[];
  /** Tarik dataset data.go.id yang cocok dengan tiap topik ini, paling banyak maksDataset per topik. */
  dataset?: readonly string[];
  maksDataset?: number;
  hariIni: string;
  lapor?: (p: Laporan) => void;
};

export type Laporan =
  | { jenis: 'mulai'; bagian: Bagian; total: number }
  | { jenis: 'maju'; bagian: Bagian; selesai: number; total: number; gagal: number }
  | { jenis: 'selesai'; bagian: Bagian; jumlah: number; gagal: number; ms: number; alasan?: Alasan }
  | { jenis: 'jeda'; bagian: Bagian; detik: number }
  | { jenis: 'berhenti'; bagian: Bagian; pesan: string }
  | { jenis: 'galat'; bagian: Bagian; pesan: string };

/** Berapa dataset yang gagal untuk tiap sebab, misalnya { 'server tidak menjawab': 12 }. */
export type Alasan = Record<string, number>;

/** Topik yang ditarik untuk `--dataset semua`. Seluruh katalog (700 ribu lebih) terlalu banyak untuk diunduh. */
export const TOPIK_UMUM = (
  'penduduk,kemiskinan,pengangguran,ketenagakerjaan,stunting,gizi,puskesmas,rumah sakit,imunisasi,sekolah,guru,' +
  'siswa,perpustakaan,padi,jagung,sayuran,perkebunan,peternakan,perikanan,hutan,pariwisata,hotel,umkm,koperasi,' +
  'industri,perdagangan,ekspor,investasi,inflasi,pdrb,anggaran,pajak,jalan,kendaraan,angkutan,terminal,teknologi,' +
  'internet,listrik,air bersih,sampah,banjir,bencana,kebakaran,perumahan,kecelakaan,kriminalitas,perempuan,' +
  'disabilitas,olahraga,kebudayaan,ibadah'
).split(',');

/** Jeda terlama yang mau ditunggu saat sumber membatasi permintaan. Lebih dari itu, bagian ini dihentikan. */
const JEDA_MAKS_MS = 90_000;

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Jalankan `kerja` untuk setiap butir dengan paling banyak `paralel` request sekaligus.
 *
 * Kalau sumber membalas HTTP 429, semua pekerja berhenti sejenak selama waktu yang diminta sumber, lalu butir
 * itu dicoba lagi. Kalau sumber minta menunggu terlalu lama, sisa butir dilewati; data yang sudah didapat tetap
 * disimpan, dan sinkronisasi berikutnya melanjutkan yang belum ada.
 */
async function satuPerSatu<T, H>(
  butir: T[],
  paralel: number,
  kerja: (b: T) => Promise<H>,
  maju: (selesai: number, gagal: number) => void,
  jeda: (detik: number) => void = () => {},
): Promise<{ hasil: (H | undefined)[]; gagal: number; dihentikan: string | null }> {
  const hasil: (H | undefined)[] = new Array(butir.length);
  let berikut = 0;
  let selesai = 0;
  let gagal = 0;
  let jedaSampai = 0;
  let dihentikan: string | null = null;
  const pekerja = Array.from({ length: Math.min(paralel, butir.length) }, async () => {
    while (berikut < butir.length && !dihentikan) {
      const i = berikut++;
      for (let coba = 0; ; coba++) {
        if (jedaSampai > Date.now()) await tidur(jedaSampai - Date.now());
        if (dihentikan) return;
        try {
          hasil[i] = await kerja(butir[i]!);
          break;
        } catch (e) {
          if (e instanceof RateLimitError && coba < 3) {
            const tunggu = e.tungguMs ?? 15_000 * (coba + 1);
            if (tunggu > JEDA_MAKS_MS) {
              dihentikan = `${e.message} Jalankan sinkronisasi lagi nanti untuk melanjutkan.`;
              return;
            }
            if (Date.now() + tunggu > jedaSampai) {
              jedaSampai = Date.now() + tunggu + 500;
              // Jeda sedetik dua detik terlalu sering untuk dilaporkan satu per satu.
              if (tunggu >= 3000) jeda(Math.ceil(tunggu / 1000));
            }
            continue;
          }
          gagal++;
          break;
        }
      }
      selesai++;
      if (selesai % 10 === 0 || selesai === butir.length) maju(selesai, gagal);
    }
  });
  await Promise.all(pekerja);
  return { hasil, gagal, dihentikan };
}

async function sinkronWilayah(store: PenyimpananLokal, fetchImpl: FetchLike, o: OpsiSinkron) {
  o.lapor?.({ jenis: 'mulai', bagian: 'wilayah', total: 2 });
  const wilayah = await fetchSemuaWilayah(fetchImpl);
  o.lapor?.({ jenis: 'maju', bagian: 'wilayah', selesai: 1, total: 2, gagal: 0 });
  // Penduduk dan luas hanya pelengkap. Kalau gagal, kode wilayah tetap disimpan dengan angka yang lama.
  const profil = await fetchProfilWilayah(fetchImpl).catch(() => null);
  store.simpanWilayah(wilayah, profil ?? store.profilWilayah() ?? {});
  return { jumlah: wilayah.length, gagal: profil ? 0 : 1 };
}

async function sinkronKurs(store: PenyimpananLokal, fetchImpl: FetchLike, o: OpsiSinkron) {
  o.lapor?.({ jenis: 'mulai', bagian: 'kurs', total: 1 });
  const harian = await fetchSemuaKursHarian(fetchImpl, o.kursSejak ?? '2010-01-01');
  store.simpanKurs(harian);
  return { jumlah: Object.keys(harian).length, gagal: 0 };
}

async function sinkronPangan(store: PenyimpananLokal, fetchImpl: FetchLike, o: OpsiSinkron) {
  const provinsi = await fetchProvinsiPangan(fetchImpl);
  // Potret yang sudah diambil hari ini dilewati, jadi sinkronisasi ulang hanya melengkapi yang kurang.
  const target: { level: Level; provinsiId?: number }[] = (['konsumen', 'produsen'] as const)
    .flatMap((level) => [
      { level, provinsiId: undefined as number | undefined },
      ...provinsi.map((p) => ({ level, provinsiId: p.id as number | undefined })),
    ])
    .filter((t) => !store.harga(o.hariIni, t.level, t.provinsiId));
  o.lapor?.({ jenis: 'mulai', bagian: 'pangan', total: target.length });
  // Badan Pangan membatasi 60 request per menit.
  const r = await satuPerSatu(
    target,
    2,
    async (t) => ({ ...t, ...(await fetchHargaPangan(fetchImpl, t.level, t.provinsiId)) }),
    (s, g) => o.lapor?.({ jenis: 'maju', bagian: 'pangan', selesai: s, total: target.length, gagal: g }),
    (detik) => o.lapor?.({ jenis: 'jeda', bagian: 'pangan', detik }),
  );
  const potret = r.hasil.filter((h) => h !== undefined);
  store.simpanHarga(o.hariIni, potret, provinsi);
  if (r.dihentikan) o.lapor?.({ jenis: 'berhenti', bagian: 'pangan', pesan: r.dihentikan });
  return { jumlah: store.status(o.hariIni).find((d) => d.nama === 'pangan')!.jumlah, gagal: r.gagal };
}

async function sinkronSholat(store: PenyimpananLokal, fetchImpl: FetchLike, o: OpsiSinkron) {
  const kota = await fetchSemuaKotaSholat(fetchImpl);
  const bulan = o.bulanSholat ?? [o.hariIni.slice(0, 7)];
  // Bulan yang sudah lengkap di data lokal dilewati. myquran membatasi sekitar 600 request per jendela waktu,
  // jadi sinkronisasi yang terhenti bisa dilanjutkan dengan menjalankannya lagi.
  const target = kota
    .flatMap((k) => bulan.map((b) => ({ id: k.id, bulan: b })))
    .filter((t) => !store.jadwalSholat(t.id, t.bulan));
  o.lapor?.({ jenis: 'mulai', bagian: 'sholat', total: target.length });
  let selesai = 0;
  let gagal = 0;
  // Disimpan per bulan, supaya sinkronisasi setahun yang dihentikan di tengah jalan tidak terbuang.
  for (const b of bulan) {
    const bulanIni = target.filter((t) => t.bulan === b);
    const r = await satuPerSatu(
      bulanIni,
      6,
      async (t) => ({ ...t, ...(await fetchJadwalSholat(fetchImpl, t.id, t.bulan)) }),
      (s, g) =>
        o.lapor?.({
          jenis: 'maju',
          bagian: 'sholat',
          selesai: selesai + s,
          total: target.length,
          gagal: gagal + g,
        }),
      (detik) => o.lapor?.({ jenis: 'jeda', bagian: 'sholat', detik }),
    );
    const jadwal: Record<string, { lokasi: string; daerah: string; hari: Record<string, Jadwal> }> = {};
    for (const h of r.hasil) {
      if (!h) continue;
      const k = (jadwal[h.id] ??= { lokasi: h.lokasi, daerah: h.daerah, hari: {} });
      for (const j of h.jadwal) k.hari[j.tanggal] = j;
    }
    store.simpanSholat(kota, jadwal);
    selesai += bulanIni.length;
    gagal += r.gagal;
    if (r.dihentikan) {
      o.lapor?.({ jenis: 'berhenti', bagian: 'sholat', pesan: r.dihentikan });
      break;
    }
  }
  return { jumlah: store.status(o.hariIni).find((d) => d.nama === 'sholat')!.jumlah, gagal };
}

/** Bulan ini dan sebelas bulan berikutnya, YYYY-MM. */
export function setahunKeDepan(hariIni: string): string[] {
  const [y, m] = hariIni.split('-').map(Number) as [number, number];
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7));
}

/** Sebab gagal tanpa nama server, supaya bisa dihitung. */
function sebab(e: unknown): string {
  const pesan = e instanceof Error ? e.message : String(e);
  if (/sertifikat/.test(pesan)) return 'sertifikat HTTPS server tidak valid';
  if (/tidak menjawab|tidak bisa dihubungi|terputus/.test(pesan)) return 'server tidak menjawab';
  if (/404/.test(pesan)) return 'berkas sudah dihapus (HTTP 404)';
  if (/HTTP \d/.test(pesan)) return 'server menolak atau error (HTTP 4xx/5xx)';
  if (/hanya tersedia|isinya PDF/.test(pesan)) return 'bukan tabel (PDF, peta, gambar)';
  return pesan;
}

async function sinkronDataset(store: PenyimpananLokal, fetchImpl: FetchLike, o: OpsiSinkron) {
  const daftar = o.dataset ?? [];
  const maks = o.maksDataset ?? 50;
  const alasan: Alasan = {};
  const catat = (e: unknown) => {
    alasan[sebab(e)] = (alasan[sebab(e)] ?? 0) + 1;
  };
  // Server yang mati untuk satu topik tetap mati untuk topik berikutnya.
  const hostMati = new Map<string, unknown>();
  let jumlah = 0;
  let gagal = 0;
  o.lapor?.({ jenis: 'mulai', bagian: 'dataset', total: daftar.length * maks });
  for (const [i, kata] of daftar.entries()) {
    try {
      const r = await tarikTopik(store, fetchImpl, kata, maks, hostMati, catat, (s, g) =>
        o.lapor?.({
          jenis: 'maju',
          bagian: 'dataset',
          selesai: i * maks + s,
          total: daftar.length * maks,
          gagal: gagal + g,
        }),
      );
      jumlah += r.jumlah;
      gagal += r.gagal;
    } catch (e) {
      // Satu topik yang gagal dicari tidak menghentikan topik lainnya, kecuali cuma itu yang diminta.
      if (daftar.length === 1) throw e;
      gagal++;
      catat(e);
    }
  }
  return { jumlah, gagal, alasan };
}

async function tarikTopik(
  store: PenyimpananLokal,
  fetchImpl: FetchLike,
  kata: string,
  maks: number,
  hostMati: Map<string, unknown>,
  catat: (e: unknown) => void,
  maju: (tersimpan: number, gagal: number) => void,
) {
  let total = 0;
  const calon: Dataset[] = [];
  // Ambil calon lebih banyak dari yang diminta, karena sebagian tautannya mati.
  for (let halaman = 1; calon.length < maks * 2 && halaman <= 20; halaman++) {
    const r = await cariDataset(fetchImpl, kata, halaman, 100);
    total = r.total;
    calon.push(...r.dataset.filter((d) => cocokPenuh(d, kata)));
    if (halaman * 100 >= r.total) break;
  }
  const urut = urutkan(calon, kata);
  const target = urut.filter((d) => !store.dataset(d.id));
  let tersimpan = 0;
  const r = await satuPerSatu(
    target,
    6,
    async (d) => {
      if (tersimpan >= maks) return;
      const host = urlPublik(d.berkas[0]?.url ?? '')?.hostname ?? '';
      try {
        if (hostMati.has(host)) throw hostMati.get(host);
        const isi = await ambilIsi(fetchImpl, d);
        if (tersimpan >= maks) return;
        tersimpan++;
        store.simpanDataset(d, isi);
      } catch (e) {
        if (e instanceof GagalUnduh && e.hostMati) hostMati.set(host, e);
        catat(e);
        throw e;
      }
    },
    (_, g) => maju(tersimpan, g),
  );

  // Topik ini dicatat seperti hasil pencarian, jadi mencarinya nanti langsung dijawab dari data lokal.
  const kunci = kataInti(kata).join(' ');
  const lokal = urut.filter((d) => store.dataset(d.id));
  if (lokal.length) {
    const lama = store.kunciDataset(kunci);
    // Dataset berisi satu dua baris jarang menjawab apa pun.
    const berisi = lokal.slice(0, 10).find((d) => (store.dataset(d.id)?.isi.baris.length ?? 0) > 2);
    const utama = berisi ?? lokal.find((d) => d.id === lama?.id) ?? lokal[0]!;
    store.simpanKunciDataset({
      kataKunci: kunci,
      koreksi: null,
      id: utama.id,
      total,
      // Yang sudah pasti bisa dibuka lebih dulu.
      lainnya: [...lokal, ...urut.filter((d) => !lokal.includes(d))].filter((d) => d !== utama).slice(0, 15),
      disimpanPada: new Date().toISOString(),
    });
  }
  return { jumlah: tersimpan, gagal: r.gagal };
}

const KERJA = {
  dataset: sinkronDataset,
  wilayah: sinkronWilayah,
  kurs: sinkronKurs,
  pangan: sinkronPangan,
  sholat: sinkronSholat,
};

/**
 * Tarik data dari sumber dan simpan ke folder lokal. Satu bagian yang gagal tidak menghentikan bagian lain,
 * dan data lama bagian itu tidak ditimpa.
 */
export async function sinkronkan(store: PenyimpananLokal, fetchImpl: FetchLike, o: OpsiSinkron) {
  const ringkasan: {
    bagian: Bagian;
    ok: boolean;
    jumlah: number;
    gagal: number;
    ms: number;
    pesan?: string;
  }[] = [];
  for (const bagian of o.bagian ?? BAGIAN) {
    const mulai = Date.now();
    try {
      const r: { jumlah: number; gagal: number; alasan?: Alasan } = await KERJA[bagian](store, fetchImpl, o);
      const ms = Date.now() - mulai;
      o.lapor?.({ jenis: 'selesai', bagian, ...r, ms });
      ringkasan.push({ bagian, ok: true, ...r, ms });
    } catch (e) {
      const pesan = e instanceof Error ? e.message : String(e);
      o.lapor?.({ jenis: 'galat', bagian, pesan });
      ringkasan.push({ bagian, ok: false, jumlah: 0, gagal: 0, ms: Date.now() - mulai, pesan });
    }
  }
  return ringkasan;
}
