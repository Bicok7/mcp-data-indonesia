import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Dataset, IsiDataset } from './sources/dataset.js';
import type { Rate, TitikKurs } from './sources/kurs.js';
import type { Harga, Level } from './sources/pangan.js';
import type { Jadwal, KotaSholat } from './sources/sholat.js';
import { type KabKota, normalisasiNama, type Profil, tingkatKode, type Wilayah } from './sources/wilayah.js';

/**
 * Data yang sudah ditarik sendiri lewat `npm run sync`, disimpan sebagai berkas JSON di satu folder.
 *
 * Kenapa JSON, bukan SQLite: better-sqlite3 adalah modul native (crash saat dicoba di Node 20 Windows),
 * dan node:sqlite baru ada di Node 22. Dengan JSON, server tetap tanpa dependensi native dan tetap jalan
 * lewat `npx`. Tiap bagian dibaca utuh ke memori saat pertama dibutuhkan; tiap dataset punya berkas sendiri.
 *
 * Berkas dibaca ulang kalau waktu ubahnya berubah, jadi sinkronisasi yang berjalan saat server hidup
 * langsung terpakai tanpa restart.
 */

export type Asal = 'lokal' | 'sumber';

type BerkasWilayah = {
  diperbarui: string;
  wilayah: { kode: string; nama: string }[];
  /** Penduduk dan luas provinsi dan kabupaten/kota, per kode. */
  profil?: Record<string, Profil>;
};
type BerkasKurs = {
  diperbarui: string;
  mulai: string;
  sampai: string;
  /** Kurs harian dengan EUR sebagai basis: harian[tanggal][kode] = 1 EUR dalam mata uang itu. */
  harian: Record<string, Record<string, number>>;
};
type SnapshotHarga = { harga: Harga[]; tanggalKemarin: string | null; diambilPada: string };
type BerkasPangan = {
  diperbarui: string;
  provinsi: { id: number; nama: string }[];
  /** Kunci "konsumen:nasional" atau "produsen:12". */
  data: Record<string, SnapshotHarga>;
};
type BerkasSholat = {
  diperbarui: string;
  kota: KotaSholat[];
  /** jadwal[idKota] = { lokasi, daerah, hari: { tanggal: Jadwal } } */
  jadwal: Record<string, { lokasi: string; daerah: string; hari: Record<string, Jadwal> }>;
};

/** Keterangan satu dataset, terpisah dari isinya supaya daftar bisa dibaca tanpa memuat semua tabel. */
export type MetaDataset = { dataset: Dataset; jumlahBaris: number; urlBerkas: string; diambilPada: string };
/** Hasil satu kata kunci: dataset mana yang diambil, dan pilihan lainnya. */
export type KunciDataset = {
  kataKunci: string;
  koreksi: string | null;
  id: string;
  total: number;
  lainnya: Dataset[];
  disimpanPada: string;
};

export type StatusDataset = {
  nama: 'wilayah' | 'kurs' | 'pangan' | 'sholat' | 'dataset';
  judul: string;
  ada: boolean;
  diperbarui: string | null;
  jumlah: number;
  keterangan: string;
};

export function folderBawaan(): string {
  return process.env.MCP_DATA_INDONESIA_DIR || join(homedir(), '.mcp-data-indonesia');
}

/** Umur paling lama untuk potret harga yang sebagian besar komoditasnya belum dilaporkan. */
const POTRET_KOSONG_MS = 30 * 60_000;
const kunciPangan = (level: Level, provinsiId?: number) => `${level}:${provinsiId ?? 'nasional'}`;

/** Tanggal WIB dari cap waktu UTC, supaya bisa dibandingkan dengan "hari ini" yang juga WIB. */
const tanggalWib = (iso: string) => new Date(Date.parse(iso) + 7 * 3_600_000).toISOString().slice(0, 10);

export class PenyimpananLokal {
  private readonly memori = new Map<string, { mtimeMs: number; isi: unknown }>();

  constructor(readonly folder: string = folderBawaan()) {}

  // ---------- Berkas ----------

  private baca<T>(nama: string): T | null {
    const file = join(this.folder, nama);
    let mtimeMs: number;
    try {
      mtimeMs = statSync(file).mtimeMs;
    } catch {
      return null;
    }
    const ada = this.memori.get(nama);
    if (ada && ada.mtimeMs === mtimeMs) return ada.isi as T;
    try {
      const isi = JSON.parse(readFileSync(file, 'utf8')) as T;
      this.memori.set(nama, { mtimeMs, isi });
      return isi;
    } catch {
      // Berkas rusak atau sedang ditulis: anggap belum ada, tool akan memakai sumber langsung.
      return null;
    }
  }

