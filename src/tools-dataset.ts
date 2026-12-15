import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { StaleWhileErrorCache } from './cache.js';
import { staleNote } from './format.js';
import type { FetchLike } from './http.js';
import { ringkasAngka, type RingkasanKolom } from './ringkasan.js';
import {
  ambilPertama,
  cariDataset,
  cocokPenuh,
  DATASET_SOURCE,
  datasetSchema,
  kataInti,
  normalisasiKunci,
  urutkan,
  usulkanEjaan,
  type Dataset,
  type GagalDiambil,
  type IsiDataset,
} from './sources/dataset.js';
import type { PenyimpananLokal } from './store.js';
import { asalSchema, bolehKosong, gagal, MINUTE, toolError } from './tool-helpers.js';

const HOUR = 60 * MINUTE;
/** Dataset dan hasil kata kunci dipakai lagi dari data lokal selama ini, lalu diambil ulang dari sumbernya. */
const UMUR_LOKAL_MS = 30 * 24 * HOUR;
const masihBaru = (iso: string) => Date.now() - Date.parse(iso) < UMUR_LOKAL_MS;
const BARIS_DI_TEKS = 20;

type Context = { fetchImpl: FetchLike; cache: StaleWhileErrorCache; store?: PenyimpananLokal };

const kataKunciSchema = z.string().trim().min(2).max(120);
const selSchema = z.union([z.string(), z.number(), z.null()]);

/** Bentuk untuk keluaran tool: tanpa alamat berkas, yang hanya dipakai di dalam server. */
const publik = ({ berkas: _, ...d }: Dataset) => d;

const ringkas = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const angkaId = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 });

function barisRingkasan(r: RingkasanKolom) {
  const pada = (s: string | null) => (s ? ` (${s})` : '');
  return (
    `- ${r.kolom}: terendah ${angkaId(r.min)}${pada(r.minPada)}, tertinggi ${angkaId(r.maks)}${pada(r.maksPada)}, ` +
    `rata-rata ${angkaId(r.rataRata)}${r.total === null ? '' : `, total ${angkaId(r.total)}`}`
  );
}

function barisDataset(d: Dataset, i: number) {
  const keterangan = [d.instansi, d.format.join('/') || 'tanpa berkas', d.diperbarui]
    .filter(Boolean)
    .join(', ');
  return `${i + 1}. ${d.judul} (${keterangan}) id: ${d.id}`;
}

