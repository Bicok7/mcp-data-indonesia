import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { Cached } from './cache.js';
import { SourceError } from './http.js';
import type { Asal } from './store.js';
import { UnsupportedYearError } from './sources/libur.js';

export const MINUTE = 60_000;

// Skema input memakai strictObject: argumen yang salah ketik (misalnya "termasikutiBersama") ditolak,
// bukan diam-diam diabaikan lalu diganti nilai bawaan. Eval pemilihan tool menemukan kasus ini.
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Gunakan format YYYY-MM-DD')
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v),
    {
      message: 'Tanggal tidak valid',
    },
  );

// Model kecil kadang mengirim string kosong untuk argumen opsional (eval: jadwal_sholat dengan tanggal "").
// String kosong diperlakukan sama dengan tidak diisi, bukan ditolak sebagai format salah.
export const bolehKosong = <T extends z.ZodType>(skema: T) => {
  const gabungan = z.union([z.literal(''), skema]);
  // Keterangan dipasang di luar anyOf juga, supaya klien yang hanya membaca level atas tetap melihatnya.
  return (skema.description ? gabungan.describe(skema.description) : gabungan)
    .optional()
    .transform((v) => (v === '' ? undefined : (v as z.output<T> | undefined)));
};

export const currencyCode = z
  .string()
  .trim()
  .length(3, 'Kode mata uang 3 huruf, misalnya USD atau IDR')
  .transform((v) => v.toUpperCase());

export const holidaySchema = z.object({
  tanggal: z.string(),
  hari: z.string(),
  nama: z.string(),
  jenis: z.enum(['libur-nasional', 'cuti-bersama']),
});

export function jakartaToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

/** Error yang diketahui jadi pesan untuk model; error lain dilempar supaya kelihatan sebagai bug. */
export function toolError(e: unknown): CallToolResult {
  if (e instanceof SourceError) {
    return {
      isError: true,
      content: [{ type: 'text', text: `${e.message}${e.retryable ? ' Coba lagi beberapa saat lagi.' : ''}` }],
    };
  }
  if (e instanceof UnsupportedYearError || e instanceof RangeError) {
    return { isError: true, content: [{ type: 'text', text: e.message }] };
  }
  throw e;
}

/** Hasil gagal dengan pesan yang bisa diteruskan model ke pengguna. */
export function gagal(text: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text }] };
}

export const asalSchema = z
  .enum(['lokal', 'sumber'])
  .describe('"lokal" kalau diambil dari data hasil sinkronisasi, "sumber" kalau langsung dari sumbernya');

/** Pakai data lokal kalau ada; kalau tidak, ambil dari sumber lewat cache. */
export async function lokalAtau<T>(
  lokal: T | null | undefined,
  sumber: () => Promise<Cached<T>>,
): Promise<Cached<T> & { asal: Asal }> {
  if (lokal !== null && lokal !== undefined) {
    return { value: lokal, fetchedAt: new Date(), stale: false, asal: 'lokal' };
  }
  return { ...(await sumber()), asal: 'sumber' };
}

export const catatanAsal = (asal: Asal) =>
  asal === 'lokal' ? ' Diambil dari data lokal hasil sinkronisasi.' : '';
