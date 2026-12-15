import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { StaleWhileErrorCache } from './cache.js';
import { formatNumber, staleNote } from './format.js';
import { SourceError, type FetchLike } from './http.js';
import {
  CUACA_SOURCE,
  fetchPrakiraan,
  lokasiCuacaSchema,
  slotCuacaSchema,
  type SlotCuaca,
} from './sources/cuaca.js';
import { fetchCurrencies, fetchRateSeries, KURS_SOURCE } from './sources/kurs.js';
import {
  fetchHargaPangan,
  fetchProvinsiPangan,
  hargaSchema,
  LEVEL,
  PANGAN_SOURCE,
  type Level,
} from './sources/pangan.js';
import { fetchPeringatan, PERINGATAN_SOURCE, peringatanSchema } from './sources/peringatan.js';
import { cariKotaSholat, fetchJadwalSholat, jadwalSchema, SHOLAT_SOURCE } from './sources/sholat.js';
import type { Asal, PenyimpananLokal } from './store.js';
import {
  cariNama,
  fetchSemuaKabKota,
  fetchProfilWilayah,
  fetchWilayah,
  KODE_WILAYAH,
  normalisasiNama,
  tingkatKode,
  PROFIL_SOURCE,
  WILAYAH_MASSAL_SOURCE,
  WILAYAH_SOURCE,
  wilayahSchema,
  type Profil,
  type Wilayah,
} from './sources/wilayah.js';
import {
  asalSchema,
  bolehKosong,
  catatanAsal,
  currencyCode,
  gagal,
  isoDate,
  lokalAtau,
  MINUTE,
  toolError,
} from './tool-helpers.js';

const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TTL = {
  wilayah: 7 * DAY,
  cuaca: HOUR,
  peringatan: 5 * MINUTE,
  pangan: HOUR,
  sholatKota: 30 * DAY,
  sholatJadwal: 30 * DAY,
  kursSeriLampau: 7 * DAY,
  kursSeriTerbaru: HOUR,
  mataUang: DAY,
};

type Context = {
  fetchImpl: FetchLike;
  cache: StaleWhileErrorCache;
  today: () => string;
  store?: PenyimpananLokal;
};

