import { KpiStrip } from '../components/Kpi';
import { hariIniWib, selisihHari, tanggal } from '../lib/format';
import type { DataLibur, Libur } from '../types';

export function JenisLibur({ jenis }: { jenis: Libur['jenis'] }) {
  return jenis === 'cuti-bersama' ? (
    <span className="status warn">Cuti bersama</span>
  ) : (
    <span className="status down">Libur nasional</span>
  );
}

function sisa(iso: string, hariIni: string) {
  const n = selisihHari(hariIni, iso);
  if (n === 0) return 'hari ini';
  return n > 0 ? `${n} hari lagi` : `${-n} hari lalu`;
}

export function DaftarLibur({ data }: { data: DataLibur }) {
  const hariIni = hariIniWib();
  const berikutnya = data.libur.find((l) => l.tanggal >= hariIni);
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Hari libur {data.tahun}</span>
        <span className="count">{data.libur.length}</span>
        <span className="end muted small">
          Sumber: <a href={data.url}>{data.sumber}</a>
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          {
            label: 'Libur nasional',
            nilai: data.libur.filter((l) => l.jenis === 'libur-nasional').length,
            satuan: 'hari',
          },
          {
            label: 'Cuti bersama',
            nilai: data.libur.filter((l) => l.jenis === 'cuti-bersama').length,
            satuan: 'hari',
          },
          {
            label: 'Berikutnya',
            nilai: berikutnya
              ? `${tanggal(berikutnya.tanggal, {})} · ${sisa(berikutnya.tanggal, hariIni)}`
              : '–',
            sorot: Boolean(berikutnya),
          },
        ]}
      />
      {data.libur.length ? (
        <div className="box">
          <table className="table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Hari</th>
                <th>Keterangan</th>
                <th>Jenis</th>
                <th className="num">Jarak</th>
              </tr>
            </thead>
            <tbody>
              {data.libur.map((l) => (
                <tr key={`${l.tanggal}-${l.nama}-${l.jenis}`}>
                  <td className="mono">{l.tanggal}</td>
                  <td>{l.hari}</td>
                  <td className="trunc" title={l.nama}>
                    {l.nama}
                  </td>
                  <td>
                    <JenisLibur jenis={l.jenis} />
                  </td>
                  <td className="num muted">{sisa(l.tanggal, hariIni)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">Tidak ada libur nasional atau cuti bersama di periode ini.</p>
      )}
    </div>
  );
}
