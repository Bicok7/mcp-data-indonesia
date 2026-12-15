import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { describe, expect, it } from 'vitest';
import { StaleWhileErrorCache } from '../../src/cache.js';
import type { FetchLike } from '../../src/http.js';
import { createServer } from '../../src/server.js';
import { fakeFetch, fixture, fixtureText, networkDown } from '../helpers.js';

// Urutan penting: route pertama yang potongan teksnya ada di URL yang dipakai.
const ROUTES = {
  'provinces.json': { body: fixture('wilayah-provinsi.json') },
  'regencies/32.json': { body: fixture('wilayah-kabkota-32.json') },
  'regencies/35.json': { body: fixture('wilayah-kabkota-35.json') },
  'districts/32.73.json': { body: fixture('wilayah-kecamatan-32.73.json') },
  'villages/32.73.': { body: fixture('wilayah-desa-32.73.02.json') },
  'prakiraan-cuaca': { body: fixture('cuaca-32.73.02.1001.json') },
  'alerts/nowcast': { text: fixtureText('peringatan-nowcast.xml') },
  'api/provinces': { body: fixture('pangan-provinsi.json') },
  'province_id=14&': { body: fixture('pangan-diy.json') },
  'province_id=&': { body: fixture('pangan-nasional.json') },
  'kota/cari/bandung': { body: fixture('sholat-cari-bandung.json') },
  'kota/cari/': { status: 404, body: { status: false } },
  'jadwal/1219/2026/12': { body: fixture('sholat-1219-2026-12.json') },
  'jadwal/1219/': { body: fixture('sholat-1219-2026-12-14.json') },
  currencies: { body: fixture('currencies.json') },
  '..': { body: fixture('kurs-seri-usd-idr.json') },
};

async function connect(fetchImpl: FetchLike, cache = new StaleWhileErrorCache()) {
  const server = createServer({ fetch: fetchImpl, cache, today: () => '2026-12-14' });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as CallToolResult;
}

const text = (r: CallToolResult) => (r.content[0] as { text: string }).text;
const data = <T>(r: CallToolResult) => r.structuredContent as T;

describe('cari_wilayah', () => {
  it('mencari kabupaten/kota lintas provinsi, kota didahulukan', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('cari_wilayah', { nama: 'Bandung' });
    const { wilayah } = data<{ wilayah: { kode: string; nama: string; induk: string }[] }>(r);
    expect(wilayah.slice(0, 2).map((w) => w.nama)).toEqual(['Kota Bandung', 'Kabupaten Bandung']);
    expect(wilayah[0]).toMatchObject({ kode: '32.73', tingkat: 'kabupaten/kota', induk: 'Jawa Barat' });
  });

  it('kodeInduk memberi wilayah satu tingkat di bawahnya, bisa disaring nama', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('cari_wilayah', { kodeInduk: '32.73', nama: 'coblong' });
    expect(data<{ wilayah: unknown[] }>(r).wilayah).toEqual([
      { kode: '32.73.02', nama: 'Coblong', tingkat: 'kecamatan', induk: '32.73' },
    ]);
  });

  it('nama yang sama dengan induknya sendiri tidak menghasilkan daftar kosong', async () => {
    // Ditemukan di eval: qwen2.5 memanggil { nama: "Kota Bandung", kodeInduk: "32.73" } untuk "kecamatan di Kota Bandung".
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('cari_wilayah', { kodeInduk: '32.73', nama: 'Kota Bandung' });
    expect(data<{ wilayah: unknown[] }>(r).wilayah).toHaveLength(30);
    expect(text(r)).toContain('Wilayah di bawah Kota Bandung (32.73)');
  });

  it('satu kabupaten/kota yang sama persis langsung disertai kecamatannya', async () => {
    // Ditemukan di demo: setelah satu panggilan, qwen2.5 mengarang daftar kecamatan Sleman.
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('cari_wilayah', { nama: 'Kota Bandung' });
    const { wilayah } = data<{ wilayah: { kode: string; tingkat: string; induk: string }[] }>(r);
    expect(wilayah[0]).toMatchObject({ kode: '32.73', tingkat: 'kabupaten/kota' });
    expect(wilayah.filter((w) => w.tingkat === 'kecamatan')).toHaveLength(30);
    expect(wilayah[1]).toMatchObject({ induk: 'Kota Bandung' });
    // "Bandung" saja cocok dengan kota dan kabupaten, jadi tidak ada kecamatan yang disertakan.
    const umum = data<{ wilayah: { tingkat: string }[] }>(await call('cari_wilayah', { nama: 'Bandung' }));
    expect(umum.wilayah.some((w) => w.tingkat === 'kecamatan')).toBe(false);
  });

  it('tanpa argumen memberi daftar provinsi', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    expect(text(await call('cari_wilayah'))).toContain('32 Jawa Barat (provinsi)');
  });
});