export function registerDatasetTools(server: McpServer, { fetchImpl, cache, store }: Context) {
  /** Cari di portal; kalau kosong, coba sekali lagi dengan ejaan yang diusulkan. */
  async function cari(kataKunci: string, halaman: number) {
    const ambil = (q: string) =>
      cache.get(`dataset:cari:${kataInti(q).join(' ')}:${halaman}`, HOUR, () =>
        cariDataset(fetchImpl, q, halaman),
      );
    const r = await ambil(kataKunci);
    if (r.value.total > 0) return { ...r, dipakai: kataKunci, koreksi: null };
    const usulan = await usulkanEjaan(fetchImpl, kataKunci);
    if (!usulan) return { ...r, dipakai: kataKunci, koreksi: null };
    const ulang = await ambil(usulan);
    return ulang.value.total > 0
      ? { ...ulang, dipakai: usulan, koreksi: usulan }
      : { ...r, dipakai: kataKunci, koreksi: null };
  }

  server.registerTool(
    'cari_dataset',
    {
      title: 'Cari dataset pemerintah',
      description:
        'Mencari dataset di Satu Data Indonesia (data.go.id), katalog ratusan ribu dataset dari kementerian, lembaga, ' +
        'provinsi, dan kabupaten/kota. Mengembalikan daftar judul, penjelasan, dan instansinya, TANPA isi tabelnya. ' +
        'Pakai hanya kalau pengguna ingin tahu dataset apa saja yang tersedia. Kalau pengguna ingin datanya, pakai ambil_dataset.',
      inputSchema: z.strictObject({
        kataKunci: kataKunciSchema.describe('Topik singkat, misalnya "stunting jawa barat"'),
        halaman: bolehKosong(z.number().int().min(1).max(100)).describe('Bawaan 1'),
      }),
      outputSchema: {
        kataKunci: z.string(),
        koreksi: z
          .string()
          .nullable()
          .describe('Ejaan yang dipakai kalau kata kunci asli tidak ada hasilnya'),
        total: z.number(),
        halaman: z.number(),
        dataset: z.array(datasetSchema),
        sumber: z.string(),
        dataLama: z.boolean(),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ kataKunci, halaman = 1 }) => {
      try {
        const r = await cari(kataKunci, halaman);
        const dataset = urutkan(r.value.dataset, r.dipakai).slice(0, 20);
        const daftar = dataset.map(barisDataset).join('\n');
        return {
          content: [
            {
              type: 'text',
              text:
                (r.koreksi ? `Tidak ada hasil untuk "${kataKunci}"; memakai "${r.koreksi}".\n` : '') +
                `${r.value.total} dataset untuk "${r.dipakai}"${dataset.length ? `, ${dataset.length} teratas:\n${daftar}\nPakai ambil_dataset dengan id untuk melihat isinya.` : '.'}\n` +
                `Sumber: ${DATASET_SOURCE}.` +
                staleNote(r.stale, r.fetchedAt, r.staleReason),
            },
          ],
          structuredContent: {
            kataKunci,
            koreksi: r.koreksi,
            total: r.value.total,
            halaman,
            dataset: dataset.map(publik),
            sumber: DATASET_SOURCE,
            dataLama: r.stale,
          },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  type Hasil = {
    dataset: Dataset | null;
    isi: IsiDataset | null;
    lainnya: Dataset[];
    total: number;
    koreksi: string | null;
    gagal: GagalDiambil[];
    asal: 'lokal' | 'sumber';
    diambilPada: string;
  };

  async function ambilDenganId(id: string): Promise<Hasil | null> {
    const lokal = store?.dataset(id);
    const hasilLokal = (): Hasil => ({
      dataset: lokal!.meta.dataset,
      isi: lokal!.isi,
      lainnya: [],
      total: 1,
      koreksi: null,
      gagal: [],
      asal: 'lokal',
      diambilPada: lokal!.meta.diambilPada,
    });
    if (lokal && masihBaru(lokal.meta.diambilPada)) return hasilLokal();
    // Portal tidak punya pencarian per id, tapi id adalah judul yang dipotong, jadi kata-katanya bisa dicari.
    // Kata terakhir dibuang kalau id panjang karena mungkin terpotong.
    const kata = id.split(/[-_]+/).filter(Boolean);
    if (id.length >= 95 && kata.length > 3) kata.pop();
    let dataset: Dataset | undefined;
    try {
      const r = await cache.get(`dataset:id:${id}`, HOUR, () => cariDataset(fetchImpl, kata.join(' ')));
      dataset = r.value.dataset.find((d) => d.id === id);
    } catch (e) {
      if (lokal) return hasilLokal();
      throw e;
    }
    if (!dataset) return lokal ? hasilLokal() : null;
    const h = await ambilPertama(fetchImpl, [dataset]);
    if (!h.dataset && lokal) return hasilLokal();
    const diambilPada = new Date();
    if (h.dataset) store?.simpanDataset(h.dataset, h.isi, diambilPada);
    return {
      dataset: h.dataset,
      isi: h.dataset ? h.isi : null,
      lainnya: h.dataset ? [] : [dataset],
      total: 1,
      koreksi: null,
      gagal: h.gagal,
      asal: 'sumber',
      diambilPada: diambilPada.toISOString(),
    };
  }

  /** Saat portal tidak bisa dihubungi: dataset tersimpan yang judulnya memuat semua kata kunci. */
  function dariSimpanan(kataKunci: string): Hasil | null {
    const cocok = (store?.daftarDataset() ?? [])
      .map((m) => m.dataset)
      .filter((d) => cocokPenuh(d, kataKunci));
    const urut = urutkan(cocok, kataKunci);
    const isi = urut[0] && store?.dataset(urut[0].id);
    if (!isi) return null;
    return {
      dataset: isi.meta.dataset,
      isi: isi.isi,
      lainnya: urut.slice(1, 16),
      total: urut.length,
      koreksi: null,
      gagal: [],
      asal: 'lokal',
      diambilPada: isi.meta.diambilPada,
    };
  }

  async function ambilDenganKata(kataKunci: string): Promise<Hasil> {
    const kunci = kataInti(kataKunci).join(' ');
    const simpanan = store?.kunciDataset(kunci);
    const lokal = simpanan && store?.dataset(simpanan.id);
    const hasilLokal = (): Hasil => ({
      dataset: lokal!.meta.dataset,
      isi: lokal!.isi,
      lainnya: simpanan!.lainnya,
      total: simpanan!.total,
      koreksi: simpanan!.koreksi,
      gagal: [],
      asal: 'lokal',
      diambilPada: lokal!.meta.diambilPada,
    });
    if (lokal && masihBaru(simpanan.disimpanPada)) return hasilLokal();

    let r: Awaited<ReturnType<typeof cari>>;
    try {
      r = await cari(kataKunci, 1);
    } catch (e) {
      // Portal mati: hasil lama untuk kata kunci yang sama masih lebih berguna daripada pesan error.
      if (lokal) return hasilLokal();
      const mirip = dariSimpanan(kataKunci);
      if (mirip) return mirip;
      throw e;
    }
    const urut = urutkan(r.value.dataset, r.dipakai);
    const cocok = urut.filter((d) => cocokPenuh(d, r.dipakai));
    // Salah satu yang teratas mungkin sudah ditarik lewat kata kunci lain.
    const tersimpan = cocok
      .slice(0, 5)
      .map((d) => store?.dataset(d.id))
      .filter((s) => !!s);
    let ada = tersimpan.find((s) => masihBaru(s.meta.diambilPada));
    let h: Awaited<ReturnType<typeof ambilPertama>> = { dataset: null, gagal: [] };
    if (!ada) {
      h = await ambilPertama(fetchImpl, cocok);
      // Semua servernya mati: isi yang sudah lama tetap lebih berguna daripada tidak ada.
      if (!h.dataset) ada = tersimpan[0];
    }
    if (ada) h = { dataset: ada.meta.dataset, isi: ada.isi, gagal: h.gagal };
    const lainnya = urut.filter((d) => d.id !== h.dataset?.id).slice(0, 15);
    const diambilPada = ada ? new Date(ada.meta.diambilPada) : new Date();
    if (h.dataset && store) {
      if (!ada) store.simpanDataset(h.dataset, h.isi, diambilPada);
      store.simpanKunciDataset({
        kataKunci: kunci,
        koreksi: r.koreksi,
        id: h.dataset.id,
        total: r.value.total,
        lainnya,
        disimpanPada: new Date().toISOString(),
      });
    }
    return {
      dataset: h.dataset,
      isi: h.dataset ? h.isi : null,
      lainnya,
      total: r.value.total,
      koreksi: r.koreksi,
      gagal: h.gagal,
      asal: ada ? 'lokal' : 'sumber',
      diambilPada: diambilPada.toISOString(),
    };
  }

  server.registerTool(
    'ambil_dataset',
    {
      title: 'Ambil isi dataset',
      description:
        'Data resmi pemerintah tentang topik APA SAJA yang tidak dicakup tool lain: penduduk, kemiskinan, pengangguran, ' +
        'sekolah, kesehatan, stunting, UMKM, teknologi, pariwisata, pertanian, anggaran, kendaraan, dan lainnya. ' +
        'Cukup beri kata kunci: tool mencari di data.go.id, mengunduh dataset pertama yang cocok dan bisa dibaca, lalu ' +
        'mengembalikan penjelasan, instansi, dan isi tabelnya. Kalau pengguna hanya menyebut satu topik atau kata, pakai tool ini. ' +
        'Beri id (dari cari_dataset atau daftar lainnya) untuk mengambil dataset tertentu.',
      inputSchema: z.strictObject({
        kataKunci: bolehKosong(kataKunciSchema).describe(
          'Topik singkat, boleh dengan nama daerah, misalnya "stunting" atau "penduduk sleman". Isi ini atau id',
        ),
        id: bolehKosong(z.string().trim().max(200)).describe('Id dataset tertentu'),
        saring: bolehKosong(z.string().trim().max(80)).describe(
          'Hanya baris yang memuat teks ini, misalnya nama kecamatan',
        ),
        mulai: bolehKosong(z.number().int().min(0)).describe('Lewati sekian baris pertama. Bawaan 0'),
        maksBaris: bolehKosong(z.number().int().min(1).max(500)).describe('Bawaan 50'),
      }),
      outputSchema: {
        kataKunci: z.string().nullable(),
        koreksi: z.string().nullable(),
        dataset: datasetSchema.nullable().describe('null kalau tidak ada yang bisa diambil'),
        tabel: z
          .object({
            judulTabel: z.string().nullable(),
            kolom: z
              .array(z.string())
              .describe('Kolom di bawah kepala bertingkat ditulis "Kelompok › Kolom"'),
            baris: z.array(z.array(selSchema)),
            jumlahBaris: z.number().describe('Jumlah baris setelah disaring, sebelum dipotong maksBaris'),
            catatan: z
              .array(z.string())
              .describe('Keterangan di bawah tabel, dan kolom yang tidak ditampilkan'),
            mulai: z.number(),
          })
          .nullable(),
        ringkasan: z
          .array(
            z.object({
              kolom: z.string(),
              jumlahNilai: z.number(),
              min: z.number(),
              minPada: z.string().nullable().describe('Nama baris dengan nilai terendah'),
              maks: z.number(),
              maksPada: z.string().nullable(),
              rataRata: z.number(),
              total: z
                .number()
                .nullable()
                .describe('null untuk kolom yang tidak boleh dijumlahkan, seperti persentase'),
            }),
          )
          .describe(
            'Kolom angka, dihitung dari semua baris (setelah disaring), bukan hanya yang ditampilkan',
          ),
        urlBerkas: z.string().nullable(),
        total: z.number().describe('Jumlah dataset yang cocok di portal'),
        lainnya: z.array(datasetSchema),
        gagal: z
          .array(z.object({ id: z.string(), judul: z.string(), alasan: z.string() }))
          .describe('Dataset yang dicoba tapi tidak bisa diambil dari server instansinya'),
        sumber: z.string(),
        diambilPada: z.string(),
        asal: asalSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ kataKunci, id, saring, mulai = 0, maksBaris = 50 }) => {
      if (!kataKunci && !id) return gagal('Isi kataKunci atau id.');
      try {
        const h = id ? await ambilDenganId(id) : await ambilDenganKata(kataKunci!);
        if (!h) return gagal(`Dataset dengan id "${id}" tidak ditemukan di data.go.id.`);

        const cariTeks = saring && normalisasiKunci(saring);
        const semua = (h.isi?.baris ?? []).filter(
          (b) => !cariTeks || b.some((s) => s !== null && normalisasiKunci(String(s)).includes(cariTeks)),
        );
        const baris = semua.slice(mulai, mulai + maksBaris);
        const ringkasan = h.isi ? ringkasAngka(h.isi.kolom, semua) : [];
        const koreksi = h.koreksi ? `Tidak ada hasil untuk "${kataKunci}"; memakai "${h.koreksi}".\n` : '';
        const daftarLain = h.lainnya.slice(0, 5).map(barisDataset).join('\n');
        let text: string;
        if (h.dataset && h.isi) {
          const tampil = baris.slice(0, BARIS_DI_TEKS);
          const potong = (s: string | number | null) => (s === null ? '-' : ringkas(String(s), 80));
          text =
            `${koreksi}${h.dataset.judul}\n` +
            `Penjelasan: ${h.dataset.penjelasan ?? 'tidak diisi oleh instansinya'}\n` +
            `Instansi: ${h.dataset.instansi}. Diperbarui di portal: ${h.dataset.diperbarui ?? 'tidak disebut'}.\n` +
            (semua.length
              ? `Isi (${semua.length} baris${saring ? ` yang memuat "${saring}"` : ''}, ditampilkan ${tampil.length}):\n` +
                `${h.isi.kolom.join(' | ')}\n${tampil.map((b) => b.map(potong).join(' | ')).join('\n')}\n`
              : `Tidak ada baris yang memuat "${saring}".\n`) +
            (h.isi.catatan?.length ? `Catatan tabel: ${h.isi.catatan.join(' ')}\n` : '') +
            (ringkasan.length
              ? `Ringkasan, dihitung dari ${semua.length} baris (baris total tidak ikut):\n${ringkasan.map(barisRingkasan).join('\n')}\n`
              : '') +
            (h.total > 1 ? `Ini 1 dari ${h.total} dataset yang cocok. Lainnya:\n${daftarLain}\n` : '') +
            `Sumber: ${h.dataset.instansi} lewat ${DATASET_SOURCE}, ${h.dataset.halaman}` +
            (h.asal === 'lokal' ? ' (data lokal)' : '');
        } else if (h.total === 0) {
          text = `Tidak ada dataset di data.go.id untuk "${kataKunci}". Coba kata yang lebih umum, atau hilangkan nama daerahnya.`;
        } else {
          const alasan = h.gagal
            .slice(0, 5)
            .map((g) => `- ${g.judul}: ${g.alasan}`)
            .join('\n');
          text =
            `${koreksi}Ada ${h.total} hasil, tapi tidak ada dataset yang cocok dan bisa diambil isinya.\n` +
            (alasan ? `Yang dicoba:\n${alasan}\n` : '') +
            (daftarLain ? `Yang mungkin berkaitan (belum tentu tentang yang dicari):\n${daftarLain}\n` : '') +
            'Jangan mengarang isinya; sampaikan bahwa datanya tidak bisa diambil.';
        }
        return {
          content: [{ type: 'text', text }],
          structuredContent: {
            kataKunci: kataKunci ?? null,
            koreksi: h.koreksi,
            dataset: h.dataset && publik(h.dataset),
            tabel: h.isi && {
              judulTabel: h.isi.judulTabel,
              kolom: h.isi.kolom,
              baris,
              jumlahBaris: semua.length,
              catatan: h.isi.catatan ?? [],
              mulai,
            },
            ringkasan,
            urlBerkas: h.isi?.urlBerkas ?? null,
            total: h.total,
            lainnya: h.lainnya.map(publik),
            gagal: h.gagal,
            sumber: DATASET_SOURCE,
            diambilPada: h.diambilPada,
            asal: h.asal,
          },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );
}
