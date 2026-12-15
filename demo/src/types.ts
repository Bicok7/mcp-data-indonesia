/** Kejadian yang dikirim server demo ke browser, satu JSON per baris. */
export type Peristiwa =
  | { type: 'panggil'; id: number; tool: string; argumen: Record<string, unknown> }
  | {
      type: 'hasil';
      id: number;
      tool: string;
      error: boolean;
      teks: string;
      data: unknown;
      ms: number;
      /** Untuk hitung_hari_kerja: semua libur dan cuti bersama di rentang itu, supaya kalender bisa menandainya. */
      kalender?: Libur[];
    }
  | { type: 'teks'; delta: string }
  | { type: 'selesai'; ms: number }
  | { type: 'gagal'; pesan: string };

export type Penyedia = 'ollama' | 'claude';

export type InfoServer = {
  /** Nama model tiap penyedia, dan apakah bisa dipakai sekarang. */
  model: Record<Penyedia, { nama: string; siap: boolean }>;
  tools: InfoTool[];
};

export type InfoTool = {
  name: string;
  title: string;
  description: string;
  argumen: { nama: string; tipe: string; wajib: boolean; keterangan: string }[];
};

export type Libur = {
  tanggal: string;
  hari: string;
  nama: string;
  jenis: 'libur-nasional' | 'cuti-bersama';
};

export type Gempa = {
  waktu: string;
  waktuWib: string;
  magnitudo: number;
  kedalamanKm: number;
  lintang: number;
  bujur: number;
  wilayah: string;
  potensiTsunami: string | null;
  dirasakan: string | null;
  peta: string | null;
};

export type DataGempa = { gempa: Gempa[]; sumber: string; diambilPada: string; dataLama: boolean };

export type DataKurs = {
  dari: string;
  ke: string;
  jumlah: number;
  hasil: number;
  kurs: number;
  tanggalKurs: string;
  sumber: string;
  dataLama: boolean;
};

export type DataLibur = { tahun: number; libur: Libur[]; sumber: string; url: string };

export type DataHariKerja = {
  dari: string;
  sampai: string;
  hariKalender: number;
  hariKerja: number;
  akhirPekan: number;
  hariLibur: number;
  libur: Libur[];
};

type SumberDanWaktu = { sumber: string; diambilPada: string; dataLama: boolean };

export type SlotCuaca = {
  waktu: string;
  waktuLokal: string;
  cuaca: string;
  suhu: number;
  kelembapan: number;
  anginKmJam: number;
  arahAngin: string;
  tutupanAwan: number | null;
  curahHujanMm: number | null;
};

export type DataCuaca = SumberDanWaktu & {
  lokasi: {
    kode: string;
    provinsi: string;
    kotaKabupaten: string;
    kecamatan: string;
    desa: string;
    lintang: number;
    bujur: number;
  };
  prakiraan: SlotCuaca[];
  catatan: string | null;
};

export type Peringatan = {
  judul: string;
  provinsi: string;
  daerah: string | null;
  berlakuHingga: string | null;
  deskripsi: string;
  terbit: string;
  tautan: string;
};

export type DataPeringatan = SumberDanWaktu & { peringatan: Peringatan[] };

export type Harga = {
  komoditas: string;
  satuan: string;
  hariIni: number | null;
  kemarin: number | null;
  selisih: number | null;
  persen: number | null;
};

export type DataPangan = SumberDanWaktu & {
  wilayah: string;
  tingkat: 'konsumen' | 'produsen';
  tanggal: string;
  tanggalPembanding: string | null;
  harga: Harga[];
};

export type JadwalSholat = {
  tanggal: string;
  imsak: string;
  subuh: string;
  terbit: string;
  dhuha: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
};

export type DataSholat = { lokasi: string; daerah: string; jadwal: JadwalSholat[]; sumber: string };

export type TitikKurs = { tanggal: string; kurs: number };

export type DataRiwayatKurs = {
  dari: string;
  ke: string;
  data: TitikKurs[];
  awal: TitikKurs;
  akhir: TitikKurs;
  perubahanPersen: number;
  tertinggi: TitikKurs;
  terendah: TitikKurs;
  sumber: string;
  dataLama: boolean;
};

export type DataWilayah = {
  wilayah: {
    kode: string;
    nama: string;
    tingkat: string;
    induk: string | null;
    penduduk?: number;
    luasKm2?: number;
  }[];
  sumber: string;
};

export type HasilTool = { error: boolean; teks: string; data: unknown; ms: number; kalender?: Libur[] };

export type HasilCari =
  | {
      q: string;
      tafsiran: { tool: string; argumen: Record<string, unknown> };
      hasil: HasilTool;
      /** Untuk meminta interpretasi hasil ini. */
      nomor: number;
      pesan?: never;
    }
  | { q: string; tafsiran: null; pesan: string; hasil?: never };

export type RingkasanDataset = {
  id: string;
  judul: string;
  penjelasan: string | null;
  instansi: string;
  diperbarui: string | null;
  format: string[];
  halaman: string;
};

export type DataDataset = {
  kataKunci: string | null;
  koreksi: string | null;
  dataset: RingkasanDataset | null;
  tabel: {
    judulTabel: string | null;
    catatan: string[];
    kolom: string[];
    baris: (string | number | null)[][];
    jumlahBaris: number;
    mulai: number;
  } | null;
  ringkasan: {
    kolom: string;
    jumlahNilai: number;
    min: number;
    minPada: string | null;
    maks: number;
    maksPada: string | null;
    rataRata: number;
    total: number | null;
  }[];
  urlBerkas: string | null;
  total: number;
  lainnya: RingkasanDataset[];
  gagal: { id: string; judul: string; alasan: string }[];
  sumber: string;
  diambilPada: string;
};

export type DataCariDataset = {
  kataKunci: string;
  koreksi: string | null;
  total: number;
  dataset: RingkasanDataset[];
  sumber: string;
};

export type DatasetLokal = {
  nama: string;
  judul: string;
  ada: boolean;
  diperbarui: string | null;
  jumlah: number;
  keterangan: string;
};

export type StatusData = {
  folder: string | null;
  data: DatasetLokal[];
  dataset: { id: string; judul: string; instansi: string; jumlahBaris: number; diambilPada: string }[];
  selaluLangsung: string[];
  berjalan: boolean;
};

export type LaporanSinkron =
  | { jenis: 'mulai'; bagian: string; total: number }
  | { jenis: 'maju'; bagian: string; selesai: number; total: number; gagal: number }
  | {
      jenis: 'selesai';
      bagian: string;
      jumlah: number;
      gagal: number;
      ms: number;
      alasan?: Record<string, number>;
    }
  | { jenis: 'jeda'; bagian: string; detik: number }
  | { jenis: 'berhenti'; bagian: string; pesan: string }
  | { jenis: 'galat'; bagian: string; pesan: string }
  | { jenis: 'akhir'; kode: number | null };