describe('prakiraan_cuaca', () => {
  it('nama kota dan kecamatan diubah jadi kode desa BMKG', async () => {
    const f = fakeFetch(ROUTES);
    const call = await connect(f.impl);
    const r = await call('prakiraan_cuaca', { lokasi: 'Kota Bandung', kecamatan: 'Coblong' });
    expect(r.isError).toBeFalsy();
    expect(f.calls.some((u) => u.endsWith('adm4=32.73.02.1001'))).toBe(true);
    const d = data<{ lokasi: { desa: string }; prakiraan: unknown[]; catatan: string | null }>(r);
    expect(d.lokasi.desa).toBe('Cipaganti');
    expect(d.prakiraan).toHaveLength(17);
    expect(d.catatan).toBeNull();
    expect(text(r)).toContain('Kec. Coblong, Kota Bandung');
  });

  it('hari=1 di malam hari tetap memuat besok, karena hari ini tinggal satu slot', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('prakiraan_cuaca', { lokasi: '32.73.02', hari: 1 });
    expect(data<{ prakiraan: unknown[] }>(r).prakiraan).toHaveLength(9);
  });

  it('tanpa kecamatan memberi catatan kecamatan mana yang dipakai, dan menyebut kabupaten bernama sama', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('prakiraan_cuaca', { lokasi: 'Bandung' });
    const { catatan } = data<{ catatan: string }>(r);
    expect(catatan).toContain('Kabupaten Bandung (32.04)');
    expect(catatan).toContain('dipakai Kecamatan Sukasari');
  });

  it('provinsi, nama yang tidak ada, dan kecamatan yang salah jadi pesan yang jelas', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    expect(text(await call('prakiraan_cuaca', { lokasi: 'Jawa Barat' }))).toMatch(/adalah provinsi/);
    expect(text(await call('prakiraan_cuaca', { lokasi: 'Atlantis' }))).toMatch(/cari_wilayah/);
    const salah = await call('prakiraan_cuaca', { lokasi: 'Kota Bandung', kecamatan: 'Menteng' });
    expect(salah.isError).toBe(true);
    expect(text(salah)).toContain('Coblong');
  });
});

describe('peringatan_cuaca', () => {
  it('menyaring per wilayah dari judul atau daftar kecamatan', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const semua = data<{ peringatan: unknown[] }>(await call('peringatan_cuaca'));
    expect(semua.peringatan).toHaveLength(4);
    const kaltim = await call('peringatan_cuaca', { wilayah: 'Kalimantan Timur' });
    expect(data<{ peringatan: { daerah: string }[] }>(kaltim).peringatan.map((p) => p.daerah)).toEqual([
      'TABANG',
    ]);
    expect(text(await call('peringatan_cuaca', { wilayah: 'Papua' }))).toContain('Tidak ada peringatan');
  });

  it('lebih dari 8 peringatan tanpa saringan diringkas per provinsi', async () => {
    // Ditemukan di demo: dengan 31 peringatan, qwen2.5 menyalin daftar mentah sebagai JSON.
    const xml = fixtureText('peringatan-nowcast.xml');
    const item = xml.match(/<item>[\s\S]*?<\/item>/g)!;
    const banyak = xml
      .replace(item.join(''), [...item, ...item, ...item].join(''))
      .replace(/<\/item>\s*<item>/g, '</item><item>');
    const call = await connect(fakeFetch({ 'alerts/nowcast': { text: banyak } }).impl);
    const r = await call('peringatan_cuaca');
    expect(data<{ peringatan: unknown[] }>(r).peringatan).toHaveLength(12);
    expect(text(r)).toContain('Kalimantan Timur (3 peringatan)');
    expect(text(r)).not.toContain('TABANG');
  });

  it('sumber mati dan belum ada cache: error yang bisa dicoba lagi', async () => {
    const call = await connect(fakeFetch({ 'alerts/nowcast': networkDown() }).impl);
    const r = await call('peringatan_cuaca');
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/Coba lagi/);
  });
});

