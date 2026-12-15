import { HOLIDAYS, SUPPORTED_YEARS, type Holiday } from './libur-data.js';

export class UnsupportedYearError extends Error {
  constructor(readonly year: number) {
    super(
      `Data libur tahun ${year} belum tersedia. Yang tersedia: ${SUPPORTED_YEARS.join(', ')}. ` +
        'Data diambil dari SKB 3 Menteri, yang biasanya terbit sekitar September tahun sebelumnya.',
    );
  }
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function parseIso(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function weekdayName(iso: string): string {
  return WEEKDAYS[parseIso(iso).getUTCDay()]!;
}

function yearData(year: number) {
  const data = HOLIDAYS[year];
  if (!data) throw new UnsupportedYearError(year);
  return data;
}

export function holidaysFor(year: number, opts: { month?: number; includeCutiBersama?: boolean } = {}) {
  const data = yearData(year);
  const includeCuti = opts.includeCutiBersama ?? true;
  const libur = data.libur
    .filter((h) => includeCuti || h.jenis === 'libur-nasional')
    .filter((h) => opts.month === undefined || Number(h.tanggal.slice(5, 7)) === opts.month)
    .map((h) => ({ ...h, hari: weekdayName(h.tanggal) }));
  return { sumber: data.sumber, url: data.url, libur };
}

/** Satu tanggal bisa punya lebih dari satu keterangan, misalnya Waisak yang jatuh pada hari Minggu. */
function holidaysOn(iso: string): Holiday[] {
  return yearData(parseIso(iso).getUTCFullYear()).libur.filter((h) => h.tanggal === iso);
}

export type DayInfo = {
  tanggal: string;
  hari: string;
  akhirPekan: boolean;
  libur: Holiday[];
  hariKerja: boolean;
};

export function describeDay(iso: string, opts: { cutiBersamaLibur?: boolean } = {}): DayInfo {
  const cutiLibur = opts.cutiBersamaLibur ?? true;
  const day = parseIso(iso).getUTCDay();
  const akhirPekan = day === 0 || day === 6;
  const libur = holidaysOn(iso);
  const offDay = libur.some((h) => h.jenis === 'libur-nasional' || cutiLibur);
  return { tanggal: iso, hari: WEEKDAYS[day]!, akhirPekan, libur, hariKerja: !akhirPekan && !offDay };
}

const MAX_RANGE_DAYS = 731;

/**
 * Hitung hari kerja Senin-Jumat di antara dua tanggal (keduanya ikut dihitung),
 * dikurangi libur nasional dan, kalau diminta, cuti bersama.
 *
 * Cuti bersama untuk pegawai swasta tidak wajib libur (mengurangi jatah cuti tahunan sesuai
 * kebijakan perusahaan), karena itu bisa dimatikan lewat `cutiBersamaLibur: false`.
 */
export function countWorkingDays(from: string, to: string, opts: { cutiBersamaLibur?: boolean } = {}) {
  const start = parseIso(from);
  const end = parseIso(to);
  if (end < start) throw new RangeError('Tanggal "sampai" tidak boleh sebelum tanggal "dari".');
  const total = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
  if (total > MAX_RANGE_DAYS) throw new RangeError(`Rentang maksimal ${MAX_RANGE_DAYS} hari.`);

  let hariKerja = 0;
  let akhirPekan = 0;
  const liburDiHariKerja: (Holiday & { hari: string })[] = [];

  for (let i = 0; i < total; i++) {
    const iso = new Date(start.getTime() + i * DAY_MS).toISOString().slice(0, 10);
    const info = describeDay(iso, opts);
    if (info.akhirPekan) akhirPekan++;
    else if (info.hariKerja) hariKerja++;
    else for (const h of info.libur) liburDiHariKerja.push({ ...h, hari: info.hari });
  }

  // Satu tanggal libur bisa punya dua keterangan; jumlah hari dihitung dari tanggal unik.
  const hariLibur = new Set(liburDiHariKerja.map((h) => h.tanggal)).size;
  return {
    dari: from,
    sampai: to,
    hariKalender: total,
    hariKerja,
    akhirPekan,
    hariLibur,
    libur: liburDiHariKerja,
  };
}
