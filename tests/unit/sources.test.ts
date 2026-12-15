import { describe, expect, it } from 'vitest';
import { SourceError } from '../../src/http.js';
import { fetchQuakes, parseQuake } from '../../src/sources/bmkg.js';
import { fetchRate } from '../../src/sources/kurs.js';
import { fakeFetch, fixture } from '../helpers.js';

describe('BMKG', () => {
  it('mengubah teks BMKG jadi angka dan URL peta guncangan', async () => {
    const { impl } = fakeFetch({ 'autogempa.json': { body: fixture('autogempa.json') } });
    const [q] = await fetchQuakes(impl, 'terbaru');
    expect(q).toEqual({
      waktu: '2026-11-29T01:30:49.000Z',
      waktuWib: '29 Nov 2026 08:30:49 WIB',
      magnitudo: 5.2,
      kedalamanKm: 10,
      lintang: 3,
      bujur: 126.76,
      wilayah: '111 km Tenggara MELONGUANE-SULUT',
      potensiTsunami: 'Tidak berpotensi tsunami',
      dirasakan: null,
      peta: 'https://data.bmkg.go.id/DataMKG/TEWS/20261129083332.mmi.jpg',
    });
  });

  it('membaca daftar 15 gempa, termasuk kolom "Dirasakan"', async () => {
    const { impl } = fakeFetch({ 'gempadirasakan.json': { body: fixture('gempadirasakan.json') } });
    const list = await fetchQuakes(impl, 'dirasakan');
    expect(list).toHaveLength(15);
    expect(list[0]!.dirasakan).toMatch(/^II/);
    expect(list.every((q) => Number.isFinite(q.magnitudo))).toBe(true);
  });

  it('koordinat lintang selatan jadi negatif', () => {
    const q = parseQuake({
      Tanggal: '1 Des 2026',
      Jam: '10:00:00 WIB',
      DateTime: '2026-12-01T03:00:00+00:00',
      Coordinates: '-6.12,106.80',
      Magnitude: '4,8',
      Kedalaman: '33 km',
      Wilayah: 'Laut Jawa',
    });
    expect(q).toMatchObject({
      lintang: -6.12,
      bujur: 106.8,
      magnitudo: 4.8,
      potensiTsunami: null,
      peta: null,
    });
  });

  it('format yang berubah menghasilkan SourceError yang jelas, bukan crash', async () => {
    const { impl } = fakeFetch({ 'autogempa.json': { body: { Infogempa: { gempa: { Tanggal: 'x' } } } } });
    await expect(fetchQuakes(impl, 'terbaru')).rejects.toThrow('Format data gempa dari BMKG berubah.');
    expect(() =>
      parseQuake({ ...(fixture('autogempa.json') as any).Infogempa.gempa, Magnitude: 'besar' }),
    ).toThrow(SourceError);
    expect(() =>
      parseQuake({ ...(fixture('autogempa.json') as any).Infogempa.gempa, DateTime: 'bukan tanggal' }),
    ).toThrow('Format waktu dari BMKG berubah');
  });
});

describe('kurs', () => {
  it('membaca kurs dan tanggal kurs dari sumber', async () => {
    const { impl, calls } = fakeFetch({ 'latest?from=USD&to=IDR': { body: fixture('kurs-usd-idr.json') } });
    expect(await fetchRate(impl, 'USD', 'IDR')).toEqual({
      dari: 'USD',
      ke: 'IDR',
      kurs: 18378,
      tanggalKurs: '2026-11-27',
    });
    expect(calls).toEqual(['https://api.frankfurter.dev/v1/latest?from=USD&to=IDR']);
  });

  it('kurs tanggal tertentu memakai path tanggal', async () => {
    const { impl, calls } = fakeFetch({
      '2026-11-20': { body: { amount: 1, base: 'EUR', date: '2026-11-20', rates: { IDR: 20071 } } },
    });
    await fetchRate(impl, 'EUR', 'IDR', '2026-11-20');
    expect(calls[0]).toBe('https://api.frankfurter.dev/v1/2026-11-20?from=EUR&to=IDR');
  });

  it('mata uang yang sama tidak memanggil sumber', async () => {
    const { impl, calls } = fakeFetch({});
    expect((await fetchRate(impl, 'IDR', 'IDR', '2026-11-20')).kurs).toBe(1);
    expect(calls).toHaveLength(0);
  });
});
