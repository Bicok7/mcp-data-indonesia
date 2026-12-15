import { describe, expect, it } from 'vitest';
import { rapikan, type Gabungan, type Sel } from '../../src/rapikan.js';
import { ringkasAngka } from '../../src/ringkasan.js';
import { bacaTabel } from '../../src/tabel.js';

const susun = (baris: Sel[][], gabungan: Gabungan[] = []) => rapikan({ baris, gabungan })!;

// Susunannya diambil dari berkas sungguhan di data.go.id.
describe('rapikan', () => {
  it('kepala bertingkat dengan sel gabungan, baris "(1) (2)" yang tersimpan sebagai -1, -2', () => {
    const t = susun(
      [
        ['Tabel Status Gizi Balita 2023'],
        [],
        ['Kecamatan', 'STUNTED', null, null, 'Total'],
        [null, 'Normal', 'Pendek', 'Sangat Pendek', null],
        [-1, -2, -3, -4, -5],
        ['01. SALEM', 2878, 285, 81, 3244],
        ['02. BANTARKAWUNG', 3608, 639, 154, 4401],
        ['Sumber: Dinas Kesehatan'],
        ['Brebes, 3 Januari 2024'],
      ],
      [
        [0, 0, 0, 4],
        [2, 0, 3, 0],
        [2, 1, 2, 3],
        [2, 4, 3, 4],
      ],
    );
    expect(t.judulTabel).toBe('Tabel Status Gizi Balita 2023');
    expect(t.kolom).toEqual([
      'Kecamatan',
      'STUNTED › Normal',
      'STUNTED › Pendek',
      'STUNTED › Sangat Pendek',
      'Total',
    ]);
    expect(t.baris).toEqual([
      ['01. SALEM', 2878, 285, 81, 3244],
      ['02. BANTARKAWUNG', 3608, 639, 154, 4401],
    ]);
    expect(t.catatan).toEqual(['Sumber: Dinas Kesehatan']);
  });

  it('kelompok tetap dikenali di CSV, yang tidak menyimpan sel gabungan', () => {
    const t = susun([
      ['Kecamatan', 'Gizi Kurang', null, 'Gizi Buruk', null],
      [null, '2018', '2019', '2018', '2019'],
      ['Lumbir', 1, 2, 3, 4],
      ['Wangon', 5, 6, 7, 8],
    ]);
    expect(t.kolom).toEqual([
      'Kecamatan',
      'Gizi Kurang › 2018',
      'Gizi Kurang › 2019',
      'Gizi Buruk › 2018',
      'Gizi Buruk › 2019',
    ]);
  });

  it('catatan tercecer di kanan tabel dibuang, dan label yang dipatah disambung', () => {
    const t = susun([
      ['INDIKATOR', '2018', '2019', null, null],
      ['a. Perpustakaan Keliling', 2, 2, null, null],
      ['b. Perpustakaan yang telah mendapat -', 37, 213, null, null],
      ['kan Nomor NPP', null, null, 'koran', 965000],
      ['c. Perpustakaan Desa', 84, 40, null, null],
      ['d. Perpustakaan Sekolah', 575, 575, null, null],
    ]);
    expect(t.kolom).toEqual(['INDIKATOR', '2018', '2019']);
    expect(t.baris[1]).toEqual(['b. Perpustakaan yang telah mendapatkan Nomor NPP', 37, 213]);
    expect(t.baris).toHaveLength(4);
    expect(t.catatan).toEqual([expect.stringContaining('2 kolom tanpa nama')]);
  });

  it('nomor dan nama di bawah satu kepala disatukan; kolom kosong disebut di catatan', () => {
    const t = susun(
      [
        ['Kecamatan', null, '2019', 'Keterangan'],
        ['(1)', null, '(2)', '(3)'],
        [1, 'Lumbir', 6964, null],
        [2, 'Wangon', 13191, null],
        ['Jumlah', null, 20155, null],
      ],
      [[0, 0, 0, 1]],
    );
    expect(t.kolom).toEqual(['Kecamatan', '2019']);
    expect(t.baris).toEqual([
      ['1 Lumbir', 6964],
      ['2 Wangon', 13191],
      ['Jumlah', 20155],
    ]);
    expect(t.catatan).toEqual(['1 kolom tidak diisi instansinya dan tidak ditampilkan: Keterangan.']);
  });

  it('judul yang digabung di atas kolom tidak menjadi nama kelompok', () => {
    const t = susun(
      [
        ['DATA KEJADIAN TAHUN 2019', null, null, null],
        ['NO', 'DESA', 'RUMAH', null],
        [null, null, 'RB', 'RR'],
        [1, 'Sari', 2, 3],
        [2, 'Melati', 4, 5],
      ],
      [
        [0, 0, 0, 3],
        [1, 0, 2, 0],
        [1, 1, 2, 1],
        [1, 2, 1, 3],
      ],
    );
    expect(t.judulTabel).toBe('DATA KEJADIAN TAHUN 2019');
    expect(t.kolom).toEqual(['NO', 'DESA', 'RUMAH › RB', 'RUMAH › RR']);
  });

  it('berkas tanpa kepala: baris pertama tetap jadi data', () => {
    const t = susun([
      [1, 1, 'Perpustakaan Daerah'],
      [2, 2, 'Perpustakaan UPS'],
      [3, 3, 'Perpustakaan PKTJ'],
    ]);
    expect(t.kolom).toEqual(['No', '(tanpa nama)', 'Uraian']);
    expect(t.baris).toHaveLength(3);
  });

  it('baris data "1, 2, 3" tidak dianggap baris nomor kolom, dan nama yang digabung ke bawah diisi', () => {
    const t = susun(
      [
        ['Provinsi', 'Kota', 'Nilai'],
        ['Riau', 'Dumai', 1],
        [null, 'Pekanbaru', 2],
      ],
      [[1, 0, 2, 0]],
    );
    expect(t.baris).toEqual([
      ['Riau', 'Dumai', 1],
      ['Riau', 'Pekanbaru', 2],
    ]);
    expect(
      susun([
        ['No', 'RT', 'Warga'],
        [1, 2, 3],
        [2, 5, 9],
      ]).baris,
    ).toHaveLength(2);
  });

  it('baris "2024" di bawah daftar kecamatan dinamai "Jumlah 2024" kalau memang jumlahnya', () => {
    const t = susun([
      ['Kecamatan', 'Pendek', 'Total'],
      ['Salem', 10, 100],
      ['Bumiayu', 20, 200],
      ['Larangan', 30, 300],
      [2024, 60, 600],
      [2023, 70, 900],
    ]);
    expect(t.baris.slice(-2).map((b) => b[0])).toEqual(['Jumlah 2024', 'Jumlah 2023']);
    expect(ringkasAngka(t.kolom, t.baris)[0]).toMatchObject({
      kolom: 'Pendek',
      maks: 30,
      maksPada: 'Larangan',
    });
  });

  it('gambar yang diberi label CSV ditolak', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x2c, 0x0a, 0x2c, 0x0a]);
    expect(() => bacaTabel(png)).toThrow('gambar');
  });

  it('daftar indikator yang satuannya berbeda-beda tidak diringkas', () => {
    expect(
      ringkasAngka(
        ['INDIKATOR', 'TAHUN › 2019'],
        [
          ['a. Perpustakaan', 575],
          ['b. Buku', 12000],
          ['c. Anggota', 300],
        ],
      ),
    ).toEqual([]);
    expect(
      ringkasAngka(
        ['Kecamatan', 'TAHUN › 2019'],
        [
          ['Salem', 10],
          ['Bumiayu', 30],
        ],
      ),
    ).toMatchObject([{ kolom: 'TAHUN › 2019', rataRata: 20 }]);
  });
});
