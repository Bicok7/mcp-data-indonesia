import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { describe, expect, it } from 'vitest';
import { StaleWhileErrorCache } from '../../src/cache.js';
import type { FetchLike } from '../../src/http.js';
import { createServer } from '../../src/server.js';
import { fakeFetch, fixture, networkDown } from '../helpers.js';

const ROUTES = {
  'autogempa.json': { body: fixture('autogempa.json') },
  'gempaterkini.json': { body: fixture('gempaterkini.json') },
  'gempadirasakan.json': { body: fixture('gempadirasakan.json') },
  currencies: { body: fixture('currencies.json') },
  'latest?from=USD&to=IDR': { body: fixture('kurs-usd-idr.json') },
  '2026-11-21?from=USD&to=IDR': {
    body: { amount: 1, base: 'USD', date: '2026-11-20', rates: { IDR: 18263 } },
  },
};

async function connect(fetchImpl: FetchLike, cache = new StaleWhileErrorCache()) {
  const server = createServer({ fetch: fetchImpl, cache, today: () => '2026-11-29' });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as CallToolResult;
  return { client, call };
}

const text = (r: CallToolResult) => (r.content[0] as { text: string }).text;

describe('daftar tool', () => {
  it('sebelas tool terdaftar, semuanya read-only dan punya skema output', async () => {
    const { client } = await connect(fakeFetch(ROUTES).impl);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'ambil_dataset',
      'cari_dataset',
      'cari_wilayah',
      'daftar_gempa',
      'gempa_terbaru',
      'harga_pangan',
      'hitung_hari_kerja',
      'jadwal_sholat',
      'kurs',
      'libur_nasional',
      'peringatan_cuaca',
      'prakiraan_cuaca',
      'riwayat_kurs',
      'status_data',
    ]);
    for (const t of tools) {
      expect(t.annotations?.readOnlyHint).toBe(true);
      expect(t.outputSchema?.type).toBe('object');
      expect(t.description!.length).toBeGreaterThan(60);
    }
  });

  it('server mengirim instruksi untuk menyebut BMKG sebagai sumber', async () => {
    const { client } = await connect(fakeFetch(ROUTES).impl);
    expect(client.getInstructions()).toContain('sebutkan BMKG sebagai sumber');
  });
});

describe('gempa', () => {
  it('gempa_terbaru: teks dan data terstruktur', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('gempa_terbaru');
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain('M5,2, kedalaman 10 km, 29 Nov 2026 08:30:49 WIB');
    expect(r.structuredContent).toMatchObject({ sumber: 'BMKG (data.bmkg.go.id)', dataLama: false });
  });

  it('daftar_gempa: saring wilayah dan magnitudo', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const all = await call('daftar_gempa', { jenis: 'dirasakan' });
    expect((all.structuredContent as { gempa: unknown[] }).gempa).toHaveLength(15);

    const aceh = await call('daftar_gempa', { jenis: 'dirasakan', wilayah: 'aceh' });
    const list = (aceh.structuredContent as { gempa: { wilayah: string; dirasakan: string | null }[] }).gempa;
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((q) => `${q.wilayah} ${q.dirasakan}`.toLowerCase().includes('aceh'))).toBe(true);

    const none = await call('daftar_gempa', { magnitudoMin: 9.5 });
    expect(text(none)).toContain('Tidak ada gempa yang cocok dengan M9,5 ke atas');
  });

  it('memakai cache 60 detik: dua panggilan, satu request', async () => {
    const f = fakeFetch(ROUTES);
    const { call } = await connect(f.impl);
    await call('gempa_terbaru');
    await call('gempa_terbaru');
    expect(f.calls.filter((u) => u.includes('autogempa'))).toHaveLength(1);
  });

  it('BMKG mati dan belum ada cache: error yang bisa dibaca model, bukan crash', async () => {
    const { call } = await connect(fakeFetch({ 'autogempa.json': networkDown() }).impl);
    const r = await call('gempa_terbaru');
    expect(r.isError).toBe(true);
    expect(text(r)).toBe('Tidak bisa terhubung ke BMKG (data.bmkg.go.id). Coba lagi beberapa saat lagi.');
  });

  it('BMKG mengirim daftar kosong: pesan yang jelas, bukan crash', async () => {
    const { call } = await connect(
      fakeFetch({ 'autogempa.json': { body: { Infogempa: { gempa: [] } } } }).impl,
    );
    const r = await call('gempa_terbaru');
    expect(r.isError).toBe(true);
    expect(text(r)).toContain('BMKG tidak mengirim data gempa');
  });

  it('BMKG mati setelah pernah berhasil: data lama dikirim dengan peringatan', async () => {
    let t = 0;
    const cache = new StaleWhileErrorCache(() => t);
    let down = false;
    const ok = fakeFetch(ROUTES).impl;
    const flaky: FetchLike = (url, init) =>
      down ? Promise.reject(new TypeError('fetch failed')) : ok(url, init);
    const { call } = await connect(flaky, cache);

    await call('gempa_terbaru');
    down = true;
    t = 5 * 60_000;
    const r = await call('gempa_terbaru');
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain('PERHATIAN: Tidak bisa terhubung ke BMKG');
    expect(r.structuredContent).toMatchObject({ dataLama: true });
  });
});

