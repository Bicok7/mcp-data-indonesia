import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StaleWhileErrorCache } from '../../src/cache.js';
import type { FetchLike } from '../../src/http.js';
import { createServer } from '../../src/server.js';
import { PenyimpananLokal } from '../../src/store.js';
import { fakeFetch, fixture } from '../helpers.js';

const HARI_INI = '2026-12-14';
let folder: string;
let store: PenyimpananLokal;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'mcp-di-'));
  store = new PenyimpananLokal(folder);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

async function connect(fetchImpl: FetchLike, today = () => HARI_INI) {
  const server = createServer({
    fetch: fetchImpl,
    cache: new StaleWhileErrorCache(),
    today,
    store,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as CallToolResult;
}

const data = <T>(r: CallToolResult) => r.structuredContent as T;
const text = (r: CallToolResult) => (r.content[0] as { text: string }).text;

describe('tool dengan data lokal', () => {
  it('kurs, riwayat kurs, wilayah, dan jadwal sholat dijawab dari data lokal tanpa request ke sumber', async () => {
    store.simpanKurs({ '2026-12-11': { USD: 1.1, IDR: 20000 }, '2026-12-14': { USD: 1.2, IDR: 21000 } });
    store.simpanWilayah(
      [
        { kode: '34', nama: 'Daerah Istimewa Yogyakarta' },
        { kode: '34.04', nama: 'Kabupaten Sleman' },
        { kode: '34.04.01', nama: 'Gamping' },
        { kode: '34.04.01.2001', nama: 'Balecatur' },
      ],
      { '34.04': { penduduk: 1125571, luasKm2: 573.749 } },
    );
    const f = fakeFetch({});
    const call = await connect(f.impl);

    const kurs = await call('kurs', { dari: 'USD', jumlah: 10 });
    expect(data<{ kurs: number; asal: string }>(kurs)).toMatchObject({ kurs: 17500, asal: 'lokal' });
    expect(text(kurs)).toContain('data lokal');

    const seri = await call('riwayat_kurs', { dari: 'USD', mulai: '2026-12-11' });
    expect(data<{ data: unknown[]; asal: string }>(seri)).toMatchObject({ asal: 'lokal' });

    const wilayah = await call('cari_wilayah', { nama: 'Sleman' });
    expect(data<{ wilayah: { nama: string }[]; asal: string }>(wilayah)).toMatchObject({ asal: 'lokal' });
    expect(data<{ wilayah: { nama: string }[] }>(wilayah).wilayah.map((w) => w.nama)).toEqual([
      'Kabupaten Sleman',
      'Gamping',
    ]);
    expect(text(wilayah)).toContain('penduduk 1.125.571 jiwa, luas 573,749 km²');
    // Nama desa hanya bisa dicari se-Indonesia dari data lokal.
    expect(data(await call('cari_wilayah', { nama: 'Desa Balecatur' }))).toMatchObject({
      wilayah: [{ kode: '34.04.01.2001', induk: 'Gamping, Kabupaten Sleman, Daerah Istimewa Yogyakarta' }],
    });
    expect(f.calls).toEqual([]);
  });

  it('harga yang diambil langsung ikut disimpan, jadi permintaan berikutnya dari data lokal', async () => {
    const f = fakeFetch({ 'province_id=&': { body: fixture('pangan-nasional.json') } });
    const call = await connect(f.impl);
    const pertama = await call('harga_pangan', { komoditas: 'beras' });
    expect(data<{ asal: string }>(pertama).asal).toBe('sumber');
    expect(JSON.parse(readFileSync(join(folder, 'pangan', `${HARI_INI}.json`), 'utf8')).data).toHaveProperty(
      'konsumen:nasional',
    );

    const call2 = await connect(fakeFetch({}).impl);
    const kedua = await call2('harga_pangan', { komoditas: 'beras' });
    expect(data<{ asal: string; harga: unknown[] }>(kedua)).toMatchObject({ asal: 'lokal' });
    expect(data<{ harga: unknown[] }>(kedua).harga).toEqual(data<{ harga: unknown[] }>(pertama).harga);
  });

  it('harga yang diambil menjelang tengah malam tidak disimpan sebagai harga hari berikutnya', async () => {
    const f = fakeFetch({ 'province_id=&': { body: fixture('pangan-nasional.json') } });
    let hariIni = HARI_INI;
    const call = await connect(f.impl, () => hariIni);
    await call('harga_pangan');
    hariIni = '2026-12-15';
    const besok = await call('harga_pangan');
    expect(data(besok)).toMatchObject({ asal: 'sumber', tanggal: '2026-12-15' });
    expect(f.calls).toHaveLength(2);
  });

  it('Badan Pangan mati: memakai potret terakhir dengan tanggalnya dan tanda data lama', async () => {
    const harga = [
      { komoditas: 'Beras', satuan: 'Rp/kg', hariIni: 15000, kemarin: 15000, selisih: 0, persen: 0 },
    ];
    const provinsi = [{ id: 12, nama: 'Jawa Timur' }];
    store.simpanHarga(
      '2026-12-12',
      [{ level: 'konsumen', provinsiId: 12, harga, tanggalKemarin: null }],
      provinsi,
    );
    const call = await connect(fakeFetch({ badanpangan: { status: 503 } }).impl);
    const r = await call('harga_pangan', { komoditas: 'beras', provinsi: 'Jawa Timur' });
    expect(data(r)).toMatchObject({ tanggal: '2026-12-12', dataLama: true, asal: 'lokal' });
    expect(text(r)).toContain('PERHATIAN');
    // Tidak ada potret untuk tingkat produsen: tetap error, bukan data yang salah.
    expect((await call('harga_pangan', { provinsi: 'Jawa Timur', tingkat: 'produsen' })).isError).toBe(true);
  });

  it('data yang tidak ada di lokal tetap diambil dari sumber', async () => {
    store.simpanKurs({ '2026-12-11': { USD: 1.1, IDR: 20000 } });
    const f = fakeFetch({
      currencies: { body: fixture('currencies.json') },
      latest: { body: fixture('kurs-usd-idr.json') },
      '2020-01-02': { body: fixture('kurs-usd-idr.json') },
    });
    const call = await connect(f.impl);
    // Tanggal di luar rentang lokal.
    expect(data<{ asal: string }>(await call('kurs', { dari: 'USD', tanggal: '2020-01-02' })).asal).toBe(
      'sumber',
    );
  });

  it('status_data menyebut apa yang sudah dan belum disinkronkan', async () => {
    store.simpanKurs({ '2026-12-14': { USD: 1.2, IDR: 21000 } });
    const call = await connect(fakeFetch({}).impl);
    const r = await call('status_data');
    const { data: daftar, folder: f } = data<{ data: { nama: string; ada: boolean }[]; folder: string }>(r);
    expect(f).toBe(folder);
    expect(Object.fromEntries(daftar.map((d) => [d.nama, d.ada]))).toEqual({
      dataset: false,
      wilayah: false,
      kurs: true,
      pangan: false,
      sholat: false,
    });
  });
});
