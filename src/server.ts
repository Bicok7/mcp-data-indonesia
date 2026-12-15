import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { StaleWhileErrorCache } from './cache.js';
import { formatNumber, formatQuake, staleNote } from './format.js';
import type { FetchLike } from './http.js';
import type { PenyimpananLokal } from './store.js';
import { registerDatasetTools } from './tools-dataset.js';
import { registerExtraTools } from './tools-extra.js';
import {
  currencyCode,
  holidaySchema,
  isoDate,
  jakartaToday,
  MINUTE,
  toolError,
  bolehKosong,
  asalSchema,
  catatanAsal,
  lokalAtau,
} from './tool-helpers.js';
import { BMKG_SOURCE, fetchQuakes, quakeSchema, type Quake, type QuakeFeed } from './sources/bmkg.js';
import { fetchCurrencies, fetchRate, KURS_SOURCE } from './sources/kurs.js';
import { countWorkingDays, describeDay, holidaysFor } from './sources/libur.js';
import { SUPPORTED_YEARS } from './sources/libur-data.js';

const VERSION = '0.1.0';

const TTL = {
  gempa: MINUTE,
  kursTerbaru: 60 * MINUTE,
  // Kurs tanggal lampau tidak akan berubah.
  kursHistoris: 7 * 24 * 60 * MINUTE,
  mataUang: 24 * 60 * MINUTE,
};

export type ServerDeps = {
  fetch?: FetchLike;
  cache?: StaleWhileErrorCache;
  /** Untuk test: tanggal "hari ini" dalam WIB, format YYYY-MM-DD. */
  today?: () => string;
  /** Data hasil `npm run sync`. Tanpa ini, semua data diambil langsung dari sumber. */
  store?: PenyimpananLokal;
};

