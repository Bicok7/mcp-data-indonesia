import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FetchLike } from '../../src/http.js';
import { createServer } from '../../src/server.js';
import { PenyimpananLokal } from '../../src/store.js';
import { setahunKeDepan, sinkronkan, type Laporan } from '../../src/sync.js';
import { fakeFetch, halamanPortal, networkDown } from '../helpers.js';

const STUNTING = halamanPortal(
  [
    { name: 'mati', title: 'Stunting Wonosobo 2025', url: 'https://mati.go.id/1.csv' },
    {
      name: 'baik',
      title: 'Stunting Sleman 2024',
      notes: 'Balita stunting',
      url: 'https://baik.go.id/1.csv',
    },
    { name: 'tak-cocok', title: 'Balita Sehat', notes: 'menyebut stunting', url: 'https://baik.go.id/2.csv' },
  ],
  { total: 1680 },
);
const KOSONG = halamanPortal([], { total: 0 });
const BERKAS = {
  'mati.go.id': { status: 404 },
  'baik.go.id': { text: 'Kecamatan,Balita\nDepok,10\nMlati,20\n' },
};

let folder: string;
let store: PenyimpananLokal;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'mcp-dataset-'));
  store = new PenyimpananLokal(folder);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

async function panggil(impl: FetchLike, name: string, args: Record<string, unknown>) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'uji', version: '1' });
  await Promise.all([createServer({ fetch: impl, store }).connect(a), client.connect(b)]);
  const r = (await client.callTool({ name, arguments: args })) as CallToolResult;
  const teks = r.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
  return { r, teks, data: r.structuredContent as any };
}

describe('ambil_dataset', () => {
  it('menarik dataset pertama yang bisa dibaca, lalu menjawab dari data lokal tanpa request', async () => {
    const f = fakeFetch({ 'data.go.id/dataset?': { text: STUNTING }, ...BERKAS });
    const satu = await panggil(f.impl, 'ambil_dataset', { kataKunci: 'data stunting' });
    expect(satu.data).toMatchObject({
      dataset: { id: 'baik', penjelasan: 'Balita stunting' },
      tabel: { kolom: ['Kecamatan', 'Balita'], jumlahBaris: 2 },
      total: 1680,
      asal: 'sumber',
      gagal: [{ id: 'mati' }],
    });
    expect(satu.teks).toContain('Balita stunting');
    expect(satu.data.lainnya[0]).not.toHaveProperty('berkas');

    const mati = fakeFetch({ 'data.go.id': networkDown() });
    const dua = await panggil(mati.impl, 'ambil_dataset', { kataKunci: 'Stunting', saring: 'mlati' });
    expect(dua.data).toMatchObject({ asal: 'lokal', tabel: { baris: [['Mlati', '20']], jumlahBaris: 1 } });
    expect(mati.calls).toHaveLength(0);

    const tiga = await panggil(mati.impl, 'ambil_dataset', { id: 'baik' });
    expect(tiga.data.asal).toBe('lokal');
  });

  it('salah ketik: memakai ejaan yang diusulkan dan mengatakannya', async () => {
    const f = fakeFetch({
      'q=stuntting': { text: KOSONG },
      'q=stunting': { text: STUNTING },
      'wikipedia.org': { body: { query: { searchinfo: { suggestion: 'stunting' } } } },
      ...BERKAS,
    });
    const { data, teks } = await panggil(f.impl, 'ambil_dataset', { kataKunci: 'stuntting' });
    expect(data).toMatchObject({ koreksi: 'stunting', dataset: { id: 'baik' } });
    expect(teks).toContain('Tidak ada hasil untuk "stuntting"; memakai "stunting"');
  });

  it('tidak mengambil dataset yang hanya mirip, dan menyuruh model tidak mengarang', async () => {
    const f = fakeFetch({ 'data.go.id/dataset?': { text: STUNTING }, ...BERKAS });
    const { data, teks } = await panggil(f.impl, 'ambil_dataset', { kataKunci: 'stunting papua' });
    expect(data.dataset).toBeNull();
    expect(data.tabel).toBeNull();
    expect(data.lainnya).toHaveLength(3);
    expect(teks).toContain('Jangan mengarang');
  });

  it('pengalihan ke alamat rusak dihitung sebagai berkas gagal, bukan error tool', async () => {
    const f = fakeFetch({ 'data.go.id/dataset?': { text: STUNTING }, ...BERKAS });
    const impl: FetchLike = async (url, init) =>
      url.includes('mati.go.id')
        ? new Response(null, { status: 302, headers: { location: 'http://[rusak' } })
        : f.impl(url, init);
    const { data } = await panggil(impl, 'ambil_dataset', { kataKunci: 'stunting' });
    expect(data).toMatchObject({ dataset: { id: 'baik' }, gagal: [{ id: 'mati' }] });
  });

  it('isi yang tersimpan lebih dari 30 hari diambil ulang, dan tetap dipakai kalau servernya mati', async () => {
    const f = fakeFetch({ 'data.go.id/dataset?': { text: STUNTING }, ...BERKAS });
    await panggil(f.impl, 'ambil_dataset', { kataKunci: 'stunting' });
    const { meta, isi } = store.dataset('baik')!;
    const lama = new Date(Date.now() - 40 * 86_400_000);
    store.simpanDataset(meta.dataset, isi, lama);

    const mati = { status: 404 };
    const tanpaServer = fakeFetch({
      'data.go.id/dataset?': { text: STUNTING },
      'mati.go.id': mati,
      'baik.go.id': mati,
    });
    // Kata kunci lain yang menemukan dataset yang sama: tanggal ambilnya harus tetap yang asli.
    for (const args of [{ kataKunci: 'stunting sleman' }, { id: 'baik' }]) {
      const { data } = await panggil(tanpaServer.impl, 'ambil_dataset', args);
      expect(data).toMatchObject({ dataset: { id: 'baik' }, asal: 'lokal', diambilPada: lama.toISOString() });
    }

    const baru = fakeFetch({
      'data.go.id/dataset?': { text: STUNTING },
      'baik.go.id': { text: 'Kecamatan,Balita\nDepok,11\nMlati,21\n' },
    });
    const { data } = await panggil(baru.impl, 'ambil_dataset', { id: 'baik' });
    expect(data).toMatchObject({
      asal: 'sumber',
      tabel: {
        baris: [
          ['Depok', '11'],
          ['Mlati', '21'],
        ],
      },
    });
  });

  it('tanpa kata kunci dan id, atau portal mati tanpa data lokal: pesan error yang jelas', async () => {
    const f = fakeFetch({ 'data.go.id': networkDown() });
    expect((await panggil(f.impl, 'ambil_dataset', {})).teks).toContain('Isi kataKunci atau id');
    const { r, teks } = await panggil(f.impl, 'ambil_dataset', { kataKunci: 'stunting' });
    expect(r.isError).toBe(true);
    expect(teks).toContain('data.go.id');
  });
});

