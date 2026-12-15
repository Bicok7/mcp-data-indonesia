import { describe, expect, it } from 'vitest';
import { SourceError } from '../../src/http.js';
import { fetchPrakiraan } from '../../src/sources/cuaca.js';
import { fetchRateSeries } from '../../src/sources/kurs.js';
import { fetchHargaPangan } from '../../src/sources/pangan.js';
import { parsePeringatan } from '../../src/sources/peringatan.js';
import { cariKotaSholat, fetchJadwalSholat } from '../../src/sources/sholat.js';
import { cariNama, fetchWilayah, normalisasiNama, tingkatKode } from '../../src/sources/wilayah.js';
import { fakeFetch, fixture, fixtureText } from '../helpers.js';

describe('wilayah', () => {
  it('normalisasi membuang awalan administratif dan tanda baca', () => {
    expect(normalisasiNama('Kota Adm. Jakarta Selatan')).toBe('jakarta selatan');
    expect(normalisasiNama('KABUPATEN  Sleman')).toBe('sleman');
    expect(normalisasiNama('D.I Yogyakarta')).toBe('di yogyakarta');
    expect(normalisasiNama('Provinsi Jawa Barat')).toBe('jawa barat');
  });

  it('pencarian mendahulukan nama persis, lalu kota kalau jenisnya tidak disebut', () => {
    const daftar = [
      { nama: 'Kabupaten Bandung Barat' },
      { nama: 'Kabupaten Bandung' },
      { nama: 'Kota Bandung' },
    ];
    expect(cariNama(daftar, 'Bandung').map((w) => w.nama)).toEqual([
      'Kota Bandung',
      'Kabupaten Bandung',
      'Kabupaten Bandung Barat',
    ]);
    expect(cariNama(daftar, 'Kabupaten Bandung')[0]!.nama).toBe('Kabupaten Bandung');
    expect(cariNama(daftar, 'Surabaya')).toEqual([]);
  });

  it('tingkat dari jumlah bagian kode', () => {
    expect(tingkatKode('32')).toBe('provinsi');
    expect(tingkatKode('32.73')).toBe('kabupaten/kota');
    expect(tingkatKode('32.73.02')).toBe('kecamatan');
    expect(tingkatKode('32.73.02.1001')).toBe('desa/kelurahan');
  });

  it('memilih berkas sesuai tingkat induk dan menolak kode yang salah', async () => {
    const f = fakeFetch({ 'districts/32.73.json': { body: fixture('wilayah-kecamatan-32.73.json') } });
    const kec = await fetchWilayah(f.impl, '32.73');
    expect(kec[1]).toEqual({ kode: '32.73.02', nama: 'Coblong', tingkat: 'kecamatan' });
    expect(f.calls[0]).toBe('https://wilayah.id/api/districts/32.73.json');
    await expect(fetchWilayah(f.impl, '3273')).rejects.toThrow(RangeError);
    await expect(fetchWilayah(f.impl, '32.73.02.1001')).rejects.toThrow(/paling bawah/);
  });
});

describe('prakiraan cuaca', () => {
  it('meratakan slot per hari dan memetakan nama kolom BMKG', async () => {
    const f = fakeFetch({ 'prakiraan-cuaca': { body: fixture('cuaca-32.73.02.1001.json') } });
    const r = await fetchPrakiraan(f.impl, '32.73.02.1001');
    expect(r.lokasi).toMatchObject({ kode: '32.73.02.1001', desa: 'Cipaganti', kecamatan: 'Coblong' });
    expect(r.prakiraan).toHaveLength(17);
    expect(r.prakiraan[0]).toMatchObject({ waktuLokal: '2026-12-14 22:00' });
    expect(typeof r.prakiraan[0]!.suhu).toBe('number');
  });

  it('format yang berubah jadi SourceError, bukan crash', async () => {
    const f = fakeFetch({ 'prakiraan-cuaca': { body: { data: [] } } });
    await expect(fetchPrakiraan(f.impl, '32.73.02.1001')).rejects.toThrow(SourceError);
  });
});

describe('peringatan dini cuaca', () => {
  it('membaca judul, provinsi, daerah, dan batas waktu dari RSS', () => {
    const daftar = parsePeringatan(fixtureText('peringatan-nowcast.xml'));
    expect(daftar).toHaveLength(4);
    const kaltim = daftar.find((p) => p.provinsi === 'Kalimantan Timur')!;
    expect(kaltim.daerah).toBe('TABANG');
    expect(kaltim.berlakuHingga).toBe('15 December 2026, 00:10 WITA');
    expect(kaltim.terbit).toMatch(/^2026-12-14T/);
    expect(kaltim.tautan).toMatch(/_alert\.xml$/);
  });

  it('RSS tanpa item berarti tidak ada peringatan; bukan RSS berarti format berubah', () => {
    expect(parsePeringatan('<rss version="2.0"><channel></channel></rss>')).toEqual([]);
    expect(() => parsePeringatan('<html>maintenance</html>')).toThrow(SourceError);
  });
});

describe('harga pangan', () => {
  it('harga 0 dari sumber berarti belum ada laporan, bukan gratis', async () => {
    const f = fakeFetch({ 'province_id=14': { body: fixture('pangan-diy.json') } });
    const r = await fetchHargaPangan(f.impl, 'konsumen', 14);
    const khusus = r.harga.find((h) => h.komoditas === 'Beras Khusus (Lokal)')!;
    expect(khusus).toMatchObject({ hariIni: null, selisih: null, persen: null });
    expect(r.harga[0]).toEqual({
      komoditas: 'Beras Premium',
      satuan: 'Rp/kg',
      hariIni: 15504,
      kemarin: 15479,
      selisih: 25,
      persen: 0.16,
    });
    expect(r.tanggalKemarin).toBe('2026-12-13');
    expect(f.calls[0]).toContain('level_harga_id=3');
  });
});

describe('jadwal sholat', () => {
  it('satu hari dan satu bulan memakai bentuk yang sama', async () => {
    const f = fakeFetch({
      '1219/2026-12-14': { body: fixture('sholat-1219-2026-12-14.json') },
      '1219/2026/12': { body: fixture('sholat-1219-2026-12.json') },
    });
    const hari = await fetchJadwalSholat(f.impl, '1219', '2026-12-14');
    expect(hari.jadwal).toEqual([
      expect.objectContaining({ tanggal: '2026-12-14', subuh: '04:05', maghrib: '18:07' }),
    ]);
    const bulan = await fetchJadwalSholat(f.impl, '1219', '2026-12');
    expect(bulan.jadwal).toHaveLength(31);
    expect(bulan.lokasi).toBe('KOTA BANDUNG');
  });

  it('kota yang tidak ada (404 dari sumber) jadi daftar kosong', async () => {
    const f = fakeFetch({ 'kota/cari': { status: 404, body: { status: false, message: 'data not found' } } });
    expect(await cariKotaSholat(f.impl, 'xyz')).toEqual([]);
  });
});

describe('riwayat kurs', () => {
  it('diurutkan per tanggal', async () => {
    const f = fakeFetch({ '..': { body: fixture('kurs-seri-usd-idr.json') } });
    const data = await fetchRateSeries(f.impl, 'USD', 'IDR', '2026-11-02', '2026-11-30');
    expect(data).toHaveLength(21);
    expect(data[0]).toEqual({ tanggal: '2026-11-02', kurs: 18136 });
    expect(data.at(-1)).toEqual({ tanggal: '2026-11-30', kurs: 18395 });
    expect(f.calls[0]).toContain('2026-11-02..2026-11-30?from=USD&to=IDR');
  });
});
