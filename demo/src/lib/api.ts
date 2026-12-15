import type { HasilCari, InfoServer, LaporanSinkron, Penyedia, Peristiwa, StatusData } from '../types';

export async function ambilInfo(): Promise<InfoServer> {
  const res = await fetch('/api/info');
  if (!res.ok) throw new Error(`Server demo membalas HTTP ${res.status}.`);
  return res.json();
}

/** Kirim pertanyaan, lalu panggil onPeristiwa untuk setiap baris yang dikirim server. */
export async function tanya(
  pertanyaan: string,
  pakaiMcp: boolean,
  penyedia: Penyedia,
  onPeristiwa: (p: Peristiwa) => void,
) {
  await alirkan('/api/tanya', { pertanyaan, pakaiMcp, penyedia }, onPeristiwa);
}

/** Minta model menjelaskan hasil pencarian bernomor `nomor`. */
export async function interpretasikan(
  nomor: number,
  penyedia: Penyedia,
  onPeristiwa: (p: Peristiwa) => void,
) {
  await alirkan('/api/interpretasi', { nomor, penyedia }, onPeristiwa);
}

/** Baca jawaban server satu JSON per baris, selagi dikirim. */
async function alirkan<T>(url: string, body: unknown, onBaris: (b: T) => void) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) throw new Error((await res.text()) || `Server demo membalas HTTP ${res.status}.`);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let sisa = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    sisa += value;
    const baris = sisa.split('\n');
    sisa = baris.pop() ?? '';
    for (const b of baris) if (b.trim()) onBaris(JSON.parse(b) as T);
  }
}

/** `id` untuk membuka satu dataset dari daftar; tanpa itu `q` ditafsirkan sebagai kata kunci. */
export async function cari(q: string, id?: string): Promise<HasilCari> {
  const res = await fetch('/api/cari', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ q, id }),
  });
  if (!res.ok) throw new Error((await res.text()) || `Server demo membalas HTTP ${res.status}.`);
  return res.json();
}

export async function ambilStatusData(): Promise<StatusData> {
  const res = await fetch('/api/data');
  if (!res.ok) throw new Error(`Server demo membalas HTTP ${res.status}.`);
  return res.json();
}

/** Jalankan sinkronisasi di server demo dan teruskan setiap baris laporannya. */
export async function sinkronkan(
  opsi: { dataset?: string; lengkap?: boolean },
  onLaporan: (l: LaporanSinkron) => void,
) {
  await alirkan('/api/sinkron', opsi, onLaporan);
}
