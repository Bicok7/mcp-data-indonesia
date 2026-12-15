/**
 * Seberapa sering model memilih tool dan argumen yang benar hanya dari nama, deskripsi, dan skema tool?
 * Ini menguji kualitas deskripsi tool, bukan kepintaran model.
 *
 *   npm run eval
 *
 * Hanya langkah pertama (panggilan tool pertama) yang dinilai. Hasil ditulis ke evals/hasil-pemilihan-tool.md.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const OLLAMA = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL ?? 'qwen2.5:7b';
const TODAY = '2026-11-29';

// Nilai RegExp untuk argumen teks yang boleh ditulis beragam, misalnya "Bandung" atau "Kota Bandung".
type Case = { q: string; tool: string; args?: Record<string, unknown>; set: 'awal' | 'baru' | 'dataset' };

// Argumen yang dicek hanya yang menentukan jawaban; argumen lain bebas.
// Set "awal" (12 pertanyaan) dipakai untuk memperbaiki deskripsi lima tool pertama, jadi hasilnya terlalu optimistis.
// Set "baru" ditulis untuk enam tool tambahan sebelum eval pertama dijalankan, dan tidak dipakai untuk menyetel deskripsi.
// Set "dataset" ditulis setelah ambil_dataset dan cari_dataset jadi, juga sebelum eval pertamanya dijalankan.
const AWAL: Omit<Case, 'set'>[] = [
  { q: 'Barusan ada gempa ya? Di mana?', tool: 'gempa_terbaru' },
  { q: 'Gempa terakhir yang tercatat BMKG berapa magnitudonya?', tool: 'gempa_terbaru' },
  {
    q: 'Tampilkan gempa yang dirasakan warga di Sulawesi',
    tool: 'daftar_gempa',
    args: { jenis: 'dirasakan' },
  },
  { q: 'Daftar gempa di atas magnitudo 6 belakangan ini', tool: 'daftar_gempa', args: { magnitudoMin: 6 } },
  { q: 'Kurs dolar Amerika hari ini berapa rupiah?', tool: 'kurs', args: { dari: 'USD', ke: 'IDR' } },
  {
    q: 'Ubah 2 juta rupiah ke yen Jepang',
    tool: 'kurs',
    args: { dari: 'IDR', ke: 'JPY', jumlah: 2_000_000 },
  },
  {
    q: 'Berapa kurs euro ke rupiah tanggal 1 Oktober 2026?',
    tool: 'kurs',
    args: { dari: 'EUR', tanggal: '2026-10-01' },
  },
  { q: 'Tanggal merah bulan Mei 2027 apa saja?', tool: 'libur_nasional', args: { tahun: 2027, bulan: 5 } },
  {
    q: 'Libur nasional tahun 2026 tanpa cuti bersama',
    tool: 'libur_nasional',
    args: { tahun: 2026, termasukCutiBersama: false },
  },
  {
    q: 'Kalau saya kirim dokumen hari ini dan prosesnya 10 hari kerja, kapan selesai? Hitung dulu hari kerja dari hari ini sampai 15 Desember 2026',
    tool: 'hitung_hari_kerja',
    args: { dari: TODAY, sampai: '2026-12-15' },
  },
  {
    q: 'Ada berapa hari kerja di bulan Maret 2027?',
    tool: 'hitung_hari_kerja',
    args: { dari: '2027-03-01', sampai: '2027-03-31' },
  },
  {
    q: 'Saya karyawan swasta, cuti bersama tetap masuk. Berapa hari kerja 1 sampai 31 Desember 2026?',
    tool: 'hitung_hari_kerja',
    args: { cutiBersamaLibur: false },
  },
];

const BARU: Omit<Case, 'set'>[] = [
  { q: 'Besok di Kota Bandung hujan nggak?', tool: 'prakiraan_cuaca', args: { lokasi: /bandung/i } },
  { q: 'Cuaca 3 hari ke depan di Sleman gimana?', tool: 'prakiraan_cuaca', args: { lokasi: /sleman/i } },
  {
    q: 'Ada peringatan cuaca ekstrem di Jawa Tengah sekarang?',
    tool: 'peringatan_cuaca',
    args: { wilayah: /jawa tengah/i },
  },
  { q: 'Berapa harga cabai rawit hari ini?', tool: 'harga_pangan', args: { komoditas: /cabai/i } },
  {
    q: 'Harga beras medium di Jawa Timur berapa sekarang?',
    tool: 'harga_pangan',
    args: { provinsi: /jawa timur/i, komoditas: /beras/i },
  },
  {
    q: 'Harga gabah di tingkat petani hari ini berapa?',
    tool: 'harga_pangan',
    args: { tingkat: 'produsen' },
  },
  { q: 'Jam berapa maghrib di Surabaya hari ini?', tool: 'jadwal_sholat', args: { kota: /surabaya/i } },
  {
    q: 'Jadwal imsak Kota Medan sebulan penuh Desember 2026',
    tool: 'jadwal_sholat',
    args: { kota: /medan/i, bulan: '2026-12' },
  },
  {
    q: 'Bagaimana pergerakan dolar terhadap rupiah selama November 2026?',
    tool: 'riwayat_kurs',
    args: { dari: 'USD', mulai: '2026-11-01' },
  },
  {
    q: 'Euro naik atau turun terhadap rupiah dari Januari sampai Juni 2026?',
    tool: 'riwayat_kurs',
    args: { dari: 'EUR', mulai: '2026-01-01' },
  },
  { q: 'Kecamatan apa saja yang ada di Kota Bandung?', tool: 'cari_wilayah' },
  { q: 'Kode wilayah Kabupaten Sleman berapa?', tool: 'cari_wilayah', args: { nama: /sleman/i } },
];

const DATASET: Omit<Case, 'set'>[] = [
  { q: 'stunting', tool: 'ambil_dataset', args: { kataKunci: /stunting/i } },
  { q: 'teknologi', tool: 'ambil_dataset', args: { kataKunci: /teknologi/i } },
  { q: 'Berapa jumlah UMKM di Kota Bandung?', tool: 'ambil_dataset', args: { kataKunci: /umkm/i } },
  { q: 'Data angka kemiskinan di Jawa Tengah', tool: 'ambil_dataset', args: { kataKunci: /miskin/i } },
  {
    q: 'Produksi padi per kecamatan di Kabupaten Demak',
    tool: 'ambil_dataset',
    args: { kataKunci: /padi/i },
  },
  {
    q: 'Dataset apa saja yang tersedia soal pariwisata?',
    tool: 'cari_dataset',
    args: { kataKunci: /wisata/i },
  },
  {
    q: 'Ada berapa rumah sakit di Kalimantan Barat?',
    tool: 'ambil_dataset',
    args: { kataKunci: /rumah sakit/i },
  },
  { q: 'Berapa jumlah penduduk dan luas Kabupaten Sleman?', tool: 'cari_wilayah', args: { nama: /sleman/i } },
];

const CASES: Case[] = [
  ...AWAL.map((c) => ({ ...c, set: 'awal' as const })),
  ...BARU.map((c) => ({ ...c, set: 'baru' as const })),
  ...DATASET.map((c) => ({ ...c, set: 'dataset' as const })),
];

const client = new Client({ name: 'eval', version: '0' });
await client.connect(
  new StdioClientTransport({ command: process.execPath, args: ['dist/index.js'], stderr: 'ignore' }),
);
const { tools } = await client.listTools();
const ollamaTools = tools.map((t) => ({
  type: 'function',
  function: { name: t.name, description: t.description, parameters: t.inputSchema },
}));

function argsMatch(expected: Record<string, unknown> = {}, actual: Record<string, unknown> = {}): boolean {
  return Object.entries(expected).every(([k, v]) => {
    const a = actual[k];
    if (v instanceof RegExp) return v.test(String(a ?? ''));
    return typeof v === 'string'
      ? String(a ?? '').toUpperCase() === v.toUpperCase()
      : Number(a) === v || a === v;
  });
}

type Row = Case & {
  gotTool: string | null;
  gotArgs: Record<string, unknown>;
  toolOk: boolean;
  argsOk: boolean;
  ms: number;
};
const rows: Row[] = [];

for (const c of CASES) {
  const started = Date.now();
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      tools: ollamaTools,
      options: { temperature: 0, num_ctx: 16_384 },
      messages: [
        {
          role: 'system',
          content: `Kamu asisten berbahasa Indonesia. Hari ini ${TODAY}. Gunakan tool, jangan menebak angka.`,
        },
        { role: 'user', content: c.q },
      ],
    }),
  });
  const { message } = (await res.json()) as {
    message: { tool_calls?: { function: { name: string; arguments: Record<string, unknown> } }[] };
  };
  const first = message.tool_calls?.[0]?.function;
  const row: Row = {
    ...c,
    gotTool: first?.name ?? null,
    gotArgs: first?.arguments ?? {},
    toolOk: first?.name === c.tool,
    argsOk: first?.name === c.tool && argsMatch(c.args, first.arguments),
    ms: Date.now() - started,
  };
  rows.push(row);
  console.log(
    `${row.toolOk && row.argsOk ? 'BENAR' : 'SALAH'}  ${c.q}\n       -> ${row.gotTool}(${JSON.stringify(row.gotArgs)})`,
  );
}
await client.close();

const hitung = (daftar: Row[]) =>
  `${daftar.filter((r) => r.toolOk).length}/${daftar.length} | ${daftar.filter((r) => r.argsOk).length}/${daftar.length}`;
const awal = rows.filter((r) => r.set === 'awal');
const baru = rows.filter((r) => r.set === 'baru');
const dataset = rows.filter((r) => r.set === 'dataset');
const argumen = (a?: Record<string, unknown>) =>
  a ? `\`${JSON.stringify(a, (_, v: unknown) => (v instanceof RegExp ? String(v) : v))}\`` : '';
const report = `# Hasil eval pemilihan tool

Model \`${MODEL}\` lewat Ollama lokal, ${rows.length} pertanyaan, suhu 0. Hanya panggilan tool pertama yang dinilai.

| Set | Tool benar | Tool dan argumen penting benar |
| --- | --- | --- |
| Awal (lima tool pertama, dipakai untuk menyetel deskripsi) | ${hitung(awal)} |
| Baru (enam tool tambahan, tidak dipakai untuk menyetel) | ${hitung(baru)} |
| Dataset (dua tool dataset, tidak dipakai untuk menyetel) | ${hitung(dataset)} |
| Semua | ${hitung(rows)} |

| Set | Pertanyaan | Diharapkan | Dipanggil model | Benar |
| --- | --- | --- | --- | --- |
${rows.map((r) => `| ${r.set} | ${r.q} | \`${r.tool}\` ${argumen(r.args)} | \`${r.gotTool ?? 'tidak memanggil tool'}\` \`${JSON.stringify(r.gotArgs)}\` | ${r.argsOk ? 'ya' : 'tidak'} |`).join('\n')}
`;
writeFileSync(join(import.meta.dirname, 'hasil-pemilihan-tool.md'), report);
console.log(`\nAwal ${hitung(awal)}, baru ${hitung(baru)}, dataset ${hitung(dataset)}`);
