import type { CSSProperties } from 'react';
import { tanggal } from '../lib/format';
import type { DataSholat, JadwalSholat } from '../types';

const WAKTU: (keyof Omit<JadwalSholat, 'tanggal'>)[] = [
  'imsak',
  'subuh',
  'terbit',
  'dhuha',
  'dzuhur',
  'ashar',
  'maghrib',
  'isya',
];

export function Sholat({ data, hariIni }: { data: DataSholat; hariIni: string }) {
  const satuHari = data.jadwal.length === 1;
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Jadwal sholat</span>
        <span>
          {data.lokasi}, {data.daerah}
        </span>
        <span className="end muted small">{data.sumber}</span>
      </div>
      {satuHari ? (
        <dl className="kpis kpi-box" style={{ '--cols': 4 } as CSSProperties}>
          {WAKTU.map((w) => (
            <div key={w} className={w === 'maghrib' ? 'kpi highlight' : 'kpi'}>
              <dt>{w}</dt>
              <dd className="mono">{data.jadwal[0]![w]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="box">
        <table className="table">
          <thead>
            <tr>
              <th>Tanggal</th>
              {WAKTU.map((w) => (
                <th key={w} className="num">
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.jadwal.map((j) => (
              <tr key={j.tanggal} aria-current={j.tanggal === hariIni ? 'date' : undefined}>
                <td>
                  {tanggal(j.tanggal, { weekday: 'short' })}
                  {j.tanggal === hariIni && <span className="status info"> Hari ini</span>}
                </td>
                {WAKTU.map((w) => (
                  <td key={w} className="num mono">
                    {j[w]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
