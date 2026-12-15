#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { PenyimpananLokal } from './store.js';
import { BAGIAN, setahunKeDepan, sinkronkan, TOPIK_UMUM, type Bagian, type Laporan } from './sync.js';
import { isoDate, jakartaToday } from './tool-helpers.js';

const BANTUAN = `Tarik data publik ke folder lokal supaya server MCP tidak perlu ke sumber setiap kali ditanya.

  mcp-data-indonesia-sync [opsi]

  --hanya wilayah,kurs,pangan,sholat   bagian yang ditarik (bawaan: semua)
  --lengkap                            jadwal sholat 12 bulan, bukan cuma bulan ini (belasan menit)
  --dataset "stunting,padi"            tarik dataset data.go.id untuk tiap topik, dipisah koma
  --dataset semua                      tarik ${TOPIK_UMUM.length} topik umum sekaligus, dari penduduk sampai olahraga
  --maks 50                            jumlah dataset paling banyak per topik (1-500)
  --kurs-sejak 2010-01-01              awal riwayat kurs
  --bulan-sholat 2026-12,2027-01       bulan jadwal sholat (bawaan: bulan ini)
  --json                               laporan kemajuan sebagai JSON per baris
  --folder <path>                      folder data (bawaan: MCP_DATA_INDONESIA_DIR atau ~/.mcp-data-indonesia)
  --bantuan, -h                        tampilkan ini
`;

const { values } = parseArgs({
  options: {
    hanya: { type: 'string' },
    lengkap: { type: 'boolean', default: false },
    dataset: { type: 'string' },
    maks: { type: 'string' },
    'kurs-sejak': { type: 'string' },
    'bulan-sholat': { type: 'string' },
    json: { type: 'boolean', default: false },
    folder: { type: 'string' },
    bantuan: { type: 'boolean', short: 'h', default: false },
    help: { type: 'boolean', default: false },
  },
});

if (values.bantuan || values.help) {
  console.log(BANTUAN);
  process.exit(0);
}

const bagian = (
  values.hanya ? values.hanya.split(',').map((b) => b.trim()) : values.dataset ? [] : [...BAGIAN]
) as (typeof BAGIAN)[number][];
const salah = bagian.filter((b) => !BAGIAN.includes(b));
if (salah.length) {
  console.error(`Bagian tidak dikenal: ${salah.join(', ')}. Pilihan: ${BAGIAN.join(', ')}.`);
  process.exit(2);
}

const maks = values.maks === undefined ? 50 : Number(values.maks);
if (!Number.isInteger(maks) || maks < 1 || maks > 500) {
  console.error('--maks harus bilangan bulat 1 sampai 500.');
  process.exit(2);
}
const bulanSholat = values['bulan-sholat']?.split(',').map((b) => b.trim());
if (bulanSholat?.some((b) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(b))) {
  console.error('--bulan-sholat harus berformat YYYY-MM, dipisah koma.');
  process.exit(2);
}
if (values['kurs-sejak'] && !isoDate.safeParse(values['kurs-sejak']).success) {
  console.error('--kurs-sejak harus tanggal berformat YYYY-MM-DD.');
  process.exit(2);
}
const hariIni = jakartaToday();
const topik =
  values.dataset?.trim().toLowerCase() === 'semua'
    ? TOPIK_UMUM
    : values.dataset
        ?.split(',')
        .map((t) => t.trim())
        .filter(Boolean);
const semuaBagian: Bagian[] = topik?.length ? [...bagian, 'dataset'] : bagian;

const store = new PenyimpananLokal(values.folder);
const teks = (l: Laporan) => {
  switch (l.jenis) {
    case 'mulai':
      return `${l.bagian}: mulai, ${l.total} request`;
    case 'maju':
      return `${l.bagian}: ${l.selesai}/${l.total}${l.gagal ? `, ${l.gagal} gagal` : ''}`;
    case 'selesai':
      return (
        `${l.bagian}: selesai, ${l.jumlah} data${l.gagal ? `, ${l.gagal} request gagal` : ''} (${(l.ms / 1000).toFixed(1)} dtk)` +
        Object.entries(l.alasan ?? {})
          .sort(([, a], [, b]) => b - a)
          .map(([sebab, n]) => `\n  ${n} x ${sebab}`)
          .join('')
      );
    case 'jeda':
      return `${l.bagian}: sumber membatasi permintaan, menunggu ${l.detik} detik`;
    case 'berhenti':
      return `${l.bagian}: dihentikan sebagian. ${l.pesan}`;
    case 'galat':
      return `${l.bagian}: GAGAL, ${l.pesan}`;
  }
};

if (!values.json) console.log(`Folder data: ${store.folder}`);
const ringkasan = await sinkronkan(store, (url, init) => fetch(url, init), {
  bagian: semuaBagian,
  dataset: topik,
  maksDataset: maks,
  kursSejak: values['kurs-sejak'],
  bulanSholat: bulanSholat ?? (values.lengkap ? setahunKeDepan(hariIni) : undefined),
  hariIni,
  lapor: (l) => console.log(values.json ? JSON.stringify(l) : teks(l)),
});
process.exitCode = ringkasan.every((r) => r.ok) ? 0 : 1;
