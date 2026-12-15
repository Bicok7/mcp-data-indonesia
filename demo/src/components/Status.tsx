import type { StatusJawaban } from '../lib/riwayat';

const TAMPIL: Record<StatusJawaban, { kelas: string; teks: string }> = {
  antre: { kelas: 'idle', teks: 'Antre' },
  jalan: { kelas: 'info', teks: 'Berjalan' },
  selesai: { kelas: 'ok', teks: 'Selesai' },
  gagal: { kelas: 'down', teks: 'Gagal' },
};

export function StatusJalan({ status }: { status: StatusJawaban }) {
  const t = TAMPIL[status];
  return <span className={`status ${t.kelas}`}>{t.teks}</span>;
}

export function Skeleton({ baris = 3 }: { baris?: number }) {
  return (
    <div className="skeleton" aria-hidden="true">
      {Array.from({ length: baris }, (_, i) => (
        <span key={i} style={{ width: `${92 - i * 17}%` }} />
      ))}
    </div>
  );
}