describe('harga_pangan', () => {
  it('nasional, disaring per komoditas dengan beberapa kata', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('harga_pangan', { komoditas: 'cabai rawit' });
    const d = data<{ wilayah: string; harga: { komoditas: string }[]; tanggal: string }>(r);
    expect(d.wilayah).toBe('Nasional');
    expect(d.tanggal).toBe('2026-12-14');
    expect(d.harga.map((h) => h.komoditas)).toEqual(['Cabai Rawit Merah']);
  });

  it('nama provinsi dicocokkan ke id Badan Pangan; komoditas tanpa laporan disebut', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('harga_pangan', { provinsi: 'Yogyakarta', komoditas: 'beras' });
    expect(data<{ wilayah: string }>(r).wilayah).toBe('D.I Yogyakarta');
    expect(text(r)).toContain('Beras Khusus (Lokal): belum ada laporan hari ini');
  });

  it('beberapa komoditas sekaligus, sebagai daftar atau dipisah koma', async () => {
    // Ditemukan di demo: qwen2.5 mengirim komoditas: ["beras", "cabai", ...] dan sebelumnya ditolak validasi.
    const call = await connect(fakeFetch(ROUTES).impl);
    const daftar = data<{ harga: { komoditas: string }[] }>(
      await call('harga_pangan', { komoditas: ['beras', 'cabai'] }),
    );
    const koma = data<{ harga: { komoditas: string }[] }>(
      await call('harga_pangan', { komoditas: 'beras, cabai' }),
    );
    expect(daftar.harga.length).toBeGreaterThan(2);
    expect(daftar.harga.every((h) => /beras|cabai/i.test(h.komoditas))).toBe(true);
    expect(koma.harga).toEqual(daftar.harga);
  });

  it('komoditas atau provinsi yang tidak ada memberi daftar pilihan', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    expect(text(await call('harga_pangan', { komoditas: 'durian' }))).toContain('Beras Premium');
    expect(text(await call('harga_pangan', { provinsi: 'Atlantis' }))).toContain('Jawa Barat');
  });
});

describe('jadwal_sholat', () => {
  it('hari ini secara bawaan, dan kota didahulukan dari kabupaten', async () => {
    const f = fakeFetch(ROUTES);
    const call = await connect(f.impl);
    const r = await call('jadwal_sholat', { kota: 'Bandung' });
    expect(data<{ lokasi: string }>(r).lokasi).toBe('KOTA BANDUNG');
    expect(f.calls.some((u) => u.endsWith('jadwal/1219/2026-12-14'))).toBe(true);
  });

  it('string kosong untuk argumen opsional dianggap tidak diisi', async () => {
    // Ditemukan di eval: qwen2.5 mengirim { kota: "Surabaya", tanggal: "" }.
    const f = fakeFetch(ROUTES);
    const call = await connect(f.impl);
    const r = await call('jadwal_sholat', { kota: 'Bandung', tanggal: '', bulan: '' });
    expect(r.isError).toBeFalsy();
    expect(f.calls.some((u) => u.endsWith('jadwal/1219/2026-12-14'))).toBe(true);
  });

  it('satu bulan penuh', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('jadwal_sholat', { kota: 'Kota Bandung', bulan: '2026-12' });
    expect(data<{ jadwal: unknown[] }>(r).jadwal).toHaveLength(31);
  });

  it('kota yang tidak dikenal', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('jadwal_sholat', { kota: 'Atlantis' });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain('tidak ditemukan');
  });
});

describe('riwayat_kurs', () => {
  it('menghitung awal, akhir, tertinggi, terendah, dan perubahan', async () => {
    const call = await connect(fakeFetch(ROUTES).impl);
    const r = await call('riwayat_kurs', { mulai: '2026-11-02', sampai: '2026-11-30' });
    expect(r.structuredContent).toMatchObject({
      dari: 'USD',
      ke: 'IDR',
      awal: { tanggal: '2026-11-02', kurs: 18136 },
      akhir: { tanggal: '2026-11-30', kurs: 18395 },
      tertinggi: { tanggal: '2026-11-30', kurs: 18395 },
      terendah: { tanggal: '2026-11-10', kurs: 18062 },
      perubahanPersen: 1.43,
    });
  });

  it('rentang lebih dari setahun, tanggal terbalik, dan mata uang tak dikenal ditolak sebelum memanggil sumber', async () => {
    const f = fakeFetch(ROUTES);
    const call = await connect(f.impl);
    expect(text(await call('riwayat_kurs', { mulai: '2024-01-01', sampai: '2026-01-01' }))).toMatch(
      /1 tahun/,
    );
    expect(text(await call('riwayat_kurs', { mulai: '2026-11-30', sampai: '2026-11-01' }))).toMatch(
      /sebelum/,
    );
    expect(text(await call('riwayat_kurs', { dari: 'XYZ', mulai: '2026-11-02' }))).toMatch(/tidak didukung/);
    expect(f.calls.some((u) => u.includes('..'))).toBe(false);
  });
});