const sumberDanWaktu = {
  sumber: z.string(),
  diambilPada: z.string().describe('Waktu data diambil dari sumber, ISO 8601'),
  dataLama: z.boolean().describe('true kalau sumber gagal dihubungi dan ini data terakhir yang tersimpan'),
};

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** "2026-12-14" jadi "Senin, 14 Des 2026". */
function namaTanggal(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Daftar kecamatan dari BMKG bisa puluhan; teks untuk model cukup beberapa yang pertama. */
function ringkasDaerah(daerah: string): string {
  const nama = daerah.split(/\s*,\s*/).map((d) => d.replace(/\.$/, ''));
  return nama.length > 8 ? `${nama.slice(0, 8).join(', ')}, dan ${nama.length - 8} lainnya` : nama.join(', ');
}

function selisihHari(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
}

export function registerExtraTools(server: McpServer, { fetchImpl, cache, today, store }: Context) {
  // Setiap loader memakai data lokal hasil `npm run sync` kalau ada, dan sumber langsung kalau tidak.
  const loadWilayah = (kodeInduk?: string) =>
    lokalAtau(store?.anakWilayah(kodeInduk), () =>
      cache.get(`wilayah:${kodeInduk ?? 'provinsi'}`, TTL.wilayah, () => fetchWilayah(fetchImpl, kodeInduk)),
    );
  const loadKabKota = () =>
    lokalAtau(store?.semuaKabKota(), () =>
      cache.get('wilayah:semua-kabkota', TTL.wilayah, () => fetchSemuaKabKota(fetchImpl)),
    );
  /** Penduduk dan luas hanya pelengkap: kalau sumbernya mati, wilayahnya tetap ditampilkan. */
  const loadProfil = () =>
    lokalAtau(store?.profilWilayah(), () =>
      cache.get('wilayah:profil', TTL.wilayah, () => fetchProfilWilayah(fetchImpl)),
    ).then(
      (h) => h.value,
      () => ({}) as Record<string, Profil>,
    );
  const loadMataUang = () =>
    lokalAtau(store?.mataUang(), () =>
      cache.get('kurs:mata-uang', TTL.mataUang, () => fetchCurrencies(fetchImpl)),
    );

  // ---------- Wilayah ----------

  server.registerTool(
    'cari_wilayah',
    {
      title: 'Cari wilayah',
      description:
        'Kode dan nama wilayah administrasi Indonesia (Kemendagri): provinsi, kabupaten/kota, kecamatan, desa/kelurahan, ' +
        'beserta jumlah penduduk dan luas provinsi dan kabupaten/kota. Isi nama untuk mencari provinsi atau kabupaten/kota (misalnya "Bandung"). Isi kodeInduk untuk melihat wilayah ' +
        'di bawahnya: kode provinsi (32) memberi kabupaten/kota, kode kabupaten/kota (32.73) memberi kecamatan, kode ' +
        'kecamatan (32.73.01) memberi desa/kelurahan. Tanpa argumen memberi daftar 38 provinsi dengan penduduk dan luasnya.',
      inputSchema: z.strictObject({
        nama: bolehKosong(z.string().trim().min(2).max(60).describe('Nama yang dicari, misalnya "Sleman"')),
        kodeInduk: bolehKosong(
          z
            .string()
            .trim()
            .regex(KODE_WILAYAH, 'Kode seperti 32, 32.73, atau 32.73.01')
            .describe('Tampilkan wilayah di bawah kode ini'),
        ),
      }),
      outputSchema: {
        wilayah: z.array(
          wilayahSchema.extend({
            induk: z.string().nullable(),
            penduduk: z.number().optional().describe('Jumlah penduduk, untuk provinsi dan kabupaten/kota'),
            luasKm2: z.number().optional(),
          }),
        ),
        sumber: z.string(),
        asal: asalSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ nama, kodeInduk }) => {
      try {
        const dipakai = new Set<Asal>();
        const pakai = <T>(h: { value: T; asal: Asal }) => (dipakai.add(h.asal), h.value);
        let daftar: (Wilayah & { induk: string | null })[];
        let judul: string;
        if (kodeInduk) {
          const anak = pakai(await loadWilayah(kodeInduk));
          // Model sering mengisi nama dengan nama induknya sendiri ("Kota Bandung" + 32.73). Kalau disaring apa
          // adanya, hasilnya hanya kecamatan yang namanya mengandung "Bandung", jadi saringan itu diabaikan.
          const kodeAtas = kodeInduk.split('.').slice(0, -1).join('.') || undefined;
          const namaInduk = pakai(await loadWilayah(kodeAtas)).find((w) => w.kode === kodeInduk)?.nama;
          const saring =
            nama && !(namaInduk && normalisasiNama(nama) === normalisasiNama(namaInduk)) ? nama : undefined;
          const cocok = saring ? cariNama(anak, saring) : anak;
          daftar = cocok.map((w) => ({ ...w, induk: kodeInduk }));
          judul =
            `Wilayah di bawah ${namaInduk ? `${namaInduk} (${kodeInduk})` : `kode ${kodeInduk}`}` +
            (saring ? ` yang cocok dengan "${saring}"` : '');
        } else if (nama) {
          const [provinsiH, kabKotaH] = await Promise.all([loadWilayah(), loadKabKota()]);
          const provinsi = { value: pakai(provinsiH) };
          const kabKota = { value: pakai(kabKotaH) };
          daftar = [
            ...cariNama(provinsi.value, nama).map((w) => ({ ...w, induk: null })),
            ...cariNama(kabKota.value, nama).map(({ provinsi: p, ...w }) => ({ ...w, induk: p })),
          ].slice(0, 15);
          judul = `Provinsi dan kabupaten/kota yang cocok dengan "${nama}"`;
          // Model kecil cenderung berhenti setelah satu panggilan lalu mengarang daftar kecamatan. Kalau hanya
          // satu kabupaten/kota yang namanya sama persis, kecamatannya langsung disertakan.
          const q = normalisasiNama(nama);
          const sama = kabKota.value.filter(
            (w) =>
              normalisasiNama(w.nama) === q &&
              (!/\bkota\b/i.test(nama) || /^kota/i.test(w.nama)) &&
              (!/\b(kabupaten|kab)\b/i.test(nama) || /^kab/i.test(w.nama)),
          );
          if (sama.length === 1) {
            const kab = sama[0]!;
            const kecamatan = pakai(await loadWilayah(kab.kode));
            daftar = [
              ...daftar.filter((w) => w.kode === kab.kode),
              ...kecamatan.map((w) => ({ ...w, induk: kab.nama })),
            ];
            judul = `${kab.nama} (${kab.kode}, ${kab.provinsi}) dan ${kecamatan.length} kecamatan di dalamnya`;
          } else if (!daftar.length) {
            const kecil = store?.cariKecamatanDesa(nama) ?? [];
            if (kecil.length) {
              daftar = kecil.slice(0, 50);
              judul = `Kecamatan dan desa/kelurahan bernama "${nama}"`;
            }
          }
        } else {
          daftar = pakai(await loadWilayah()).map((w) => ({ ...w, induk: null }));
          judul = 'Daftar provinsi';
        }
        const profil = daftar.some((w) => w.kode.length <= 5) ? await loadProfil() : {};
        const hasil = daftar.map((w) => ({ ...w, ...profil[w.kode] }));
        const adaProfil = hasil.some((w) => w.penduduk);
        const id = (n: number) => n.toLocaleString('id-ID');
        const isi = hasil.length
          ? hasil
              .map(
                (w) =>
                  `- ${w.kode} ${w.nama} (${w.tingkat}${w.induk && !kodeInduk ? `, ${w.induk}` : ''})` +
                  (w.penduduk ? `, penduduk ${id(w.penduduk)} jiwa` : '') +
                  (w.luasKm2 ? `, luas ${id(w.luasKm2)} km²` : ''),
              )
              .join('\n')
          : 'Tidak ada yang cocok. Coba nama yang lebih pendek, atau cari kabupaten/kotanya dulu lalu pakai kodeInduk.';
        const lanjut =
          daftar.length && daftar.every((w) => w.tingkat !== 'kecamatan' && w.tingkat !== 'desa/kelurahan')
            ? '\nUntuk wilayah di bawahnya, panggil cari_wilayah lagi dengan kodeInduk. Jangan menebak nama kecamatan.'
            : '';
        const asal: Asal = dipakai.has('sumber') ? 'sumber' : 'lokal';
        const sumber =
          (asal === 'lokal' ? WILAYAH_MASSAL_SOURCE : WILAYAH_SOURCE) +
          (adaProfil ? `; ${PROFIL_SOURCE}` : '');
        return {
          content: [
            {
              type: 'text',
              text: `${judul} (${daftar.length}):\n${isi}\n${lanjut}\nSumber: ${sumber}.${catatanAsal(asal)}`,
            },
          ],
          structuredContent: { wilayah: hasil, sumber, asal },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  // ---------- Cuaca ----------

  /** Nama kabupaten/kota atau kode wilayah jadi kode desa (adm4) yang dipakai BMKG. */
  async function resolveAdm4(lokasi: string, kecamatan?: string) {
    const catatan: string[] = [];
    let kodeKab: string | undefined;
    let kodeKec: string | undefined;
    let namaKab = '';

    if (KODE_WILAYAH.test(lokasi)) {
      const tingkat = tingkatKode(lokasi);
      if (tingkat === 'desa/kelurahan') return { adm4: lokasi, catatan };
      if (tingkat === 'provinsi') {
        throw new RangeError(
          'Satu provinsi terlalu luas untuk prakiraan. Sebutkan kabupaten/kota atau kecamatannya.',
        );
      }
      if (tingkat === 'kecamatan') kodeKec = lokasi;
      else kodeKab = lokasi;
    } else {
      const kabKota = (await loadKabKota()).value;
      const cocok = cariNama(kabKota, lokasi);
      const pilih = cocok[0];
      if (!pilih) {
        const prov = cariNama((await loadWilayah()).value, lokasi)[0];
        throw new RangeError(
          prov
            ? `"${lokasi}" adalah provinsi. Sebutkan kabupaten/kotanya, misalnya ibu kota ${prov.nama}.`
            : `Kabupaten/kota "${lokasi}" tidak ditemukan. Pakai cari_wilayah untuk mencari nama atau kodenya.`,
        );
      }
      kodeKab = pilih.kode;
      namaKab = pilih.nama;
      const sebutJenis = /\b(kota|kabupaten|kab)\b/i.test(lokasi);
      const lain = cocok.slice(1, 4).filter((w) => normalisasiNama(w.nama) === normalisasiNama(pilih.nama));
      if (lain.length && !sebutJenis)
        catatan.push(`Ada juga ${lain.map((w) => `${w.nama} (${w.kode})`).join(', ')}.`);
    }

    if (!kodeKec) {
      const daftarKec = (await loadWilayah(kodeKab)).value;
      const kec = kecamatan ? cariNama(daftarKec, kecamatan)[0] : daftarKec[0];
      if (!kec) {
        throw new RangeError(
          `Kecamatan "${kecamatan}" tidak ada di ${namaKab || kodeKab}. Pilihan: ${daftarKec.map((k) => k.nama).join(', ')}.`,
        );
      }
      if (!kecamatan) catatan.push(`Kecamatan tidak disebut, jadi dipakai Kecamatan ${kec.nama}.`);
      kodeKec = kec.kode;
    }

    const desa = (await loadWilayah(kodeKec)).value[0];
    if (!desa) throw new RangeError(`Tidak ada data desa/kelurahan untuk kode ${kodeKec}.`);
    return { adm4: desa.kode, catatan };
  }

  function ringkasHari(slots: SlotCuaca[]): string {
    const suhu = slots.map((s) => s.suhu);
    const hujan = slots.filter((s) => /hujan|petir/i.test(s.cuaca));
    const jumlah = new Map<string, number>();
    for (const s of slots) jumlah.set(s.cuaca, (jumlah.get(s.cuaca) ?? 0) + 1);
    const umum = [...jumlah.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    const jam = slots.map((s) => `${s.waktuLokal.slice(11)} ${s.cuaca} ${s.suhu}°C`).join('; ');
    return (
      `${Math.min(...suhu)}-${Math.max(...suhu)}°C, umumnya ${umum.toLowerCase()}` +
      `${hujan.length ? `, hujan sekitar pukul ${hujan.map((s) => s.waktuLokal.slice(11)).join(', ')}` : ', tanpa hujan'}.\n  ${jam}`
    );
  }

  server.registerTool(
    'prakiraan_cuaca',
    {
      title: 'Prakiraan cuaca',
      description:
        'Prakiraan cuaca BMKG sampai 3 hari ke depan per 3 jam: kondisi (cerah, berawan, hujan), suhu, kelembapan, ' +
        'dan angin. Isi lokasi dengan nama kabupaten/kota (misalnya "Kota Bandung" atau "Sleman") atau kode wilayah; ' +
        'kecamatan boleh diisi supaya lebih tepat. Data per desa/kelurahan; kalau hanya kabupaten/kota yang disebut, ' +
        'dipakai satu kecamatan di dalamnya.',
      inputSchema: z.strictObject({
        lokasi: z
          .string()
          .trim()
          .min(2)
          .max(60)
          .describe('Nama kabupaten/kota, atau kode wilayah seperti 32.73'),
        kecamatan: bolehKosong(z.string().trim().min(2).max(60)),
        hari: z.number().int().min(1).max(3).default(3).describe('Berapa hari ke depan, 1 sampai 3'),
      }),
      outputSchema: {
        lokasi: lokasiCuacaSchema,
        prakiraan: z.array(slotCuacaSchema),
        catatan: z.string().nullable(),
        ...sumberDanWaktu,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ lokasi, kecamatan, hari }) => {
      try {
        const { adm4, catatan } = await resolveAdm4(lokasi, kecamatan);
        const r = await cache.get(`cuaca:${adm4}`, TTL.cuaca, () => fetchPrakiraan(fetchImpl, adm4));
        const semuaTanggal = [...new Set(r.value.prakiraan.map((s) => s.waktuLokal.slice(0, 10)))];
        // Malam hari, "hari ini" tinggal satu-dua slot; tambahkan besok supaya prakiraannya tetap berguna.
        const sisaHariIni = r.value.prakiraan.filter((s) =>
          s.waktuLokal.startsWith(semuaTanggal[0] ?? ''),
        ).length;
        const tanggal = semuaTanggal.slice(0, hari + (sisaHariIni < 4 ? 1 : 0));
        const prakiraan = r.value.prakiraan.filter((s) => tanggal.includes(s.waktuLokal.slice(0, 10)));
        const l = r.value.lokasi;
        const perHari = tanggal
          .map(
            (t) => `${namaTanggal(t)}: ${ringkasHari(prakiraan.filter((s) => s.waktuLokal.startsWith(t)))}`,
          )
          .join('\n');
        const teksCatatan = catatan.length ? `\n${catatan.join(' ')}` : '';
        return {
          content: [
            {
              type: 'text',
              text:
                `Prakiraan cuaca BMKG untuk ${l.desa}, Kec. ${l.kecamatan}, ${l.kotaKabupaten}, ${l.provinsi} ` +
                `(waktu setempat):${teksCatatan}\n${perHari}${staleNote(r.stale, r.fetchedAt, r.staleReason)}`,
            },
          ],
          structuredContent: {
            lokasi: l,
            prakiraan,
            catatan: catatan.length ? catatan.join(' ') : null,
            sumber: CUACA_SOURCE,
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
    'peringatan_cuaca',
    {
      title: 'Peringatan dini cuaca',
      description:
        'Peringatan dini cuaca ekstrem dari BMKG yang sedang berlaku (hujan lebat, petir, angin kencang) untuk beberapa ' +
        'jam ke depan, per provinsi dan kecamatan. Bisa disaring per provinsi atau nama daerah. Untuk prakiraan ' +
        'beberapa hari, pakai prakiraan_cuaca.',
      inputSchema: z.strictObject({
        wilayah: bolehKosong(
          z
            .string()
            .trim()
            .min(2)
            .max(60)
            .describe('Nama provinsi atau daerah, misalnya "Jawa Barat" atau "Bogor"'),
        ),
      }),
      outputSchema: { peringatan: z.array(peringatanSchema), ...sumberDanWaktu },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ wilayah }) => {
      try {
        const r = await cache.get('peringatan', TTL.peringatan, () => fetchPeringatan(fetchImpl));
        const needle = wilayah && normalisasiNama(wilayah);
        const daftar = r.value.filter(
          (p) => !needle || normalisasiNama(`${p.judul} ${p.daerah ?? ''} ${p.deskripsi}`).includes(needle),
        );
        // Tanpa saringan, BMKG bisa memuat 30 lebih peringatan. Daftar sepanjang itu membuat model 7B menyalin
        // datanya mentah-mentah (terlihat di demo), jadi untuk lebih dari 8 peringatan teksnya diringkas per provinsi.
        const perProvinsi = new Map<string, string[]>();
        for (const p of daftar)
          perProvinsi.set(p.provinsi, [...(perProvinsi.get(p.provinsi) ?? []), p.berlakuHingga ?? '']);
        const isi =
          daftar.length > 8 && !wilayah
            ? [...perProvinsi.entries()]
                .map(([prov, batas]) => {
                  // "30 November 2026, 23:00 WITA" lebih awal daripada "1 December 2026, 02:00 WITA".
                  const waktu = (s: string) => Date.parse(s.replace(/\s*WI\w+$/, '')) || 0;
                  const akhir = batas
                    .filter(Boolean)
                    .sort((a, b) => waktu(a) - waktu(b))
                    .at(-1);
                  return `- ${prov}${batas.length > 1 ? ` (${batas.length} peringatan)` : ''}${akhir ? `, hingga ${akhir}` : ''}`;
                })
                .join('\n') +
              '\nUntuk kecamatan yang terdampak, panggil lagi dengan wilayah berisi nama provinsinya.'
            : daftar.length
              ? daftar
                  .map(
                    (p, i) =>
                      `${i + 1}. ${p.judul}${p.daerah ? `, khususnya ${ringkasDaerah(p.daerah)}` : ''}` +
                      `${p.berlakuHingga ? ` (hingga ${p.berlakuHingga})` : ''}`,
                  )
                  .join('\n')
              : `Tidak ada peringatan dini cuaca dari BMKG saat ini${wilayah ? ` untuk ${wilayah}` : ''}.`;
        return {
          content: [
            {
              type: 'text',
              text: `Peringatan dini cuaca BMKG${wilayah ? ` (${wilayah})` : ''}, ${daftar.length} peringatan:\n${isi}${staleNote(r.stale, r.fetchedAt, r.staleReason)}`,
            },
          ],
          structuredContent: {
            peringatan: daftar,
            sumber: PERINGATAN_SOURCE,
            diambilPada: r.fetchedAt.toISOString(),
            dataLama: r.stale,
          },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  // ---------- Harga pangan ----------

  server.registerTool(
    'harga_pangan',
    {
      title: 'Harga pangan',
      description:
        'Harga rata-rata pangan pokok hari ini dari Panel Harga Badan Pangan Nasional (beras, cabai, bawang, daging, ' +
        'telur, gula, minyak goreng, dan lainnya), dibanding kemarin. Nasional atau per provinsi. Tingkat "konsumen" ' +
        'untuk harga eceran di pasar, "produsen" untuk harga di petani/peternak.',
      inputSchema: z.strictObject({
        komoditas: bolehKosong(
          z
            .union([
              z.string().trim().min(2).max(80),
              z.array(z.string().trim().min(2).max(40)).min(1).max(15),
            ])
            .describe('Saring nama komoditas, misalnya "cabai", "beras medium", atau ["beras", "cabai"]'),
        ),
        provinsi: bolehKosong(
          z.string().trim().min(2).max(40).describe('Kosongkan untuk rata-rata nasional'),
        ),
        tingkat: z.enum(['konsumen', 'produsen']).default('konsumen'),
      }),
      outputSchema: {
        wilayah: z.string().describe('"Nasional" atau nama provinsi'),
        tingkat: z.enum(['konsumen', 'produsen']),
        tanggal: z.string().describe('Tanggal harga hari ini, YYYY-MM-DD'),
        tanggalPembanding: z
          .string()
          .nullable()
          .describe('Tanggal harga "kemarin" yang dipakai sebagai pembanding'),
        harga: z.array(hargaSchema),
        ...sumberDanWaktu,
        asal: asalSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ komoditas, provinsi, tingkat }) => {
      try {
        let provinsiId: number | undefined;
        let namaWilayah = 'Nasional';
        if (provinsi) {
          const daftar = (
            await lokalAtau(store?.provinsiPangan(today()) ?? store?.provinsiPanganTerakhir(), () =>
              cache.get('pangan:provinsi', TTL.wilayah, () => fetchProvinsiPangan(fetchImpl)),
            )
          ).value;
          const p = cariNama(daftar, provinsi)[0];
          if (!p)
            return gagal(
              `Provinsi "${provinsi}" tidak dikenal. Pilihan: ${daftar.map((d) => d.nama).join(', ')}.`,
            );
          provinsiId = p.id;
          namaWilayah = p.nama;
        }
        const level = tingkat as Level;
        const lokal = store?.harga(today(), level, provinsiId);
        let tanggal = today();
        const r = await lokalAtau(lokal, () =>
          // Tanggalnya ikut di kunci, supaya harga yang diambil pukul 23.30 tidak dianggap harga besok.
          cache.get(`pangan:${tanggal}:${LEVEL[level]}:${provinsiId ?? 'nasional'}`, TTL.pangan, () =>
            fetchHargaPangan(fetchImpl, level, provinsiId),
          ),
        ).catch((e: unknown) => {
          // Sumber mati: potret terakhir yang tersimpan, dengan tanggalnya dan tanda data lama.
          const lama = e instanceof SourceError ? store?.hargaTerakhir(today(), level, provinsiId) : null;
          if (!lama) throw e;
          tanggal = lama.tanggal;
          return {
            value: lama,
            fetchedAt: new Date(lama.diambilPada),
            stale: true,
            staleReason: (e as SourceError).message,
            asal: 'lokal' as const,
          };
        });
        if (r.asal === 'sumber' && !r.stale && store) {
          // Setiap harga yang diambil langsung ikut disimpan, jadi riwayat harga terkumpul tanpa sinkronisasi.
          try {
            store.simpanHarga(tanggal, [{ level, provinsiId, ...r.value }], undefined, r.fetchedAt);
          } catch {
            // Gagal menulis ke disk tidak boleh membuat jawaban gagal.
          }
        }
        const diambilPada = lokal ? new Date(lokal.diambilPada) : r.fetchedAt;
        // Eval demo: model mengirim daftar (["beras", "cabai"]) atau "beras, cabai". Tiap kelompok dicocokkan
        // semua katanya ("beras medium"), dan komoditas cukup cocok dengan salah satu kelompok.
        const kelompok = (Array.isArray(komoditas) ? komoditas : (komoditas?.split(/,|;|\bdan\b/) ?? []))
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean)
          .map((k) => k.split(/\s+/));
        const harga = kelompok.length
          ? r.value.harga.filter((h) =>
              kelompok.some((kata) => kata.every((k) => h.komoditas.toLowerCase().includes(k))),
            )
          : r.value.harga;
        if (!harga.length) {
          const diminta = Array.isArray(komoditas) ? komoditas.join(', ') : komoditas;
          return gagal(
            `Komoditas "${diminta}" tidak ada. Pilihan: ${r.value.harga.map((h) => h.komoditas).join(', ')}.`,
          );
        }
        const baris = harga.map((h) => {
          if (h.hariIni === null)
            return (
              `- ${h.komoditas}: belum ada laporan hari ini` +
              (h.kemarin === null
                ? ''
                : `, terakhir Rp${formatNumber(h.kemarin, 0)} ${h.satuan.replace('Rp', '').trim()}`) +
              (h.kemarin !== null && r.value.tanggalKemarin
                ? ` (${namaTanggal(r.value.tanggalKemarin)})`
                : '')
            );
          const ubah =
            h.persen === null
              ? ''
              : h.persen === 0
                ? ', sama dengan kemarin'
                : `, ${h.persen > 0 ? 'naik' : 'turun'} ${formatNumber(Math.abs(h.persen))}% dari kemarin`;
          return `- ${h.komoditas}: Rp${formatNumber(h.hariIni, 0)} ${h.satuan.replace('Rp', '').trim()}${ubah}`;
        });
        return {
          content: [
            {
              type: 'text',
              text:
                `Harga rata-rata pangan tingkat ${tingkat}, ${namaWilayah}, ${namaTanggal(tanggal)}:\n${baris.join('\n')}\n\n` +
                `Sumber: ${PANGAN_SOURCE}.${catatanAsal(r.asal)}${staleNote(r.stale, r.fetchedAt, r.staleReason)}`,
            },
          ],
          structuredContent: {
            wilayah: namaWilayah,
            tingkat,
            tanggal,
            tanggalPembanding: r.value.tanggalKemarin,
            harga,
            sumber: PANGAN_SOURCE,
            diambilPada: diambilPada.toISOString(),
            dataLama: r.stale,
            asal: r.asal,
          },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  // ---------- Jadwal sholat ----------

  server.registerTool(
    'jadwal_sholat',
    {
      title: 'Jadwal sholat',
      description:
        'Jadwal sholat (imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya) dari Kemenag untuk satu kabupaten/kota, ' +
        'untuk satu tanggal atau satu bulan penuh. Waktu dalam zona waktu setempat.',
      inputSchema: z.strictObject({
        kota: z
          .string()
          .trim()
          .min(2)
          .max(60)
          .describe('Nama kabupaten/kota, misalnya "Kota Bandung" atau "Sleman"'),
        tanggal: bolehKosong(isoDate.describe('YYYY-MM-DD. Kosongkan untuk hari ini')),
        bulan: bolehKosong(
          z
            .string()
            .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Format YYYY-MM')
            .describe('YYYY-MM untuk jadwal satu bulan penuh; abaikan tanggal'),
        ),
      }),
      outputSchema: {
        lokasi: z.string(),
        daerah: z.string().describe('Provinsi'),
        jadwal: z.array(jadwalSchema),
        sumber: z.string(),
        asal: asalSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ kota, tanggal, bulan }) => {
      try {
        const kunci = normalisasiNama(kota);
        const semuaKota = store?.kotaSholat();
        const hasilCari = await lokalAtau(
          semuaKota?.filter((k) => normalisasiNama(k.lokasi).includes(kunci)),
          () => cache.get(`sholat:kota:${kunci}`, TTL.sholatKota, () => cariKotaSholat(fetchImpl, kunci)),
        );
        const pilih = cariNama(
          hasilCari.value.map((k) => ({ ...k, nama: k.lokasi })),
          kota,
        )[0];
        if (!pilih) return gagal(`Kota "${kota}" tidak ditemukan di data jadwal sholat Kemenag.`);
        const periode = bulan ?? tanggal ?? today();
        const r = await lokalAtau(store?.jadwalSholat(pilih.id, periode), () =>
          cache.get(`sholat:${pilih.id}:${periode}`, TTL.sholatJadwal, () =>
            fetchJadwalSholat(fetchImpl, pilih.id, periode),
          ),
        );
        const { lokasi, daerah, jadwal } = r.value;
        const baris = jadwal.map(
          (j) =>
            `${namaTanggal(j.tanggal)}: imsak ${j.imsak}, subuh ${j.subuh}, terbit ${j.terbit}, dhuha ${j.dhuha}, ` +
            `dzuhur ${j.dzuhur}, ashar ${j.ashar}, maghrib ${j.maghrib}, isya ${j.isya}`,
        );
        return {
          content: [
            {
              type: 'text',
              text: `Jadwal sholat ${lokasi}, ${daerah}:\n${baris.join('\n')}\n\nSumber: ${SHOLAT_SOURCE}.${catatanAsal(r.asal)}`,
            },
          ],
          structuredContent: { lokasi, daerah, jadwal, sumber: SHOLAT_SOURCE, asal: r.asal },
        };
      } catch (e) {
        return toolError(e);
      }
    },
  );

  // ---------- Riwayat kurs ----------

  const titik = z.object({ tanggal: z.string(), kurs: z.number() });

  server.registerTool(
    'riwayat_kurs',
    {
      title: 'Riwayat kurs',
      description:
        'Pergerakan kurs harian antara dua tanggal (maksimal 1 tahun), dengan kurs tertinggi, terendah, dan perubahan ' +
        'dalam persen. Sumber kurs referensi ECB, hanya hari kerja. Untuk satu tanggal atau konversi jumlah uang, pakai kurs.',
      inputSchema: z.strictObject({
        dari: currencyCode.default('USD').describe('Kode ISO 4217, misalnya USD'),
        ke: currencyCode.default('IDR'),
        mulai: isoDate.describe('YYYY-MM-DD'),
        sampai: bolehKosong(isoDate.describe('YYYY-MM-DD. Kosongkan untuk sampai hari ini')),
      }),
      outputSchema: {
        dari: z.string(),
        ke: z.string(),
        data: z.array(titik),
        awal: titik,
        akhir: titik,
        perubahanPersen: z.number(),
        tertinggi: titik,
        terendah: titik,
        sumber: z.string(),
        dataLama: z.boolean(),
        asal: asalSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ dari, ke, mulai, sampai }) => {
      try {
        const akhirRentang = sampai ?? today();
        if (mulai > today()) return gagal('Tanggal mulai ada di masa depan.');
        if (mulai > akhirRentang) return gagal('Tanggal mulai harus sebelum tanggal sampai.');
        if (selisihHari(mulai, akhirRentang) > 366)
          return gagal('Rentang maksimal 1 tahun. Persempit tanggalnya.');
        const mataUang = (await loadMataUang()).value;
        const tidakAda = [dari, ke].filter((c) => !mataUang[c]);
        if (tidakAda.length) return gagal(`Mata uang ${tidakAda.join(', ')} tidak didukung.`);
        if (dari === ke) return gagal('Mata uang asal dan tujuan sama.');

        const lampau = akhirRentang < today();
        const r = await lokalAtau(store?.seriKurs(dari, ke, mulai, akhirRentang, today()), () =>
          cache.get(
            `kurs-seri:${dari}:${ke}:${mulai}:${akhirRentang}`,
            lampau ? TTL.kursSeriLampau : TTL.kursSeriTerbaru,
            () => fetchRateSeries(fetchImpl, dari, ke, mulai, akhirRentang),
          ),
        );
        const data = r.value;
        const awal = data[0];
        const akhir = data.at(-1);
        if (!awal || !akhir)
          return gagal(`Tidak ada kurs ${dari} ke ${ke} antara ${mulai} dan ${akhirRentang}.`);
        const tertinggi = data.reduce((a, b) => (b.kurs > a.kurs ? b : a));
        const terendah = data.reduce((a, b) => (b.kurs < a.kurs ? b : a));
        const perubahanPersen = Math.round(((akhir.kurs - awal.kurs) / awal.kurs) * 10000) / 100;
        const f = (t: { tanggal: string; kurs: number }) => `${formatNumber(t.kurs, 4)} (${t.tanggal})`;
        return {
          content: [
            {
              type: 'text',
              text:
                `Kurs 1 ${dari} ke ${ke}, ${awal.tanggal} sampai ${akhir.tanggal} (${data.length} hari kerja):\n` +
                `Awal ${f(awal)}, akhir ${f(akhir)}, ${perubahanPersen >= 0 ? 'naik' : 'turun'} ${formatNumber(Math.abs(perubahanPersen))}%.\n` +
                `Tertinggi ${f(tertinggi)}, terendah ${f(terendah)}.\nSumber: ${KURS_SOURCE}.` +
                catatanAsal(r.asal) +
                staleNote(r.stale, r.fetchedAt, r.staleReason),
            },
          ],
          structuredContent: {
            dari,
            ke,
            data,
            awal,
            akhir,
            perubahanPersen,
            tertinggi,
            terendah,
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

  // ---------- Status data lokal ----------

  server.registerTool(
    'status_data',
    {
      title: 'Status data lokal',
      description:
        'Data apa saja yang sudah ditarik ke penyimpanan lokal (npm run sync) dan kapan terakhir diperbarui. ' +
        'Data yang belum disinkronkan tetap bisa dipakai; tool lain mengambilnya langsung dari sumber.',
      outputSchema: {
        folder: z.string().nullable(),
        data: z.array(
          z.object({
            nama: z.string(),
            judul: z.string(),
            ada: z.boolean(),
            diperbarui: z.string().nullable(),
            jumlah: z.number(),
            keterangan: z.string(),
          }),
        ),
        dataset: z
          .array(
            z.object({
              id: z.string(),
              judul: z.string(),
              instansi: z.string(),
              jumlahBaris: z.number(),
              diambilPada: z.string(),
            }),
          )
          .describe('Dataset data.go.id yang sudah ditarik, yang terbaru lebih dulu (paling banyak 200)'),
        selaluLangsung: z
          .array(z.string())
          .describe('Data yang selalu diambil langsung karena cepat berubah'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const data = store?.status(today()) ?? [];
      const dataset = (store?.daftarDataset() ?? []).slice(0, 200).map((d) => ({
        id: d.dataset.id,
        judul: d.dataset.judul,
        instansi: d.dataset.instansi,
        jumlahBaris: d.jumlahBaris,
        diambilPada: d.diambilPada,
      }));
      const selaluLangsung = ['gempa (BMKG)', 'prakiraan cuaca (BMKG)', 'peringatan cuaca (BMKG)'];
      const baris = data.map(
        (d) => `- ${d.judul}: ${d.ada ? `${d.keterangan}, diperbarui ${d.diperbarui}` : d.keterangan}`,
      );
      return {
        content: [
          {
            type: 'text',
            text: store
              ? `Data lokal di ${store.folder}:\n${baris.join('\n')}\nSelalu langsung dari sumber: ${selaluLangsung.join(', ')}.`
              : 'Server berjalan tanpa penyimpanan lokal; semua data diambil langsung dari sumber.',
          },
        ],
        structuredContent: { folder: store?.folder ?? null, data, dataset, selaluLangsung },
      };
    },
  );
}
