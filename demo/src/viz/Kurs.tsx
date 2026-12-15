import { KpiStrip } from '../components/Kpi';
import { angka, tanggal, uang } from '../lib/format';
import type { DataKurs } from '../types';

export function Kurs({ data }: { data: DataKurs }) {
  const daftar = [1, 10, 100, 1_000, 10_000];
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Kurs</span>
        <span className="mono">
          {data.dari} → {data.ke}
        </span>
        <span className="end muted small">
          Kurs referensi ECB lewat Frankfurter, bukan JISDOR Bank Indonesia
          {data.dataLama && <span className="status warn"> Data lama</span>}
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          { label: `${angka(data.jumlah, 2)} ${data.dari}`, nilai: uang(data.hasil, data.ke), sorot: true },
          { label: `1 ${data.dari}`, nilai: angka(data.kurs, 4), satuan: data.ke },
          { label: `1 ${data.ke}`, nilai: angka(1 / data.kurs, 6), satuan: data.dari },
          { label: 'Tanggal kurs', nilai: tanggal(data.tanggalKurs) },
        ]}
      />
      <div className="box">
        <table className="table">
          <thead>
            <tr>
              <th className="num">{data.dari}</th>
              <th className="num">= {data.ke}</th>
              <th className="num">{data.ke}</th>
              <th className="num">= {data.dari}</th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((n) => (
              <tr key={n}>
                <td className="num">{angka(n)}</td>
                <td className="num">{uang(n * data.kurs, data.ke)}</td>
                <td className="num">{uang(n * 10 ** (data.ke === 'IDR' ? 4 : 0), data.ke)}</td>
                <td className="num">{angka((n * 10 ** (data.ke === 'IDR' ? 4 : 0)) / data.kurs, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