it('cari_dataset mengembalikan daftar tanpa mengunduh isinya', async () => {
  const f = fakeFetch({ 'data.go.id/dataset?': { text: STUNTING } });
  const { data } = await panggil(f.impl, 'cari_dataset', { kataKunci: 'stunting' });
  expect(data.total).toBe(1680);
  expect(data.dataset.map((d: { id: string }) => d.id)).toEqual(['mati', 'baik', 'tak-cocok']);
  expect(f.calls).toHaveLength(1);
});

it('sinkronisasi dataset menyimpan semua yang cocok dan bisa dibaca', async () => {
  const f = fakeFetch({ 'data.go.id/dataset?': { text: STUNTING.replace('1680', '3') }, ...BERKAS });
  const opsi = { bagian: ['dataset'] as const, dataset: ['stunting'], hariIni: '2026-12-14' };
  expect(await sinkronkan(store, f.impl, opsi)).toMatchObject([{ ok: true, jumlah: 1, gagal: 1 }]);
  expect(store.status('2026-12-14').find((d) => d.nama === 'dataset')).toMatchObject({
    ada: true,
    jumlah: 1,
  });

  // Topik yang sudah ditarik dijawab tanpa request, juga untuk kata lain yang ada di judulnya saat portal mati.
  const mati = fakeFetch({ 'data.go.id': networkDown() });
  expect((await panggil(mati.impl, 'ambil_dataset', { kataKunci: 'stunting' })).data.asal).toBe('lokal');
  expect(mati.calls).toHaveLength(0);
  expect((await panggil(mati.impl, 'ambil_dataset', { kataKunci: 'sleman' })).data).toMatchObject({
    asal: 'lokal',
    dataset: { id: 'baik' },
  });
});

it('beberapa topik sekaligus: alasan gagal dihitung, topik yang error tidak menghentikan yang lain', async () => {
  const f = fakeFetch({
    'q=padi': { status: 403 },
    'q=stunting': { text: STUNTING.replace('1680', '3') },
    ...BERKAS,
  });
  const laporan: Laporan[] = [];
  await sinkronkan(store, f.impl, {
    bagian: ['dataset'],
    dataset: ['padi', 'stunting'],
    hariIni: '2026-12-14',
    lapor: (l) => laporan.push(l),
  });
  expect(laporan.find((l) => l.jenis === 'selesai')).toMatchObject({
    jumlah: 1,
    gagal: 2,
    alasan: { 'berkas sudah dihapus (HTTP 404)': 1, 'server menolak atau error (HTTP 4xx/5xx)': 1 },
  });
});

it('setahun ke depan melewati pergantian tahun', () => {
  const b = setahunKeDepan('2026-12-14');
  expect([b.length, b[0], b[1], b[11]]).toEqual([12, '2026-12', '2027-01', '2027-11']);
});
