import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  ambilIsi,
  ambilPertama,
  bacaHalamanPencarian,
  cocokPenuh,
  kataInti,
  urlPublik,
  urutkan,
  type Dataset,
} from '../../src/sources/dataset.js';
import { ringkasAngka } from '../../src/ringkasan.js';
import { bacaTabel } from '../../src/tabel.js';
import { fakeFetch, halamanPortal } from '../helpers.js';

const dataset = (id: string, judul: string, url: string, lain: Partial<Dataset> = {}): Dataset => ({
  id,
  judul,
  penjelasan: null,
  instansi: 'Kabupaten Sleman',
  diperbarui: null,
  format: ['CSV'],
  halaman: `https://data.go.id/dataset/dataset/${id}`,
  berkas: [{ format: 'CSV', url }],
  ...lain,
});

function xlsx(lembar: string, string: string[] = [], gaya = '') {
  return zipSync({
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${lembar}</sheetData></worksheet>`),
    'xl/sharedStrings.xml': strToU8(`<sst>${string.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`),
    'xl/styles.xml': strToU8(`<styleSheet>${gaya}</styleSheet>`),
  });
}

describe('bacaTabel', () => {
  it('CSV: pemisah titik koma, kutip, BOM, dan baris judul di atas kepala tabel', () => {
    const t = bacaTabel(
      strToU8(
        '﻿Jumlah Penduduk 2025;;\r\n;;\r\nKecamatan;Laki;"Keterangan; lain"\r\nDepok;10;"a ""b"""\r\nMlati;;x\r\n',
      ),
    );
    expect(t.judulTabel).toBe('Jumlah Penduduk 2025');
    expect(t.kolom).toEqual(['Kecamatan', 'Laki', 'Keterangan; lain']);
    expect(t.baris).toEqual([
      ['Depok', '10', 'a "b"'],
      ['Mlati', null, 'x'],
    ]);
  });

  it('CSV dengan encoding Windows-1252 tidak jadi karakter rusak', () => {
    expect(bacaTabel(new Uint8Array([...strToU8('a,b\ncaf'), 0xe9, ...strToU8(',1\n')])).baris[0]![0]).toBe(
      'café',
    );
  });

  it('XLSX: shared string, sel kosong, tanggal, entitas, dan angka pecahan', () => {
    const t = bacaTabel(
      xlsx(
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>' +
          '<row r="2"><c r="A2" t="inlineStr"><is><t>R&amp;D</t></is></c><c r="B2" s="1"><v>46000</v></c><c r="D2"><v>0.30000000000000004</v></c></row>',
        ['Nama', 'Tanggal', 'Nilai'],
        '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs>',
      ),
    );
    expect(t.kolom).toEqual(['Nama', 'Tanggal', 'Nilai']);
    expect(t.baris).toEqual([['R&D', '2025-12-09', 0.3]]);
  });

  it('XLS lama: teks panjang yang terpotong antar-record, tanggal, angka ringkas, dan sampul dilewati', () => {
    const t = bacaTabel(readFileSync(join(import.meta.dirname, '../fixtures/contoh.xls')));
    expect(t.judulTabel).toBe('Garis Kemiskinan Kabupaten Uji');
    expect(t.kolom.slice(0, 6)).toEqual(['Tahun', 'Nama', 'Garis', 'Persen', 'Tanggal', 'Aktif']);
    expect(t.baris).toHaveLength(400);
    for (const [i, b] of t.baris.entries()) {
      const nama = `${i % 3 ? 'Desa' : 'Desa é —'} ${i} ${'x'.repeat(i % 60)}`.trim();
      expect(b.slice(0, 6)).toEqual([
        2004 + (i % 20),
        nama,
        123456789.25 + i,
        12.34,
        '2024-01-02',
        i % 2 ? 'tidak' : 'ya',
      ]);
    }
  });

  it('tabel HTML yang diberi nama .xls dibaca, halaman web biasa ditolak', () => {
    const tabel =
      '<h2>Pajak</h2><table border="1"><tr><th colspan="2">Nama</th><th>2025</th></tr>' +
      '<tr><td>Hotel &amp; Resto</td><td></td><td>1.5</td></tr><tr><td>Parkir<br>tepi jalan<td>x<td>2</table>';
    const t = bacaTabel(strToU8(tabel));
    expect(t.kolom).toEqual(['Nama', 'Nama (2)', '2025']);
    expect(t.baris).toEqual([
      ['Hotel & Resto', null, '1.5'],
      ['Parkir tepi jalan', 'x', '2'],
    ]);
    expect(() => bacaTabel(strToU8(`<!doctype html><script>1</script>${tabel}`))).toThrow('halaman web');
  });

  it('XLS yang terpotong ditolak dengan pesan, bukan crash', () => {
    const utuh = readFileSync(join(import.meta.dirname, '../fixtures/contoh.xls'));
    expect(() => bacaTabel(utuh.subarray(0, 700))).toThrow(/\.xls|Excel/);
  });

  it('JSON di bawah kunci "data", dan kolom internal CKAN dibuang dari CSV', () => {
    expect(bacaTabel(strToU8('{"ok":true,"data":[{"a":1,"b":"x"},{"a":2}]}'))).toEqual({
      judulTabel: null,
      kolom: ['a', 'b'],
      baris: [
        [1, 'x'],
        [2, null],
      ],
    });
    expect(bacaTabel(strToU8('_id,_full_text,Kota\n1,x,Solo\n')).kolom).toEqual(['Kota']);
  });

  it.each([
    ['halaman web', '<!doctype html><p>maaf</p>', 'halaman web'],
    ['PDF', '%PDF-1.7', 'PDF'],
    ['surat dinas', 'Nomor,1\nKepada Yth,Bupati\nPerihal,Laporan\n', 'surat'],
    ['kosong', '  ', 'kosong'],
    ['JSON tanpa daftar', '{"message":"error"}', 'daftar'],
  ])('menolak %s dengan alasan yang jelas', (_, isi, alasan) => {
    expect(() => bacaTabel(strToU8(isi))).toThrow(alasan);
  });
});

describe('pencarian data.go.id', () => {
  it('membaca hasil dari halaman, termasuk teks panjang yang dirujuk', () => {
    const r = bacaHalamanPencarian(
      halamanPortal([{ name: 'a', title: 'Data A', notes: '$26', url: 'https://x.go.id/a.csv' }], {
        total: 321,
        rujukan: { 26: '<p>Penjelasan é panjang</p>' },
      }),
    );
    expect(r.total).toBe(321);
    expect(r.dataset[0]).toMatchObject({
      id: 'a',
      judul: 'Data A',
      penjelasan: 'Penjelasan é panjang',
      format: ['CSV'],
    });
  });

  it('format halaman yang berubah jadi pesan yang jelas', () => {
    expect(() => bacaHalamanPencarian('<html></html>')).toThrow('berubah');
  });

  it('kata umum dibuang, kecuali kalau tidak ada kata lain', () => {
    expect(kataInti('Berapa jumlah penduduk di Sleman?')).toEqual(['penduduk', 'sleman']);
    expect(kataInti('statistik')).toEqual(['statistik']);
  });

  it('dataset daerah lain tidak dianggap cocok walau penjelasannya menyebut kata yang dicari', () => {
    const kalbar = dataset('k', 'Tingkat Kemiskinan', 'https://x.go.id/k.csv', {
      instansi: 'Provinsi Kalimantan Barat',
      penjelasan: 'Sampel diambil di Jawa Timur',
    });
    expect(cocokPenuh(kalbar, 'kemiskinan jawa timur')).toBe(false);
    expect(cocokPenuh(kalbar, 'kemiskinan kalimantan barat')).toBe(true);
  });

  it('judul yang memuat semua kata naik ke atas', () => {
    const urut = urutkan(
      [
        dataset('a', 'Konsumsi Pangan', 'https://x.go.id/a'),
        dataset('b', 'Jumlah Penduduk 2024', 'https://x.go.id/b'),
      ],
      'penduduk',
    );
    expect(urut.map((d) => d.id)).toEqual(['b', 'a']);
  });
});

describe('mengunduh berkas', () => {
  it.each([
    'http://localhost/a.csv',
    'http://127.0.0.1/a.csv',
    'http://2130706433/a.csv',
    'http://[::1]/a.csv',
    'http://192.168.1.1/a',
    'http://server.local/a',
    'http://intranet/a',
    'https://user:rahasia@x.go.id/a',
    'file:///etc/passwd',
    'bukan url',
  ])('menolak alamat yang bukan server publik: %s', (url) => {
    expect(urlPublik(url)).toBeNull();
  });

  it('server publik tanpa nama domain diterima, rentang privat tidak', () => {
    expect(urlPublik('http://103.170.104.187:8080/a.csv')).not.toBeNull();
    for (const ip of [
      '10.0.1.244',
      '172.16.0.1',
      '192.168.1.1',
      '100.64.0.1',
      '169.254.169.254',
      '0.0.0.0',
      '0x7f.1',
    ])
      expect(urlPublik(`http://${ip}/a.csv`), ip).toBeNull();
  });

  it('pengalihan ke alamat lokal juga ditolak', async () => {
    const { impl, calls } = fakeFetch({
      'x.go.id': { status: 302, text: '', headers: { location: 'http://169.254.169.254/latest/meta-data' } },
    });
    await expect(ambilIsi(impl, dataset('a', 'A', 'https://x.go.id/a.csv'))).rejects.toThrow(
      'jaringan internal',
    );
    expect(calls).toHaveLength(1);
  });

  it('melewati berkas yang mati, dan tidak mencoba lagi server yang sertifikatnya rusak', async () => {
    const sertifikat = Object.assign(new TypeError('fetch failed'), {
      cause: { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' },
    });
    const { impl, calls } = fakeFetch({
      'rusak.go.id': { error: sertifikat },
      'mati.go.id': { status: 404 },
      'baik.go.id': { text: 'kota,nilai\nSolo,1\nBoyolali,2\nKlaten,3\n' },
    });
    const r = await ambilPertama(impl, [
      dataset('r1', 'R1', 'https://rusak.go.id/1.csv'),
      dataset('r2', 'R2', 'https://rusak.go.id/2.csv'),
      dataset('m', 'M', 'https://mati.go.id/1.csv'),
      dataset('m2', 'M2', 'https://mati.go.id/2.csv'),
      dataset('b', 'B', 'https://baik.go.id/1.csv'),
    ]);
    expect(r.dataset?.id).toBe('b');
    expect(r.gagal.map((g) => g.alasan)).toEqual([
      'sertifikat HTTPS rusak.go.id tidak valid',
      'berkasnya sudah tidak ada (HTTP 404)',
    ]);
    expect(calls.filter((c) => c.includes('rusak'))).toHaveLength(1);
  });

  it('dataset satu baris hanya dipakai kalau tidak ada yang lebih lengkap', async () => {
    const { impl } = fakeFetch({
      'kecil.go.id': { text: 'kota,nilai\nSolo,1\n' },
      'lengkap.go.id': { text: 'kota,nilai\nSolo,1\nBoyolali,2\nKlaten,3\n' },
      'mati.go.id': { status: 404 },
    });
    const kecil = dataset('k', 'K', 'https://kecil.go.id/1.csv');
    const lengkap = dataset('l', 'L', 'https://lengkap.go.id/1.csv');
    const mati = dataset('m', 'M', 'https://mati.go.id/1.csv');
    expect((await ambilPertama(impl, [kecil, lengkap])).dataset?.id).toBe('l');
    expect((await ambilPertama(impl, [mati, kecil])).dataset?.id).toBe('k');
  });
});

describe('ringkasAngka', () => {
  it('dihitung dari semua baris kecuali total, dengan nama barisnya', () => {
    const r = ringkasAngka(
      ['No', 'Tahun', 'Kode_Wilayah', 'Puskesmas', 'Balita', '%', 'Waktu'],
      [
        [1, 2025, 34.1, 'Kepil 1', '2220', '17,21', '2026-01-01T00:00:00Z'],
        [2, 2025, 34.2, 'Kertek II', 2322, '28,42', '2026-01-01T00:00:01Z'],
        [3, 2025, 34.3, 'Leksono 2', 780, null, '2026-01-01T00:00:02Z'],
        [4, 2025, 34.4, 'Mojotengah', 1000, '20,5', '2026-01-01T00:00:03Z'],
        [null, 2025, null, 'TOTAL', 6322, '20,1', null],
        // Baris total tanpa kata "total".
        [null, 2025, null, 'KAB. WONOSOBO', 6322, '20,1', null],
      ],
    );
    expect(r).toEqual([
      {
        kolom: 'Balita',
        jumlahNilai: 4,
        min: 780,
        minPada: 'Leksono 2',
        maks: 2322,
        maksPada: 'Kertek II',
        rataRata: 1580.5,
        total: 6322,
      },
      expect.objectContaining({ kolom: '%', jumlahNilai: 3, maks: 28.42, total: null }),
    ]);
  });

  it('kolom dengan angka yang bisa dibaca dua cara ("1.234") tidak diringkas', () => {
    expect(
      ringkasAngka(
        ['Kota', 'Nilai'],
        [
          ['Solo', '1.234'],
          ['Klaten', '12.5'],
        ],
      ),
    ).toEqual([]);
    expect(
      ringkasAngka(
        ['Kota', 'Nilai'],
        [
          ['Solo', '1.234.567'],
          ['Klaten', '2.000.000'],
        ],
      )[0]?.maks,
    ).toBe(2_000_000);
  });
});
