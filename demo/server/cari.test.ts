import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tafsirkan } from './cari.ts';

const HARI_INI = '2026-12-14';
const t = (q: string) => tafsirkan(q, HARI_INI);

test('harga pangan: komoditas, singkatan provinsi, tingkat petani', () => {
  assert.deepEqual(t('cabai jatim'), {
    tool: 'harga_pangan',
    argumen: { komoditas: 'cabai', provinsi: 'Jawa Timur', tingkat: 'konsumen' },
  });
  assert.deepEqual(t('harga beras dan bawang merah di Jogja'), {
    tool: 'harga_pangan',
    argumen: { komoditas: ['beras', 'bawang merah'], provinsi: 'Yogyakarta', tingkat: 'konsumen' },
  });
  assert.deepEqual(t('harga gabah petani'), {
    tool: 'harga_pangan',
    argumen: { komoditas: 'gabah', tingkat: 'produsen' },
  });
});

test('cuaca, peringatan, dan jadwal sholat mengambil nama tempat dari sisa kalimat', () => {
  assert.deepEqual(t('cuaca sleman besok'), { tool: 'prakiraan_cuaca', argumen: { lokasi: 'Sleman' } });
  assert.deepEqual(t('cuaca kota bandung'), { tool: 'prakiraan_cuaca', argumen: { lokasi: 'Kota Bandung' } });
  assert.deepEqual(t('peringatan cuaca jateng'), {
    tool: 'peringatan_cuaca',
    argumen: { wilayah: 'Jawa Tengah' },
  });
  assert.deepEqual(t('maghrib surabaya'), { tool: 'jadwal_sholat', argumen: { kota: 'Surabaya' } });
  assert.deepEqual(t('imsakiyah medan januari 2027'), {
    tool: 'jadwal_sholat',
    argumen: { kota: 'Medan', bulan: '2027-01' },
  });
  assert.equal(t('cuaca').tool, null);
});

test('kurs: nama dan kode mata uang, jumlah, arah konversi, riwayat per bulan', () => {
  assert.deepEqual(t('kurs usd'), { tool: 'kurs', argumen: { dari: 'USD', ke: 'IDR', jumlah: 1 } });
  assert.deepEqual(t('100 dolar singapura'), {
    tool: 'kurs',
    argumen: { dari: 'SGD', ke: 'IDR', jumlah: 100 },
  });
  assert.deepEqual(t('1 juta rupiah ke yen'), {
    tool: 'kurs',
    argumen: { dari: 'IDR', ke: 'JPY', jumlah: 1e6 },
  });
  assert.deepEqual(t('kurs euro 2020-01-02'), {
    tool: 'kurs',
    argumen: { dari: 'EUR', ke: 'IDR', jumlah: 1, tanggal: '2020-01-02' },
  });
  assert.deepEqual(t('pergerakan dolar november'), {
    tool: 'riwayat_kurs',
    argumen: { dari: 'USD', ke: 'IDR', mulai: '2026-11-01', sampai: '2026-11-30' },
  });
  assert.deepEqual(t('grafik yen'), {
    tool: 'riwayat_kurs',
    argumen: { dari: 'JPY', ke: 'IDR', mulai: '2026-11-14' },
  });
});

test('libur, hari kerja, gempa, wilayah, dan status', () => {
  assert.deepEqual(t('libur mei 2027'), { tool: 'libur_nasional', argumen: { tahun: 2027, bulan: 5 } });
  assert.deepEqual(t('tanggal merah 2027'), { tool: 'libur_nasional', argumen: { tahun: 2027 } });
  assert.deepEqual(t('hari kerja maret 2027 swasta'), {
    tool: 'hitung_hari_kerja',
    argumen: { dari: '2027-03-01', sampai: '2027-03-31', cutiBersamaLibur: false },
  });
  assert.deepEqual(t('gempa'), { tool: 'gempa_terbaru', argumen: {} });
  assert.deepEqual(t('gempa dirasakan sulteng'), {
    tool: 'daftar_gempa',
    argumen: { jenis: 'dirasakan', wilayah: 'Sulawesi Tengah' },
  });
  assert.deepEqual(t('kecamatan sleman'), { tool: 'cari_wilayah', argumen: { nama: 'Sleman' } });
  assert.deepEqual(t('status data'), { tool: 'status_data', argumen: {} });
  assert.equal(t('   ').tool, null);
});

test('penduduk dan luas daerah dari data wilayah', () => {
  assert.deepEqual(t('jumlah penduduk'), { tool: 'cari_wilayah', argumen: {} });
  assert.deepEqual(t('penduduk jatim'), {
    tool: 'ambil_dataset',
    argumen: { kataKunci: 'penduduk jawa timur' },
    mungkinWilayah: 'Jawa Timur',
  });
  // Bukan nama daerah, jadi server akan mencarinya sebagai dataset.
  const miskin = t('jumlah penduduk miskin');
  assert.equal(miskin.tool, 'ambil_dataset');
});

test('kata kunci bebas jadi pencarian dataset', () => {
  assert.deepEqual(t('Teknologi'), {
    tool: 'ambil_dataset',
    argumen: { kataKunci: 'teknologi' },
    mungkinWilayah: 'Teknologi',
  });
  assert.deepEqual(t('kemiskinan jatim'), {
    tool: 'ambil_dataset',
    argumen: { kataKunci: 'kemiskinan jawa timur' },
    mungkinWilayah: 'Kemiskinan Jatim',
  });
  // Statistik komoditas bukan harga hari ini.
  assert.deepEqual(t('produksi beras sulsel'), {
    tool: 'ambil_dataset',
    argumen: { kataKunci: 'produksi beras sulawesi selatan' },
  });
  assert.equal(t('harga beras').tool, 'harga_pangan');
  assert.equal(t('desa wisata').tool, 'cari_wilayah');
});