  /** Tulis ke berkas sementara lalu rename, supaya pembaca tidak pernah melihat berkas setengah jadi. */
  private tulis(nama: string, isi: unknown) {
    const file = join(this.folder, nama);
    mkdirSync(dirname(file), { recursive: true });
    const sementara = `${file}.${process.pid}.tmp`;
    writeFileSync(sementara, JSON.stringify(isi));
    renameSync(sementara, file);
    this.memori.delete(nama);
  }

  // ---------- Wilayah ----------

  simpanWilayah(
    wilayah: { kode: string; nama: string }[],
    profil: Record<string, Profil> = {},
    diperbarui = new Date(),
  ) {
    this.tulis('wilayah.json', {
      diperbarui: diperbarui.toISOString(),
      wilayah,
      profil,
    } satisfies BerkasWilayah);
  }

  private semuaWilayah() {
    return this.baca<BerkasWilayah>('wilayah.json');
  }

  /** Wilayah satu tingkat di bawah induk. null kalau data lokal tidak memuat tingkat itu. */
  anakWilayah(kodeInduk?: string): Wilayah[] | null {
    const b = this.semuaWilayah();
    if (!b) return null;
    const bagian = kodeInduk ? kodeInduk.split('.').length : 0;
    const awalan = kodeInduk ? `${kodeInduk}.` : '';
    const anak = b.wilayah
      .filter((w) => w.kode.startsWith(awalan) && w.kode.split('.').length === bagian + 1)
      .map((w) => ({ ...w, tingkat: tingkatKode(w.kode) }));
    // Kode induk yang tidak ada di data lokal: biarkan sumber langsung yang memutuskan.
    return anak.length ? anak : null;
  }

  profilWilayah(): Record<string, Profil> | null {
    const profil = this.semuaWilayah()?.profil;
    return profil && Object.keys(profil).length ? profil : null;
  }

  /** Kecamatan dan desa/kelurahan di seluruh Indonesia yang namanya persis sama, dengan nama induknya. */
  cariKecamatanDesa(nama: string): (Wilayah & { induk: string })[] {
    const b = this.semuaWilayah();
    const q = normalisasiNama(nama);
    if (!b || !q) return [];
    const cocok = b.wilayah.filter((w) => w.kode.length > 5 && normalisasiNama(w.nama) === q);
    const namaKode = new Map(b.wilayah.map((w) => [w.kode, w.nama]));
    return cocok
      .sort((x, y) => x.kode.length - y.kode.length || x.kode.localeCompare(y.kode))
      .map((w) => {
        const bagian = w.kode.split('.');
        const induk = bagian
          .slice(0, -1)
          .map((_, i) => namaKode.get(bagian.slice(0, i + 1).join('.')))
          .reverse();
        return { ...w, tingkat: tingkatKode(w.kode), induk: induk.filter(Boolean).join(', ') };
      });
  }

  semuaKabKota(): KabKota[] | null {
    const b = this.semuaWilayah();
    if (!b) return null;
    const provinsi = new Map(b.wilayah.filter((w) => !w.kode.includes('.')).map((w) => [w.kode, w.nama]));
    return b.wilayah
      .filter((w) => w.kode.split('.').length === 2)
      .map((w) => ({
        ...w,
        tingkat: 'kabupaten/kota' as const,
        provinsi: provinsi.get(w.kode.slice(0, 2)) ?? '',
      }));
  }

  // ---------- Kurs ----------

  simpanKurs(harian: BerkasKurs['harian'], diperbarui = new Date()) {
    const tanggal = Object.keys(harian).sort();
    if (!tanggal.length) return;
    this.tulis('kurs.json', {
      diperbarui: diperbarui.toISOString(),
      mulai: tanggal[0]!,
      sampai: tanggal.at(-1)!,
      harian,
    } satisfies BerkasKurs);
  }

  private nilai(hari: Record<string, number>, kode: string) {
    return kode === 'EUR' ? 1 : hari[kode];
  }

  /** Kode mata uang yang ada di data lokal, atau null. */
  mataUang(): Record<string, string> | null {
    const b = this.baca<BerkasKurs>('kurs.json');
    if (!b) return null;
    const kode = ['EUR', ...Object.keys(b.harian[b.sampai] ?? {})];
    return Object.fromEntries(kode.map((k) => [k, k]));
  }

