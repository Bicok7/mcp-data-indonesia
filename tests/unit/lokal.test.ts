import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PenyimpananLokal } from '../../src/store.js';
import { sinkronkan, type Laporan } from '../../src/sync.js';
import { fakeFetch } from '../helpers.js';

let folder: string;
let store: PenyimpananLokal;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'mcp-di-'));
  store = new PenyimpananLokal(folder);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const HARI_INI = '2026-12-14';
const jadwalHari = (tanggal: string) => ({
  tanggal,
  imsak: '04:00',
  subuh: '04:10',
  terbit: '05:20',
  dhuha: '05:50',
  dzuhur: '11:45',
  ashar: '15:05',
  maghrib: '18:00',
  isya: '19:10',
});

describe('penyimpanan lokal', () => {
  it('tanpa berkas, semua pembacaan null supaya tool memakai sumber langsung', () => {
    expect(store.anakWilayah()).toBeNull();
    expect(store.kurs('USD', 'IDR', undefined, HARI_INI)).toBeNull();
    expect(store.harga(HARI_INI, 'konsumen')).toBeNull();
    expect(store.jadwalSholat('1219', HARI_INI)).toBeNull();
    expect(store.status(HARI_INI).every((d) => !d.ada)).toBe(true);
  });

  it('kurs silang lewat EUR, tanggal libur memakai hari kerja sebelumnya', () => {
    store.simpanKurs(
      {
        '2026-12-11': { USD: 1.1, IDR: 20000 },
        '2026-12-14': { USD: 1.2, IDR: 21000 },
      },
      new Date('2026-12-14T10:00:00Z'),
    );
    expect(store.kurs('USD', 'IDR', '2026-12-13', HARI_INI)).toEqual({
      dari: 'USD',
      ke: 'IDR',
      kurs: 18181.8,
      tanggalKurs: '2026-12-11',
    });
    expect(store.kurs('EUR', 'IDR', undefined, HARI_INI)?.kurs).toBe(21000);
    // Di luar rentang, atau kurs terbaru dari sinkronisasi hari sebelumnya: biarkan sumber menjawab.
    expect(store.kurs('USD', 'IDR', '2026-12-01', HARI_INI)).toBeNull();
    expect(store.kurs('USD', 'IDR', undefined, '2026-12-15')).toBeNull();
    expect(store.seriKurs('USD', 'IDR', '2026-12-11', '2026-12-14', HARI_INI)).toHaveLength(2);
    expect(store.seriKurs('USD', 'IDR', '2026-11-01', '2026-12-14', HARI_INI)).toBeNull();
  });

  it('wilayah per tingkat; null kalau tingkat itu tidak ada di data lokal', () => {
    store.simpanWilayah([
      { kode: '32', nama: 'Jawa Barat' },
      { kode: '32.73', nama: 'Kota Bandung' },
      { kode: '32.73.02', nama: 'Coblong' },
    ]);
    expect(store.anakWilayah()?.map((w) => w.nama)).toEqual(['Jawa Barat']);
    expect(store.anakWilayah('32.73')).toEqual([{ kode: '32.73.02', nama: 'Coblong', tingkat: 'kecamatan' }]);
    expect(store.anakWilayah('32.73.02')).toBeNull();
    expect(store.semuaKabKota()).toEqual([
      { kode: '32.73', nama: 'Kota Bandung', tingkat: 'kabupaten/kota', provinsi: 'Jawa Barat' },
    ]);
  });

  it('jadwal sholat sebulan hanya dipakai kalau semua harinya ada, dan simpanan bertahap digabung', () => {
    const kota = [{ id: '1219', lokasi: 'KOTA BANDUNG' }];
    const desember = Object.fromEntries(
      Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`).map((t) => [
        t,
        jadwalHari(t),
      ]),
    );
    store.simpanSholat(kota, {
      '1219': {
        lokasi: 'KOTA BANDUNG',
        daerah: 'JAWA BARAT',
        hari: { '2027-01-01': jadwalHari('2027-01-01') },
      },
    });
    expect(store.jadwalSholat('1219', '2026-12')).toBeNull();
    store.simpanSholat(kota, { '1219': { lokasi: 'KOTA BANDUNG', daerah: 'JAWA BARAT', hari: desember } });
    expect(store.jadwalSholat('1219', '2026-12')?.jadwal).toHaveLength(31);
    expect(store.jadwalSholat('1219', '2027-01-01')?.jadwal[0]?.tanggal).toBe('2027-01-01');
  });

  it('potret harga yang masih kosong di dini hari kedaluwarsa setelah 30 menit', () => {
    const harga = (hariIni: number | null) => [
      { komoditas: 'Beras', satuan: 'Rp/kg', hariIni, kemarin: 1, selisih: null, persen: null },
    ];
    const diambil = new Date('2026-12-14T17:21:00Z');
    const nanti = (menit: number) => new Date(diambil.getTime() + menit * 60_000);
    const simpan = (n: number | null) =>
      store.simpanHarga(
        HARI_INI,
        [{ level: 'konsumen', harga: harga(n), tanggalKemarin: null }],
        undefined,
        diambil,
      );
    simpan(null);
    expect(store.harga(HARI_INI, 'konsumen', undefined, nanti(10))).not.toBeNull();
    expect(store.harga(HARI_INI, 'konsumen', undefined, nanti(40))).toBeNull();
    // Tetap ada sebagai cadangan kalau sumbernya mati.
    expect(store.hargaTerakhir(HARI_INI, 'konsumen')?.tanggal).toBe(HARI_INI);
    simpan(15000);
    expect(store.harga(HARI_INI, 'konsumen', undefined, nanti(600))).not.toBeNull();
  });

  it('potret harga per tanggal digabung, tidak saling menimpa', () => {
    const harga = [{ komoditas: 'Beras', satuan: 'Rp/kg', hariIni: 1, kemarin: 1, selisih: 0, persen: 0 }];
    store.simpanHarga(HARI_INI, [{ level: 'konsumen', harga, tanggalKemarin: null }]);
    store.simpanHarga(HARI_INI, [{ level: 'konsumen', provinsiId: 12, harga, tanggalKemarin: null }]);
    expect(store.harga(HARI_INI, 'konsumen')).not.toBeNull();
    expect(store.harga(HARI_INI, 'konsumen', 12)).not.toBeNull();
    expect(store.harga(HARI_INI, 'produsen')).toBeNull();
  });
});

describe('sinkronisasi', () => {
  it('semua wilayah, penduduk, dan luas dari berkas SQL; kode luas yang rusak diperbaiki', async () => {
    const wilayah =
      "INSERT INTO wilayah (kode, nama)\nVALUES\n('11','Aceh'),\n('11.10','Kabupaten  Aceh Singkil'),\n" +
      "('11.10.01','Pulau Banyak'),\n('11.10.01.2001','Pasi Kuala Ba''u');\n";
    const opsi = { bagian: ['wilayah'] as const, hariIni: HARI_INI };
    const f = fakeFetch({
      'db/wilayah.sql': { text: wilayah },
      'db/wilayah_penduduk.sql': {
        text: "VALUES\n('0','INDONESIA','1','1','2'),\n('11','Aceh','10','20','30'),\n('11.10','Aceh Singkil','1','2','3');",
      },
      'db/wilayah_luas.sql': { text: "VALUES\n('11','Aceh',56835.019),\n('11.1','Aceh Singkil',1851.615);" },
    });
    await sinkronkan(store, f.impl, opsi);
    expect(store.anakWilayah('11')?.[0]?.nama).toBe('Kabupaten Aceh Singkil');
    expect(store.anakWilayah('11.10.01')?.[0]?.nama).toBe("Pasi Kuala Ba'u");
    const profil = {
      '11': { penduduk: 30, luasKm2: 56835.019 },
      '11.10': { penduduk: 3, luasKm2: 1851.615 },
    };
    expect(store.profilWilayah()).toEqual(profil);

    // Penduduk dan luas gagal: wilayahnya tetap diperbarui, angka lama dipertahankan.
    const sebagian = fakeFetch({ 'db/wilayah.sql': { text: wilayah }, 'db/wilayah_': { status: 404 } });
    expect((await sinkronkan(store, sebagian.impl, opsi))[0]).toMatchObject({ ok: true, gagal: 1 });
    expect(store.profilWilayah()).toEqual(profil);
  });

  const sholatBulan = (id: string) => ({
    status: true,
    data: {
      lokasi: id === '1' ? 'KOTA A' : 'KAB. B',
      daerah: 'PROV',
      jadwal: [{ date: '2026-12-01', ...jadwalHari('x'), tanggal: undefined }],
    },
  });

  it('jeda saat sumber membalas 429, lalu melanjutkan; bagian yang gagal tidak menghentikan yang lain', async () => {
    const f = fakeFetch({
      'kota/semua': {
        body: {
          status: true,
          data: [
            { id: '1', lokasi: 'KOTA A' },
            { id: '2', lokasi: 'KAB. B' },
          ],
        },
      },
      'jadwal/1/': [{ status: 429, headers: { 'retry-after': '0' } }, { body: sholatBulan('1') }],
      'jadwal/2/': { body: sholatBulan('2') },
      'api.frankfurter': { status: 500 },
    });
    const laporan: Laporan[] = [];
    const hasil = await sinkronkan(store, f.impl, {
      bagian: ['kurs', 'sholat'],
      bulanSholat: ['2026-12'],
      hariIni: HARI_INI,
      lapor: (l) => laporan.push(l),
    });
    expect(hasil.map((h) => [h.bagian, h.ok])).toEqual([
      ['kurs', false],
      ['sholat', true],
    ]);
    expect(f.calls.filter((u) => u.includes('jadwal/1/'))).toHaveLength(2);
    expect(store.status(HARI_INI).find((d) => d.nama === 'sholat')?.jumlah).toBe(2);
    expect(laporan.some((l) => l.jenis === 'galat' && l.bagian === 'kurs')).toBe(true);
  });

  it('sumber yang minta menunggu terlalu lama: bagian dihentikan, hasil yang sudah didapat tetap disimpan', async () => {
    const f = fakeFetch({
      'kota/semua': {
        body: {
          status: true,
          data: [
            { id: '1', lokasi: 'KOTA A' },
            { id: '2', lokasi: 'KAB. B' },
          ],
        },
      },
      'jadwal/1/': { body: sholatBulan('1') },
      'jadwal/2/': { status: 429, headers: { 'retry-after': '3600' } },
    });
    const laporan: Laporan[] = [];
    await sinkronkan(store, f.impl, {
      bagian: ['sholat'],
      bulanSholat: ['2026-12'],
      hariIni: HARI_INI,
      lapor: (l) => laporan.push(l),
    });
    expect(laporan.find((l) => l.jenis === 'berhenti')).toMatchObject({ bagian: 'sholat' });
    expect(store.status(HARI_INI).find((d) => d.nama === 'sholat')?.jumlah).toBe(1);
  });
});
