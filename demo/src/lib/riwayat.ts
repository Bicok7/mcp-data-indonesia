import type { Libur, Penyedia, Peristiwa } from '../types';

export type Mode = 'mcp' | 'tanpa' | 'bandingkan';

export const MODE_LABEL: Record<Mode, string> = {
  mcp: 'Dengan MCP',
  tanpa: 'Tanpa MCP',
  bandingkan: 'Bandingkan',
};

export type Panggilan = {
  id: number;
  tool: string;
  argumen: Record<string, unknown>;
  hasil?: { error: boolean; teks: string; data: unknown; ms: number; kalender?: Libur[] };
};

export type StatusJawaban = 'antre' | 'jalan' | 'selesai' | 'gagal';

export type Jawaban = {
  pakaiMcp: boolean;
  panggilan: Panggilan[];
  teks: string;
  status: StatusJawaban;
  pesan?: string;
  ms?: number;
};

export type Jalan = {
  id: number;
  pertanyaan: string;
  mode: Mode;
  penyedia: Penyedia;
  mulai: number;
  /** Satu jawaban, atau dua untuk mode bandingkan: [tanpa MCP, dengan MCP]. */
  jawaban: Jawaban[];
};

export type Aksi =
  | { type: 'tambah'; jalan: Jalan }
  | { type: 'mulai'; id: number; ke: number }
  | { type: 'peristiwa'; id: number; ke: number; p: Peristiwa }
  | { type: 'gagal'; id: number; ke: number; pesan: string }
  | { type: 'hapus' };

export const PENYEDIA_LABEL: Record<Penyedia, string> = { ollama: 'Ollama', claude: 'Claude' };

export function jalanBaru(id: number, pertanyaan: string, mode: Mode, penyedia: Penyedia): Jalan {
  const satu = (pakaiMcp: boolean): Jawaban => ({ pakaiMcp, panggilan: [], teks: '', status: 'antre' });
  return {
    id,
    pertanyaan,
    mode,
    penyedia,
    mulai: Date.now(),
    jawaban: mode === 'bandingkan' ? [satu(false), satu(true)] : [satu(mode === 'mcp')],
  };
}

function terapkan(j: Jawaban, p: Peristiwa): Jawaban {
  switch (p.type) {
    case 'panggil':
      // Teks yang ditulis model sebelum memutuskan memanggil tool bukan jawaban akhir.
      return { ...j, teks: '', panggilan: [...j.panggilan, { id: p.id, tool: p.tool, argumen: p.argumen }] };
    case 'hasil':
      return {
        ...j,
        panggilan: j.panggilan.map((c) =>
          c.id === p.id
            ? { ...c, hasil: { error: p.error, teks: p.teks, data: p.data, ms: p.ms, kalender: p.kalender } }
            : c,
        ),
      };
    case 'teks':
      return { ...j, teks: j.teks + p.delta };
    case 'selesai':
      return { ...j, status: 'selesai', ms: p.ms };
    case 'gagal':
      return { ...j, status: 'gagal', pesan: p.pesan };
  }
}

export function reducer(riwayat: Jalan[], aksi: Aksi): Jalan[] {
  if (aksi.type === 'tambah') return [aksi.jalan, ...riwayat];
  if (aksi.type === 'hapus')
    return riwayat.filter((r) => r.jawaban.some((j) => j.status === 'jalan' || j.status === 'antre'));
  return riwayat.map((r) => {
    if (r.id !== aksi.id) return r;
    const jawaban = r.jawaban.map((j, i) => {
      if (i !== aksi.ke) return j;
      if (aksi.type === 'mulai') return { ...j, status: 'jalan' as const };
      if (aksi.type === 'gagal') return { ...j, status: 'gagal' as const, pesan: aksi.pesan };
      return terapkan(j, aksi.p);
    });
    return { ...r, jawaban };
  });
}

/** Status satu baris riwayat, dari gabungan jawabannya. */
export function statusJalan(r: Jalan): StatusJawaban {
  if (r.jawaban.some((j) => j.status === 'gagal')) return 'gagal';
  if (r.jawaban.every((j) => j.status === 'selesai')) return 'selesai';
  if (r.jawaban.some((j) => j.status === 'jalan')) return 'jalan';
  return 'antre';
}

export function durasiJalan(r: Jalan): number | undefined {
  if (statusJalan(r) !== 'selesai') return undefined;
  return r.jawaban.reduce((s, j) => s + (j.ms ?? 0), 0);
}
