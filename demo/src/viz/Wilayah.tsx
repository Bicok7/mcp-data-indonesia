import { angka } from '../lib/format';
import type { DataWilayah } from '../types';

export function Wilayah({ data }: { data: DataWilayah }) {
  const profil = data.wilayah.some((w) => w.penduduk);
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Kode wilayah</span>
        <span className="count">{data.wilayah.length}</span>
        <span className="end muted small">{data.sumber}</span>
      </div>
      {data.wilayah.length ? (
        <div className="box">
          <table className="table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama</th>
                <th>Tingkat</th>
                <th>Induk</th>
                {profil && <th className="num">Penduduk</th>}
                {profil && <th className="num">Luas (km²)</th>}
              </tr>
            </thead>
            <tbody>
              {data.wilayah.map((w) => (
                <tr key={w.kode}>
                  <td className="mono">{w.kode}</td>
                  <td>{w.nama}</td>
                  <td className="muted">{w.tingkat}</td>
                  <td className="muted">{w.induk ?? '–'}</td>
                  {profil && <td className="num">{w.penduduk ? angka(w.penduduk) : '–'}</td>}
                  {profil && <td className="num">{w.luasKm2 ? angka(w.luasKm2) : '–'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">Tidak ada wilayah yang cocok.</p>
      )}
    </div>
  );
}
