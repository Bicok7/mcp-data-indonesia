import { describe, expect, it } from 'vitest';
import { countWorkingDays, describeDay, holidaysFor, UnsupportedYearError } from '../../src/sources/libur.js';
import { HOLIDAYS } from '../../src/sources/libur-data.js';

describe('data SKB', () => {
  // Jumlah hari sesuai yang tertulis di pengumuman setneg.go.id.
  it.each([
    [2026, 17, 8],
    [2027, 18, 8],
  ])('tahun %i: %i hari libur nasional dan %i hari cuti bersama', (year, libur, cuti) => {
    const days = HOLIDAYS[year]!.libur;
    expect(days.filter((h) => h.jenis === 'libur-nasional')).toHaveLength(libur);
    expect(days.filter((h) => h.jenis === 'cuti-bersama')).toHaveLength(cuti);
  });

  it('semua tanggal valid, berada di tahunnya, dan urut', () => {
    for (const [year, data] of Object.entries(HOLIDAYS)) {
      const dates = data.libur.map((h) => h.tanggal);
      for (const d of dates) {
        expect(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10)).toBe(d);
        expect(d.startsWith(year)).toBe(true);
      }
      expect([...dates].sort()).toEqual(dates);
    }
  });

  it('tidak ada tanggal yang dicatat dua kali dengan jenis yang sama', () => {
    for (const data of Object.values(HOLIDAYS)) {
      const keys = data.libur.map((h) => `${h.tanggal}:${h.jenis}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe('holidaysFor', () => {
  it('menyaring per bulan dan menyertakan nama hari', () => {
    const r = holidaysFor(2026, { month: 3 });
    expect(r.libur.map((h) => `${h.tanggal} ${h.hari}`)).toEqual([
      '2026-03-18 Rabu',
      '2026-03-19 Kamis',
      '2026-03-20 Jumat',
      '2026-03-21 Sabtu',
      '2026-03-22 Minggu',
      '2026-03-23 Senin',
      '2026-03-24 Selasa',
    ]);
  });

  it('bisa tanpa cuti bersama', () => {
    expect(holidaysFor(2026, { month: 3, includeCutiBersama: false }).libur).toHaveLength(3);
  });

  it('tahun tanpa data memberi pesan yang menyebut tahun yang tersedia', () => {
    expect(() => holidaysFor(2030)).toThrow(UnsupportedYearError);
    expect(() => holidaysFor(2030)).toThrow('Yang tersedia: 2026, 2027');
  });
});

describe('countWorkingDays', () => {
  it('minggu Lebaran 2026, dengan dan tanpa cuti bersama', () => {
    const asn = countWorkingDays('2026-03-16', '2026-03-27');
    expect(asn).toMatchObject({ hariKalender: 12, akhirPekan: 2, hariKerja: 5, hariLibur: 5 });

    const swasta = countWorkingDays('2026-03-16', '2026-03-27', { cutiBersamaLibur: false });
    expect(swasta).toMatchObject({ hariKerja: 9, hariLibur: 1 });
    expect(swasta.libur.map((h) => h.tanggal)).toEqual(['2026-03-19']);
  });

  it('libur yang jatuh di hari Minggu tidak mengurangi hari kerja dua kali', () => {
    // Waisak 31 Mei 2026 hari Minggu.
    const r = countWorkingDays('2026-05-25', '2026-05-31');
    expect(r).toMatchObject({ hariKerja: 3, akhirPekan: 2, hariLibur: 2 });
    expect(r.libur.map((h) => h.tanggal)).toEqual(['2026-05-27', '2026-05-28']);
  });

  it('melintasi pergantian tahun', () => {
    const r = countWorkingDays('2026-12-21', '2027-01-08');
    // 15 hari Senin-Jumat; libur: 24 Des (cuti), 25 Des, 1 Jan, 5 Jan.
    expect(r).toMatchObject({ hariKalender: 19, hariKerja: 11, hariLibur: 4 });
  });

  it('rentang satu hari dan urutan tanggal terbalik', () => {
    expect(countWorkingDays('2026-08-17', '2026-08-17')).toMatchObject({
      hariKalender: 1,
      hariKerja: 0,
      hariLibur: 1,
    });
    expect(() => countWorkingDays('2026-08-18', '2026-08-17')).toThrow(RangeError);
  });

  it('menolak rentang yang menyentuh tahun tanpa data', () => {
    expect(() => countWorkingDays('2027-12-20', '2028-01-05')).toThrow(UnsupportedYearError);
  });
});

describe('describeDay', () => {
  it('satu tanggal bisa sekaligus akhir pekan dan libur', () => {
    expect(describeDay('2026-03-21')).toMatchObject({ hari: 'Sabtu', akhirPekan: true, hariKerja: false });
    expect(describeDay('2026-03-21').libur[0]!.nama).toBe('Idulfitri 1447 H');
  });
});