export function createServer(deps: ServerDeps = {}): McpServer {
  const fetchImpl = deps.fetch ?? ((url, init) => fetch(url, init));
  const cache = deps.cache ?? new StaleWhileErrorCache();
  const today = deps.today ?? jakartaToday;
  const store = deps.store;

  const server = new McpServer(
    { name: 'mcp-data-indonesia', version: VERSION },
    {
      instructions:
        'Data publik Indonesia: gempa, prakiraan cuaca, dan peringatan dini cuaca dari BMKG; kurs dan riwayat kurs ' +
        '(referensi ECB); hari libur nasional dan cuti bersama sesuai SKB 3 Menteri; harga pangan dari Badan Pangan ' +
        'Nasional; jadwal sholat dari Kemenag; kode wilayah Kemendagri; dan dataset pemerintah tentang topik lain apa pun ' +
        'dari data.go.id lewat ambil_dataset. Saat menyampaikan data gempa atau cuaca, ' +
        'sebutkan BMKG sebagai sumber. ' +
        'Kalau hasil tool memuat PERHATIAN soal data lama, sampaikan hal itu ke pengguna.',
    },
  );

  const loadQuakes = (feed: QuakeFeed) =>
    cache.get(`gempa:${feed}`, TTL.gempa, () => fetchQuakes(fetchImpl, feed));

  const quakeOutput = {
    gempa: z.array(quakeSchema),
    sumber: z.string(),
    diambilPada: z.string().describe('Waktu data diambil dari sumber, ISO 8601'),
    dataLama: z.boolean().describe('true kalau sumber gagal dihubungi dan ini data terakhir yang tersimpan'),
  };

  server.registerTool(
    'gempa_terbaru',
    {
      title: 'Gempa terbaru',
      description:
        'Gempa bumi terbaru yang dicatat BMKG di Indonesia (satu kejadian), termasuk magnitudo, kedalaman, ' +
        'lokasi, potensi tsunami, dan daerah yang merasakan. Hanya satu gempa paling akhir dan tanpa argumen; ' +
        'untuk beberapa gempa, gempa magnitudo 5 ke atas, atau gempa di wilayah tertentu, pakai daftar_gempa.',
      outputSchema: quakeOutput,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      try {
        const r = await loadQuakes('terbaru');
        const quake = r.value[0];
        if (!quake) {
          return {
            isError: true,
            content: [
              { type: 'text', text: 'BMKG tidak mengirim data gempa. Coba lagi beberapa saat lagi.' },
            ],
          };
        }
        return {
          content: [
            {
              type: 'text',
              text: `Gempa terbaru menurut BMKG:\n${formatQuake(quake)}${staleNote(r.stale, r.fetchedAt, r.staleReason)}`,
            },
          ],
          structuredContent: {
            gempa: [quake],
            sumber: BMKG_SOURCE,
            diambilPada: r.fetchedAt.toISOString(),
            dataLama: r.stale,
          },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    'daftar_gempa',
    {
      title: 'Daftar gempa',
      description:
        'Beberapa gempa terakhir dari BMKG (sampai 15): untuk pertanyaan "gempa di mana saja", gempa magnitudo 5 ke atas, atau ' +
        'gempa di satu wilayah. Jenis "m5" berisi gempa magnitudo 5 ke atas; jenis "dirasakan" berisi ' +
        'gempa yang dirasakan masyarakat (bisa di bawah M5) beserta skala MMI-nya. Bisa disaring per wilayah dan magnitudo.',
      inputSchema: z.strictObject({
        jenis: z.enum(['m5', 'dirasakan']).default('m5').describe('"m5" atau "dirasakan"'),
        wilayah: bolehKosong(
          z
            .string()
            .trim()
            .max(60)
            .describe('Saring berdasarkan teks lokasi, misalnya "Aceh", "Sulut", atau "Jawa Barat"'),
        ),
        magnitudoMin: z.number().min(0).max(10).optional(),
        batas: z.number().int().min(1).max(15).default(15),
      }),
      outputSchema: quakeOutput,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ jenis, wilayah, magnitudoMin, batas }) => {
      try {
        const r = await loadQuakes(jenis);
        const needle = wilayah?.toLowerCase();
        const list = r.value
          .filter(
            (q: Quake) =>
              !needle ||
              q.wilayah.toLowerCase().includes(needle) ||
              (q.dirasakan ?? '').toLowerCase().includes(needle),
          )
          .filter((q: Quake) => magnitudoMin === undefined || q.magnitudo >= magnitudoMin)
          .slice(0, batas);

        const title = jenis === 'm5' ? 'Gempa M5+ terakhir' : 'Gempa dirasakan terakhir';
        const filters = [
          wilayah && `wilayah "${wilayah}"`,
          magnitudoMin !== undefined && `M${formatNumber(magnitudoMin, 1)} ke atas`,
        ]
          .filter(Boolean)
          .join(', ');
        const body = list.length
          ? list.map((q, i) => `${i + 1}. ${formatQuake(q)}`).join('\n\n')
          : `Tidak ada gempa yang cocok${filters ? ` dengan ${filters}` : ''} di 15 data terakhir BMKG.`;

        return {
          content: [
            {
              type: 'text',
              text: `${title} menurut BMKG${filters ? ` (${filters})` : ''}:\n\n${body}${staleNote(r.stale, r.fetchedAt, r.staleReason)}`,
            },
          ],
          structuredContent: {
            gempa: list,
            sumber: BMKG_SOURCE,
            diambilPada: r.fetchedAt.toISOString(),
            dataLama: r.stale,
          },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    'kurs',
    {
      title: 'Kurs mata uang',
      description:
        'Konversi mata uang memakai kurs referensi Bank Sentral Eropa (ECB), termasuk IDR. Bisa kurs terbaru atau ' +
        'tanggal tertentu sejak 1999. Ini bukan kurs JISDOR Bank Indonesia maupun kurs jual-beli bank; untuk ' +
        'transaksi sungguhan, selisihnya bisa beberapa persen.',
      inputSchema: z.strictObject({
        dari: currencyCode.default('USD').describe('Kode ISO 4217, misalnya USD'),
        ke: currencyCode.default('IDR'),
        jumlah: z.number().positive().max(1e12).default(1),
        tanggal: bolehKosong(isoDate.describe('YYYY-MM-DD. Kosongkan untuk kurs terbaru')),
      }),
      outputSchema: {
        dari: z.string(),
        ke: z.string(),
        jumlah: z.number(),
        hasil: z.number(),
        kurs: z.number(),
        tanggalKurs: z
          .string()
          .describe('Tanggal kurs yang dipakai; untuk akhir pekan, hari kerja sebelumnya'),
        sumber: z.string(),
        dataLama: z.boolean(),
        asal: asalSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ dari, ke, jumlah, tanggal }) => {
      try {
        if (tanggal && tanggal > today()) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Kurs untuk tanggal di masa depan belum ada.' }],
          };
        }
        const currencies = await lokalAtau(store?.mataUang(), () =>
          cache.get('kurs:mata-uang', TTL.mataUang, () => fetchCurrencies(fetchImpl)),
        );
        const unknown = [dari, ke].filter((c) => !currencies.value[c]);
        if (unknown.length) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: `Mata uang ${unknown.join(', ')} tidak didukung. Yang tersedia: ${Object.keys(currencies.value).join(', ')}.`,
              },
            ],
          };
        }

        const key = `kurs:${dari}:${ke}:${tanggal ?? 'terbaru'}`;
        const r = await lokalAtau(store?.kurs(dari, ke, tanggal, today()), () =>
          cache.get(key, tanggal ? TTL.kursHistoris : TTL.kursTerbaru, () =>
            fetchRate(fetchImpl, dari, ke, tanggal),
          ),
        );
        const hasil = jumlah * r.value.kurs;
        const tanggalNote =
          tanggal && tanggal !== r.value.tanggalKurs
            ? ` (${tanggal} bukan hari kerja ECB, jadi dipakai kurs ${r.value.tanggalKurs})`
            : ` (kurs tanggal ${r.value.tanggalKurs})`;

        return {
          content: [
            {
              type: 'text',
              text:
                `${formatNumber(jumlah)} ${dari} = ${formatNumber(hasil)} ${ke}${tanggalNote}.\n` +
                `1 ${dari} = ${formatNumber(r.value.kurs, 6)} ${ke}. Sumber: ${KURS_SOURCE}.` +
                catatanAsal(r.asal) +
                staleNote(r.stale, r.fetchedAt, r.staleReason),
            },
          ],
          structuredContent: {
            ...r.value,
            jumlah,
            hasil,
            sumber: KURS_SOURCE,
            dataLama: r.stale,
            asal: r.asal,
          },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    'libur_nasional',
    {
      title: 'Hari libur nasional',
      description:
        `Daftar hari libur nasional dan cuti bersama Indonesia sesuai SKB 3 Menteri. Tahun tersedia: ${SUPPORTED_YEARS.join(', ')}. ` +
        'Bisa disaring per bulan. Untuk menghitung jumlah hari kerja, pakai hitung_hari_kerja.',
      inputSchema: z.strictObject({
        tahun: z
          .number()
          .int()
          .describe(`Salah satu dari: ${SUPPORTED_YEARS.join(', ')}`),
        bulan: z.number().int().min(1).max(12).optional(),
        termasukCutiBersama: z.boolean().default(true),
      }),
      outputSchema: { tahun: z.number(), libur: z.array(holidaySchema), sumber: z.string(), url: z.string() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ tahun, bulan, termasukCutiBersama }) => {
      try {
        const r = holidaysFor(tahun, { month: bulan, includeCutiBersama: termasukCutiBersama });
        const lines = r.libur.map(
          (h) => `- ${h.hari}, ${h.tanggal}: ${h.nama}${h.jenis === 'cuti-bersama' ? ' (cuti bersama)' : ''}`,
        );
        const scope = bulan ? `bulan ${bulan} tahun ${tahun}` : `tahun ${tahun}`;
        const text = lines.length
          ? `Hari libur ${scope} (${r.libur.length} hari):\n${lines.join('\n')}\n\nSumber: ${r.sumber}.`
          : `Tidak ada libur nasional atau cuti bersama pada ${scope}.`;
        return {
          content: [{ type: 'text', text }],
          structuredContent: { tahun, libur: r.libur, sumber: r.sumber, url: r.url },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    'hitung_hari_kerja',
    {
      title: 'Hitung hari kerja',
      description:
        'Hitung hari kerja (Senin-Jumat) di antara dua tanggal, kedua tanggal ikut dihitung, dikurangi libur nasional. ' +
        'Cuti bersama ikut dianggap libur secara bawaan (berlaku untuk ASN); untuk karyawan swasta yang tetap masuk saat ' +
        'cuti bersama, set cutiBersamaLibur=false. Untuk jumlah hari kerja dalam satu bulan, isi dari = tanggal 1 dan ' +
        'sampai = tanggal terakhir bulan itu. Berguna untuk tenggat kerja, SLA, atau perkiraan pengiriman.',
      inputSchema: z.strictObject({
        dari: isoDate,
        sampai: isoDate,
        cutiBersamaLibur: z.boolean().default(true),
      }),
      outputSchema: {
        dari: z.string(),
        sampai: z.string(),
        hariKalender: z.number(),
        hariKerja: z.number(),
        akhirPekan: z.number(),
        hariLibur: z.number().describe('Jumlah tanggal libur yang jatuh di hari Senin-Jumat'),
        libur: z.array(holidaySchema),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ dari, sampai, cutiBersamaLibur }) => {
      try {
        const r = countWorkingDays(dari, sampai, { cutiBersamaLibur });
        const startInfo = describeDay(dari, { cutiBersamaLibur });
        const liburText = r.libur.length
          ? `\nLibur di hari kerja:\n${r.libur.map((h) => `- ${h.hari}, ${h.tanggal}: ${h.nama}`).join('\n')}`
          : '';
        return {
          content: [
            {
              type: 'text',
              text:
                `${r.hariKerja} hari kerja dari ${startInfo.hari} ${dari} sampai ${sampai} ` +
                `(${r.hariKalender} hari kalender, ${r.akhirPekan} hari Sabtu/Minggu, ${r.hariLibur} hari libur).` +
                `${cutiBersamaLibur ? '' : ' Cuti bersama dihitung sebagai hari kerja.'}${liburText}`,
            },
          ],
          structuredContent: r,
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  registerExtraTools(server, { fetchImpl, cache, today, store });
  // Muncul sebagai perintah di client yang mendukung prompt, misalnya Claude Code dan Claude Desktop.
  server.registerPrompt(
    'interpretasi',
    {
      title: 'Interpretasikan data Indonesia',
      description: 'Tarik data tentang satu topik, lalu jelaskan artinya',
      argsSchema: { topik: z.string().describe('Misalnya "stunting sleman" atau "harga cabai jawa timur"') },
    },
    ({ topik }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `Ambil data tentang "${topik}" dengan tool mcp-data-indonesia yang paling cocok (ambil_dataset kalau tidak ada ` +
              'tool khusus untuk topik itu), lalu interpretasikan dalam bahasa Indonesia:\n' +
              '1. Data ini tentang apa, dari instansi mana, dan tahun berapa.\n' +
              '2. Dua sampai empat temuan terpenting dengan angkanya. Pakai angka dari hasil tool, termasuk ringkasannya; jangan menghitung sendiri dari sebagian baris.\n' +
              '3. Apa yang tidak bisa disimpulkan dari data ini.\n' +
              'Kalau datanya tidak bisa diambil, katakan begitu dan sebutkan alasannya. Jangan mengisi dari ingatan.',
          },
        },
      ],
    }),
  );

  registerDatasetTools(server, { fetchImpl, cache, store: deps.store });

  return server;
}
