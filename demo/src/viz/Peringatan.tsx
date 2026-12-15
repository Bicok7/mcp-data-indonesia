import { KpiStrip } from '../components/Kpi';
import { waktuWib } from '../lib/format';
import type { DataPeringatan } from '../types';

export function Peringatan({ data }: { data: DataPeringatan }) {
  const provinsi = new Set(data.peringatan.map((p) => p.provinsi));
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Peringatan dini cuaca</span>
        <span className="count">{data.peringatan.length}</span>
        <span className="end muted small">
          {data.sumber}, diambil {waktuWib(data.diambilPada)}
          {data.dataLama && <span className="status warn"> Data lama</span>}
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          { label: 'Peringatan berlaku', nilai: data.peringatan.length, sorot: data.peringatan.length > 0 },
          { label: 'Provinsi', nilai: provinsi.size },
        ]}
      />
      {data.peringatan.length ? (
        <div className="box">
          <table className="table">
            <thead>
              <tr>
                <th>Provinsi</th>
                <th>Daerah</th>
                <th>Berlaku hingga</th>
                <th>Terbit</th>
              </tr>
            </thead>
            <tbody>
              {data.peringatan.map((p) => (
                <tr key={`${p.tautan}-${p.terbit}`}>
                  <td>
                    <a href={p.tautan}>{p.provinsi}</a>
                  </td>
                  <td className="trunc" title={p.daerah ?? p.deskripsi}>
                    {p.daerah ?? p.deskripsi}
                  </td>
                  <td className="mono">{p.berlakuHingga ?? '–'}</td>
                  <td className="mono muted">{p.terbit ? waktuWib(p.terbit) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">Tidak ada peringatan dini cuaca yang berlaku untuk wilayah ini.</p>
      )}
    </div>
  );
}
