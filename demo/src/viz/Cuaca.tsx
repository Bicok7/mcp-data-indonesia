import { KpiStrip } from '../components/Kpi';
import { angka, tanggal } from '../lib/format';
import type { DataCuaca, SlotCuaca } from '../types';

/** Hujan dan petir diberi warna, sisanya teks biasa. */
function KondisiCuaca({ cuaca }: { cuaca: string }) {
  const c = cuaca.toLowerCase();
  if (c.includes('petir')) return <span className="status down">{cuaca}</span>;
  if (c.includes('hujan')) return <span className="status info">{cuaca}</span>;
  return <span className="status idle">{cuaca}</span>;
}

function perHari(slot: SlotCuaca[]) {
  const peta = new Map<string, SlotCuaca[]>();
  for (const s of slot) {
    const hari = s.waktuLokal.slice(0, 10);
    peta.set(hari, [...(peta.get(hari) ?? []), s]);
  }
  return [...peta.entries()];
}

export function Cuaca({ data }: { data: DataCuaca }) {
  const { lokasi, prakiraan } = data;
  const suhu = prakiraan.map((s) => s.suhu);
  const hujan = prakiraan.filter((s) => s.cuaca.toLowerCase().includes('hujan')).length;
  const pertama = prakiraan[0];
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Prakiraan cuaca</span>
        <span>
          {lokasi.desa}, {lokasi.kecamatan}, {lokasi.kotaKabupaten}
        </span>
        <span className="end muted small">
          Kode desa <span className="mono">{lokasi.kode}</span> · {data.sumber}
          {data.dataLama && <span className="status warn"> Data lama</span>}
        </span>
      </div>
      {data.catatan && <p className="muted small">{data.catatan}</p>}
      {pertama && (
        <KpiStrip
          kotak
          items={[
            { label: `Saat ini (${pertama.waktuLokal.slice(11)})`, nilai: pertama.cuaca, sorot: true },
            { label: 'Suhu', nilai: `${Math.min(...suhu)}–${Math.max(...suhu)}`, satuan: '°C' },
            { label: 'Slot dengan hujan', nilai: `${hujan} dari ${prakiraan.length}` },
            { label: 'Kelembapan', nilai: `${pertama.kelembapan}`, satuan: '%' },
          ]}
        />
      )}
      {perHari(prakiraan).map(([hari, slot]) => (
        <div key={hari} className="box">
          <table className="table" aria-label={`Prakiraan ${tanggal(hari)}`}>
            <thead>
              <tr>
                <th>{tanggal(hari, { weekday: 'long', year: 'numeric' })}</th>
                <th>Cuaca</th>
                <th className="num">Suhu</th>
                <th className="num">Lembap</th>
                <th className="num">Angin</th>
                <th className="num">Hujan</th>
              </tr>
            </thead>
            <tbody>
              {slot.map((s) => (
                <tr key={s.waktu}>
                  <td className="mono">{s.waktuLokal.slice(11)}</td>
                  <td>
                    <KondisiCuaca cuaca={s.cuaca} />
                  </td>
                  <td className="num">{s.suhu} °C</td>
                  <td className="num">{s.kelembapan}%</td>
                  <td className="num">
                    {angka(s.anginKmJam, 1)} km/j {s.arahAngin}
                  </td>
                  <td className="num">{s.curahHujanMm ? `${angka(s.curahHujanMm, 1)} mm` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