describe('kurs', () => {
  it('konversi dengan format angka Indonesia', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('kurs', { dari: 'usd', jumlah: 250 });
    expect(text(r)).toContain('250 USD = 4.594.500 IDR (kurs tanggal 2026-11-27)');
    expect(r.structuredContent).toMatchObject({ dari: 'USD', ke: 'IDR', hasil: 4_594_500, kurs: 18378 });
  });

  it('tanggal akhir pekan: memberi tahu kurs hari kerja yang dipakai', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('kurs', { tanggal: '2026-11-21' });
    expect(text(r)).toContain('2026-11-21 bukan hari kerja ECB, jadi dipakai kurs 2026-11-20');
  });

  it('menolak mata uang tidak dikenal dan tanggal di masa depan', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r1 = await call('kurs', { dari: 'XYZ' });
    expect(r1.isError).toBe(true);
    expect(text(r1)).toMatch(/^Mata uang XYZ tidak didukung\. Yang tersedia: .*IDR/);

    const r2 = await call('kurs', { tanggal: '2026-12-31' });
    expect(text(r2)).toBe('Kurs untuk tanggal di masa depan belum ada.');
  });

  it('argumen yang salah ketik ditolak, bukan diganti nilai bawaan diam-diam', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('libur_nasional', { tahun: 2027, termasikutiBersama: false });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain('termasikutiBersama');
  });

  it('input yang salah format ditolak oleh skema', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('kurs', { tanggal: '31-12-2026' });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain('Gunakan format YYYY-MM-DD');
  });
});

describe('libur dan hari kerja', () => {
  it('libur_nasional per bulan', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('libur_nasional', { tahun: 2027, bulan: 3 });
    expect(text(r)).toContain('Rabu, 2027-03-10: Idulfitri 1448 Hijriah');
    expect(text(r)).toContain('(cuti bersama)');
    expect(text(r)).toContain('Nomor 1205, 3, dan 2 Tahun 2026');
  });

  it('tahun tanpa data', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('libur_nasional', { tahun: 2030 });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain('Data libur tahun 2030 belum tersedia');
  });

  it('hitung_hari_kerja untuk minggu Lebaran', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('hitung_hari_kerja', { dari: '2026-03-16', sampai: '2026-03-27' });
    expect(text(r)).toMatch(/^5 hari kerja dari Senin 2026-03-16 sampai 2026-03-27/);
    expect(r.structuredContent).toMatchObject({ hariKerja: 5, hariLibur: 5 });
  });

  it('hitung_hari_kerja dengan tanggal terbalik', async () => {
    const { call } = await connect(fakeFetch(ROUTES).impl);
    const r = await call('hitung_hari_kerja', { dari: '2026-03-27', sampai: '2026-03-16' });
    expect(r.isError).toBe(true);
    expect(text(r)).toBe('Tanggal "sampai" tidak boleh sebelum tanggal "dari".');
  });

  it('tool libur tidak memanggil internet sama sekali', async () => {
    const f = fakeFetch({});
    const { call } = await connect(f.impl);
    await call('libur_nasional', { tahun: 2026 });
    await call('hitung_hari_kerja', { dari: '2026-01-01', sampai: '2026-12-31' });
    expect(f.calls).toHaveLength(0);
  });
});
