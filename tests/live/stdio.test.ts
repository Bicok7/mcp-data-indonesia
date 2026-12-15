import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Menjalankan dist/index.js persis seperti Claude Desktop atau Cursor menjalankannya (proses terpisah, stdio),
 * lalu memanggil setiap tool ke sumber data sungguhan.
 */
describe('server hasil build lewat stdio, sumber data sungguhan', () => {
  const client = new Client({ name: 'uji-live', version: '0' });
  const folder = mkdtempSync(join(tmpdir(), 'mcp-live-'));

  beforeAll(async () => {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ['dist/index.js'],
        stderr: 'pipe',
        // Folder kosong, supaya yang diuji sumbernya, bukan hasil `npm run sync` di komputer ini.
        env: { ...getDefaultEnvironment(), MCP_DATA_INDONESIA_DIR: folder },
      }),
    );
  });

  afterAll(async () => {
    await client.close();
    rmSync(folder, { recursive: true, force: true });
  });

  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as CallToolResult;

  it('gempa_terbaru dari BMKG', async () => {
    const r = await call('gempa_terbaru');
    expect(r.isError).toBeFalsy();
    const q = (r.structuredContent as { gempa: { magnitudo: number; waktu: string }[] }).gempa[0]!;
    expect(q.magnitudo).toBeGreaterThan(0);
    // Gempa terbaru yang dicatat BMKG hampir selalu dalam beberapa hari terakhir.
    expect(Date.now() - Date.parse(q.waktu)).toBeLessThan(30 * 86_400_000);
  });

  it('daftar_gempa M5+ berisi 15 kejadian', async () => {
    const r = await call('daftar_gempa', { jenis: 'm5' });
    expect((r.structuredContent as { gempa: unknown[] }).gempa).toHaveLength(15);
  });

  it('kurs USD ke IDR masuk akal', async () => {
    const r = await call('kurs', { dari: 'USD', ke: 'IDR' });
    expect(r.isError).toBeFalsy();
    const { kurs } = r.structuredContent as { kurs: number };
    expect(kurs).toBeGreaterThan(10_000);
    expect(kurs).toBeLessThan(30_000);
  });

  it('libur dan hari kerja bekerja tanpa internet', async () => {
    const r = await call('hitung_hari_kerja', { dari: '2027-03-08', sampai: '2027-03-19' });
    expect(r.structuredContent).toMatchObject({ hariKalender: 12 });
  });

  it('prakiraan_cuaca BMKG untuk kota yang dicari lewat kode wilayah', async () => {
    const r = await call('prakiraan_cuaca', { lokasi: 'Kota Bandung', kecamatan: 'Coblong' });
    expect(r.isError).toBeFalsy();
    const d = r.structuredContent as { lokasi: { kotaKabupaten: string }; prakiraan: { suhu: number }[] };
    expect(d.lokasi.kotaKabupaten).toBe('Kota Bandung');
    expect(d.prakiraan.length).toBeGreaterThan(4);
    for (const s of d.prakiraan) expect(s.suhu).toBeGreaterThan(5);
  }, 60_000);

  it('peringatan_cuaca membaca RSS BMKG', async () => {
    const r = await call('peringatan_cuaca');
    expect(r.isError).toBeFalsy();
  });

  it('harga_pangan nasional berisi beras dengan harga masuk akal', async () => {
    const r = await call('harga_pangan', { komoditas: 'beras medium' });
    expect(r.isError).toBeFalsy();
    const h = (r.structuredContent as { harga: { hariIni: number | null; kemarin: number | null }[] })
      .harga[0]!;
    // Dini hari laporan hari ini belum masuk.
    const harga = h.hariIni ?? h.kemarin;
    expect(harga).toBeGreaterThan(5_000);
    expect(harga).toBeLessThan(50_000);
  });

  it('jadwal_sholat Kemenag: subuh sebelum maghrib', async () => {
    const r = await call('jadwal_sholat', { kota: 'Kota Bandung' });
    expect(r.isError).toBeFalsy();
    const j = (r.structuredContent as { jadwal: { subuh: string; maghrib: string }[] }).jadwal[0]!;
    expect(j.subuh < j.maghrib).toBe(true);
  });

  it('riwayat_kurs sebulan', async () => {
    const r = await call('riwayat_kurs', { mulai: '2026-11-02', sampai: '2026-11-30' });
    expect((r.structuredContent as { data: unknown[] }).data.length).toBeGreaterThan(15);
  });

  it('ambil_dataset: data.go.id bisa dicari dan paling tidak satu berkas bisa dibaca', async () => {
    const r = await call('ambil_dataset', { kataKunci: 'stunting' });
    expect(r.isError).toBeFalsy();
    const d = r.structuredContent as {
      total: number;
      dataset: object | null;
      tabel: { kolom: string[] } | null;
    };
    expect(d.total).toBeGreaterThan(100);
    expect(d.dataset).not.toBeNull();
    expect(d.tabel!.kolom.length).toBeGreaterThan(1);
  }, 60_000);

  it('cari_wilayah menyertakan penduduk dan luas', async () => {
    const r = await call('cari_wilayah');
    const { wilayah } = r.structuredContent as {
      wilayah: { kode: string; penduduk?: number; luasKm2?: number }[];
    };
    const jakarta = wilayah.find((w) => w.kode === '31')!;
    expect(jakarta.penduduk).toBeGreaterThan(9_000_000);
    expect(jakarta.luasKm2).toBeGreaterThan(600);
  });
});