  /**
   * Kurs satu tanggal (atau tanggal kerja terakhir sebelumnya, sama seperti sumbernya). Tanpa tanggal,
   * kurs terbaru hanya dipakai kalau data disinkronkan hari ini; kalau tidak, null supaya sumber dipakai.
   */
  kurs(dari: string, ke: string, tanggal: string | undefined, hariIni: string): Rate | null {
    const b = this.baca<BerkasKurs>('kurs.json');
    if (!b) return null;
    const target = tanggal ?? (tanggalWib(b.diperbarui) >= hariIni ? b.sampai : null);
    if (!target || target < b.mulai || target > b.sampai) return null;
    const tanggalKurs = Object.keys(b.harian)
      .filter((t) => t <= target)
      .sort()
      .at(-1);
    if (!tanggalKurs) return null;
    const hari = b.harian[tanggalKurs]!;
    const a = this.nilai(hari, dari);
    const c = this.nilai(hari, ke);
    if (a === undefined || c === undefined) return null;
    return { dari, ke, kurs: Number((c / a).toPrecision(6)), tanggalKurs };
  }

  /** Seri kurs harian kalau seluruh rentangnya ada di data lokal. */
  seriKurs(dari: string, ke: string, mulai: string, sampai: string, hariIni: string): TitikKurs[] | null {
    const b = this.baca<BerkasKurs>('kurs.json');
    if (!b) return null;
    const cukup = sampai <= b.sampai || (sampai >= hariIni && tanggalWib(b.diperbarui) >= hariIni);
    if (mulai < b.mulai || !cukup) return null;
    const titik: TitikKurs[] = [];
    for (const tanggal of Object.keys(b.harian).sort()) {
      if (tanggal < mulai || tanggal > sampai) continue;
      const a = this.nilai(b.harian[tanggal]!, dari);
      const c = this.nilai(b.harian[tanggal]!, ke);
      if (a !== undefined && c !== undefined) titik.push({ tanggal, kurs: Number((c / a).toPrecision(6)) });
    }
    return titik.length ? titik : null;
  }

  // ---------- Harga pangan ----------

  private namaPangan = (tanggal: string) => `pangan/${tanggal}.json`;

  provinsiPangan(tanggal: string): { id: number; nama: string }[] | null {
    const b = this.baca<BerkasPangan>(this.namaPangan(tanggal));
    return b?.provinsi.length ? b.provinsi : null;
  }

  /** Potret terbaru sampai `tanggal`, untuk dipakai saat Badan Pangan tidak bisa dihubungi. */
  hargaTerakhir(
    tanggal: string,
    level: Level,
    provinsiId?: number,
  ): (SnapshotHarga & { tanggal: string }) | null {
    for (const t of this.tanggalPangan()) {
      const potret = t <= tanggal ? this.potret(t, level, provinsiId) : null;
      if (potret) return { ...potret, tanggal: t };
    }
    return null;
  }

  /** Daftar provinsi jarang berubah, jadi potret hari apa pun bisa dipakai. */
  provinsiPanganTerakhir(): { id: number; nama: string }[] | null {
    for (const t of this.tanggalPangan()) {
      const daftar = this.provinsiPangan(t);
      if (daftar) return daftar;
    }
    return null;
  }

  private tanggalPangan(): string[] {
    try {
      return readdirSync(join(this.folder, 'pangan'))
        .flatMap((n) => n.match(/^(\d{4}-\d\d-\d\d)\.json$/)?.[1] ?? [])
        .sort()
        .reverse();
    } catch {
      return [];
    }
  }

  harga(tanggal: string, level: Level, provinsiId?: number, sekarang = new Date()): SnapshotHarga | null {
    const p = this.potret(tanggal, level, provinsiId);
    if (!p) return null;
    // Dini hari laporan pasar belum masuk, jadi potretnya hampir kosong. Jangan dipakai seharian.
    const terisi = p.harga.filter((h) => h.hariIni !== null).length;
    const basi = sekarang.getTime() - Date.parse(p.diambilPada) > POTRET_KOSONG_MS;
    return terisi * 2 < p.harga.length && basi ? null : p;
  }

  private potret(tanggal: string, level: Level, provinsiId?: number): SnapshotHarga | null {
    return this.baca<BerkasPangan>(this.namaPangan(tanggal))?.data[kunciPangan(level, provinsiId)] ?? null;
  }

