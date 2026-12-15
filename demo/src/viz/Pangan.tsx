import { KpiStrip } from '../components/Kpi';
import { angka, tanggal } from '../lib/format';
import type { DataPangan, Harga } from '../types';

/** Dilihat dari sisi pembeli: naik ditandai merah, turun hijau. */
function Perubahan({ h }: { h: Harga }) {
  if (h.persen === null || h.selisih === null) return <span className="muted">–</span>;
  if (h.selisih === 0) return <span className="status idle">Tetap</span>;
  const naik = h.selisih > 0;
  return (
    <span className={naik ? 'status down' : 'status ok'}>
      {naik ? 'Naik' : 'Turun'} {angka(Math.abs(h.persen), 2)}%
    </span>
  );
}

export function Pangan({ data }: { data: DataPangan }) {
  const ada = data.harga.filter((h) => h.hariIni !== null);
  const naik = ada.filter((h) => (h.selisih ?? 0) > 0).length;
  const turun = ada.filter((h) => (h.selisih ?? 0) < 0).length;
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Harga pangan</span>
        <span>
          {data.wilayah} · tingkat {data.tingkat}
        </span>
        <span className="end muted small">
          {tanggal(data.tanggal)}
          {data.tanggalPembanding && <> dibanding {tanggal(data.tanggalPembanding)}</>} · {data.sumber}
          {data.dataLama && <span className="status warn"> Data lama</span>}
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          { label: 'Komoditas', nilai: data.harga.length },
          { label: 'Naik', nilai: naik, sorot: naik > 0 },
          { label: 'Turun', nilai: turun },
          { label: 'Belum ada laporan', nilai: data.harga.length - ada.length },
        ]}
      />
      <div className="box">
        <table className="table">
          <thead>
            <tr>
              <th>Komoditas</th>
              <th className="num">Hari ini</th>
              <th className="num">Kemarin</th>
              <th className="num">Selisih</th>
              <th>Perubahan</th>
            </tr>
          </thead>
          <tbody>
            {data.harga.map((h) => (
              <tr key={h.komoditas}>
                <td className="trunc" title={h.komoditas}>
                  {h.komoditas}
                </td>
                <td className="num">
                  {h.hariIni === null ? (
                    <span className="muted">belum ada laporan</span>
                  ) : (
                    <>
                      Rp {angka(h.hariIni)}
                      <span className="muted"> {h.satuan.replace(/^Rp/, '')}</span>
                    </>
                  )}
                </td>
                <td className="num">{h.kemarin === null ? '–' : `Rp ${angka(h.kemarin)}`}</td>
                <td className="num">
                  {h.selisih === null ? '–' : `${h.selisih > 0 ? '+' : ''}${angka(h.selisih)}`}
                </td>
                <td>
                  <Perubahan h={h} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
