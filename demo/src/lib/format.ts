const ZONA = 'Asia/Jakarta';

export function angka(n: number, desimal = 0): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  }).format(n);
}

/** Uang: rupiah tanpa sen, mata uang lain dua desimal. */
export function uang(n: number, kode: string): string {
  return kode === 'IDR' ? `Rp ${angka(n)}` : `${angka(n, 2)} ${kode}`;
}

/** "2026-12-25" menjadi "25 Des 2026". */
export function tanggal(iso: string, opsi: Intl.DateTimeFormatOptions = { year: 'numeric' }): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
    ...opsi,
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** Waktu dari ISO (UTC) ditulis dalam WIB, misalnya "14 Des 2026 19.02". */
export function waktuWib(iso: string | number, detik = false): string {
  const f = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: detik ? '2-digit' : undefined,
    timeZone: ZONA,
  });
  return `${f.format(new Date(iso))} WIB`;
}

export function jamWib(ms: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: ZONA,
  }).format(new Date(ms));
}

export function durasi(ms: number): string {
  return ms < 1000 ? `${angka(ms)} ms` : `${angka(ms / 1000, 1)} dtk`;
}

export function yangLalu(iso: string, sekarang: number): string {
  const detik = Math.max(0, Math.round((sekarang - new Date(iso).getTime()) / 1000));
  if (detik < 60) return `${detik} dtk lalu`;
  const menit = Math.round(detik / 60);
  if (menit < 60) return `${menit} mnt lalu`;
  return `${Math.round(menit / 60)} jam lalu`;
}

export function hariIniWib(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());
}

export function selisihHari(dari: string, ke: string): number {
  return Math.round((Date.parse(`${ke}T00:00:00Z`) - Date.parse(`${dari}T00:00:00Z`)) / 86_400_000);
}