  /**
   * Simpan satu atau beberapa potret harga untuk satu tanggal. Dipanggil oleh sinkronisasi, dan juga
   * setiap kali tool mengambil harga langsung dari sumber, jadi riwayat harga terkumpul dengan sendirinya.
   */
  simpanHarga(
    tanggal: string,
    potret: { level: Level; provinsiId?: number; harga: Harga[]; tanggalKemarin: string | null }[],
    provinsi?: { id: number; nama: string }[],
    diambilPada = new Date(),
  ) {
    const lama = this.baca<BerkasPangan>(this.namaPangan(tanggal));
    const data = { ...(lama?.data ?? {}) };
    for (const p of potret) {
      data[kunciPangan(p.level, p.provinsiId)] = {
        harga: p.harga,
        tanggalKemarin: p.tanggalKemarin,
        diambilPada: diambilPada.toISOString(),
      };
    }
    this.tulis(this.namaPangan(tanggal), {
      diperbarui: diambilPada.toISOString(),
      provinsi: provinsi ?? lama?.provinsi ?? [],
      data,
    } satisfies BerkasPangan);
  }

  // ---------- Jadwal sholat ----------

  /** Gabungkan jadwal baru ke yang sudah ada, supaya sinkronisasi bertahap tidak menghapus hasil sebelumnya. */
  simpanSholat(kota: KotaSholat[], jadwal: BerkasSholat['jadwal'], diperbarui = new Date()) {
    const gabung = structuredClone(this.baca<BerkasSholat>('sholat.json')?.jadwal ?? {});
    for (const [id, baru] of Object.entries(jadwal)) {
      const lama = gabung[id];
      gabung[id] = {
        lokasi: baru.lokasi,
        daerah: baru.daerah,
        hari: { ...(lama?.hari ?? {}), ...baru.hari },
      };
    }
    this.tulis('sholat.json', {
      diperbarui: diperbarui.toISOString(),
      kota,
      jadwal: gabung,
    } satisfies BerkasSholat);
  }

  kotaSholat(): KotaSholat[] | null {
    const b = this.baca<BerkasSholat>('sholat.json');
    return b?.kota.length ? b.kota : null;
  }

  /** Jadwal satu tanggal atau satu bulan, hanya kalau semua harinya ada di data lokal. */
  jadwalSholat(kotaId: string, periode: string): { lokasi: string; daerah: string; jadwal: Jadwal[] } | null {
    const k = this.baca<BerkasSholat>('sholat.json')?.jadwal[kotaId];
    if (!k) return null;
    let tanggal: string[];
    if (periode.length === 7) {
      const [y, m] = periode.split('-').map(Number) as [number, number];
      const jumlahHari = new Date(Date.UTC(y, m, 0)).getUTCDate();
      tanggal = Array.from({ length: jumlahHari }, (_, i) => `${periode}-${String(i + 1).padStart(2, '0')}`);
    } else {
      tanggal = [periode];
    }
    const jadwal = tanggal.map((t) => k.hari[t]);
    if (jadwal.some((j) => !j)) return null;
    return { lokasi: k.lokasi, daerah: k.daerah, jadwal: jadwal as Jadwal[] };
  }

  // ---------- Dataset data.go.id ----------

  /** Id berasal dari portal luar, jadi tidak langsung dipakai sebagai nama berkas. */
  private namaDataset(id: string) {
    const aman = /^[a-z0-9][a-z0-9_-]{0,120}$/i.test(id) ? id : createHash('sha1').update(id).digest('hex');
    return `dataset/${aman}`;
  }

  private namaKunci = (kunci: string) =>
    `dataset/kunci/${createHash('sha1').update(kunci).digest('hex').slice(0, 20)}.json`;

  simpanDataset(dataset: Dataset, isi: IsiDataset, diambilPada = new Date()) {
    const nama = this.namaDataset(dataset.id);
    this.tulis(`${nama}.isi.json`, isi);
    this.tulis(`${nama}.meta.json`, {
      dataset,
      jumlahBaris: isi.baris.length,
      urlBerkas: isi.urlBerkas,
      diambilPada: diambilPada.toISOString(),
    } satisfies MetaDataset);
  }

  dataset(id: string): { meta: MetaDataset; isi: IsiDataset } | null {
    const nama = this.namaDataset(id);
    const meta = this.baca<MetaDataset>(`${nama}.meta.json`);
    const isi = meta && this.baca<IsiDataset>(`${nama}.isi.json`);
    return meta && isi ? { meta, isi } : null;
  }

  simpanKunciDataset(kunci: KunciDataset) {
    this.tulis(this.namaKunci(kunci.kataKunci), kunci);
  }

  kunciDataset(kunci: string): KunciDataset | null {
    return this.baca<KunciDataset>(this.namaKunci(kunci));
  }

  /** Semua dataset yang sudah ditarik, yang terbaru lebih dulu. */
  daftarDataset(): MetaDataset[] {
    let berkas: string[];
    try {
      berkas = readdirSync(join(this.folder, 'dataset')).filter((n) => n.endsWith('.meta.json'));
    } catch {
      return [];
    }
    return berkas
      .map((n) => this.baca<MetaDataset>(`dataset/${n}`))
      .filter((m) => m !== null)
      .sort((a, b) => b.diambilPada.localeCompare(a.diambilPada));
  }

  // ---------- Status ----------

  status(hariIni: string): StatusDataset[] {
    const w = this.semuaWilayah();
    const k = this.baca<BerkasKurs>('kurs.json');
    const p = this.baca<BerkasPangan>(this.namaPangan(hariIni));
    const s = this.baca<BerkasSholat>('sholat.json');
    // Jumlah kota per bulan, karena satu bulan bisa baru terisi sebagian.
    const kotaPerBulan = new Map<string, number>();
    for (const j of Object.values(s?.jadwal ?? {}))
      for (const bulan of new Set(Object.keys(j.hari).map((t) => t.slice(0, 7))))
        kotaPerBulan.set(bulan, (kotaPerBulan.get(bulan) ?? 0) + 1);
    const bulanSholat = [...kotaPerBulan].sort(([a], [b]) => a.localeCompare(b));
    const angka = (n: number) => n.toLocaleString('id-ID');
    const dataset = this.daftarDataset();
    const hitung = (n: number) => w?.wilayah.filter((x) => x.kode.split('.').length === n).length ?? 0;
    return [
      {
        nama: 'wilayah',
        judul: 'Kode wilayah Kemendagri',
        ada: Boolean(w),
        diperbarui: w?.diperbarui ?? null,
        jumlah: w?.wilayah.length ?? 0,
        keterangan: w
          ? `${hitung(1)} provinsi, ${hitung(2)} kabupaten/kota, ${angka(hitung(3))} kecamatan` +
            (hitung(4) ? `, ${angka(hitung(4))} desa/kelurahan` : ', tanpa desa') +
            (w.profil?.['11'] ? ', penduduk dan luas daerah' : '')
          : 'Belum disinkronkan; diambil langsung dari wilayah.id saat diminta',
      },
      {
        nama: 'kurs',
        judul: 'Kurs harian ECB',
        ada: Boolean(k),
        diperbarui: k?.diperbarui ?? null,
        jumlah: k ? Object.keys(k.harian).length : 0,
        keterangan: k
          ? `${angka(Object.keys(k.harian).length)} hari kerja, ${k.mulai} sampai ${k.sampai}, ${Object.keys(k.harian[k.sampai] ?? {}).length + 1} mata uang`
          : 'Belum disinkronkan; diambil langsung dari Frankfurter saat diminta',
      },
      {
        nama: 'pangan',
        judul: 'Harga pangan hari ini',
        ada: Boolean(p),
        diperbarui: p?.diperbarui ?? null,
        jumlah: p ? Object.keys(p.data).length : 0,
        keterangan: p
          ? `${Object.keys(p.data).length} potret harga (nasional dan per provinsi, konsumen dan produsen) untuk ${hariIni}`
          : 'Belum ada potret hari ini; diambil langsung dari Badan Pangan saat diminta',
      },
      {
        nama: 'sholat',
        judul: 'Jadwal sholat',
        ada: Boolean(s),
        diperbarui: s?.diperbarui ?? null,
        jumlah: s ? Object.keys(s.jadwal).length : 0,
        keterangan: s
          ? new Set(bulanSholat.map(([, n]) => n)).size === 1 && bulanSholat.length > 1
            ? `${bulanSholat[0]![1]} kabupaten/kota, ${bulanSholat.length} bulan (${bulanSholat[0]![0]} sampai ${bulanSholat.at(-1)![0]})`
            : `Kabupaten/kota per bulan: ${bulanSholat.map(([b, n]) => `${b} (${n})`).join(', ')}`
          : 'Belum disinkronkan; diambil langsung dari myquran saat diminta',
      },
      {
        nama: 'dataset',
        judul: 'Dataset data.go.id',
        ada: dataset.length > 0,
        diperbarui: dataset[0]?.diambilPada ?? null,
        jumlah: dataset.length,
        keterangan: dataset.length
          ? `${angka(dataset.length)} dataset, ${angka(dataset.reduce((n, d) => n + d.jumlahBaris, 0))} baris; bertambah setiap kali ada kata kunci baru`
          : 'Belum ada; ditarik otomatis saat dicari',
      },
    ];
  }
}
