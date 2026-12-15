import { KpiStrip } from '../components/Kpi';
import { tanggal } from '../lib/format';
import type { DataHariKerja, Libur } from '../types';
import { JenisLibur } from './Libur';

const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const DAY = 86_400_000;

type Jenis = 'kerja' | 'akhir-pekan' | 'libur' | 'cuti-masuk' | 'luar';

const KETERANGAN: Record<Exclude<Jenis, 'kerja' | 'luar'>, string> = {
  'akhir-pekan': '',
  libur: 'Libur',
  'cuti-masuk': 'Cuti',
};

function iso(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function HariKerja({ data, kalender = [] }: { data: DataHariKerja; kalender?: Libur[] }) {
  const liburDihitung = new Set(data.libur.map((l) => l.tanggal));
  const cutiMasuk = kalender.filter((l) => l.jenis === 'cuti-bersama' && !liburDihitung.has(l.tanggal));
  const tanggalCutiMasuk = new Set(cutiMasuk.map((l) => l.tanggal));

  const awal = Date.parse(`${data.dari}T00:00:00Z`);
  const akhir = Date.parse(`${data.sampai}T00:00:00Z`);
  // Kalender selalu mulai Senin dan berakhir Minggu, supaya kolomnya tetap per hari.
  const mulai = awal - ((new Date(awal).getUTCDay() + 6) % 7) * DAY;
  const selesai = akhir + ((7 - new Date(akhir).getUTCDay()) % 7) * DAY;

  const sel: { tgl: string; jenis: Jenis }[] = [];
  for (let t = mulai; t <= selesai; t += DAY) {
    const tgl = iso(t);
    const dow = new Date(t).getUTCDay();
    let jenis: Jenis = 'kerja';
    if (t < awal || t > akhir) jenis = 'luar';
    else if (dow === 0 || dow === 6) jenis = 'akhir-pekan';
    else if (liburDihitung.has(tgl)) jenis = 'libur';
    else if (tanggalCutiMasuk.has(tgl)) jenis = 'cuti-masuk';
    sel.push({ tgl, jenis });
  }

  const penting = kalender.length ? kalender : data.libur;

  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Hari kerja</span>
        <span className="mono">
          {data.dari} → {data.sampai}
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          { label: 'Hari kerja', nilai: data.hariKerja, satuan: 'hari', sorot: true },
          { label: 'Hari kalender', nilai: data.hariKalender, satuan: 'hari' },
          { label: 'Sabtu/Minggu', nilai: data.akhirPekan, satuan: 'hari' },
          { label: 'Libur di hari kerja', nilai: data.hariLibur, satuan: 'hari' },
          {
            label: 'Cuti bersama, tetap masuk',
            nilai: cutiMasuk.filter((l) => !isWeekend(l.tanggal)).length,
            satuan: 'hari',
          },
        ]}
      />
      <ol className="cal" aria-label={`Kalender ${tanggal(data.dari)} sampai ${tanggal(data.sampai)}`}>
        {HARI.map((h) => (
          <li key={h} className="cal-dow" aria-hidden="true">
            {h}
          </li>
        ))}
        {sel.map(({ tgl, jenis }) => {
          const nomor = Number(tgl.slice(8));
          const ket = jenis === 'kerja' || jenis === 'luar' ? '' : KETERANGAN[jenis];
          return (
            <li
              key={tgl}
              className={`cal-day ${jenis}`}
              aria-label={`${tanggal(tgl)}: ${labelJenis(jenis)}`}
              aria-hidden={jenis === 'luar' ? true : undefined}
            >
              {nomor === 1 || tgl === data.dari
                ? `${nomor} ${tanggal(tgl, { day: undefined, year: undefined })}`
                : nomor}
              {ket && <small>{ket}</small>}
            </li>
          );
        })}
      </ol>
      <div className="legend" aria-hidden="true">
        <span>
          <i className="kerja" /> Hari kerja
        </span>
        <span>
          <i className="akhir-pekan" /> Sabtu/Minggu
        </span>
        <span>
          <i className="libur" /> Libur
        </span>
        <span>
          <i className="cuti-masuk" /> Cuti bersama, tetap masuk
        </span>
      </div>
      {penting.length > 0 && (
        <div className="box">
          <table className="table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Hari</th>
                <th>Keterangan</th>
                <th>Jenis</th>
                <th>Dihitung</th>
              </tr>
            </thead>
            <tbody>
              {penting.map((l) => (
                <tr key={`${l.tanggal}-${l.jenis}-${l.nama}`}>
                  <td className="mono">{l.tanggal}</td>
                  <td>{l.hari}</td>
                  <td className="trunc" title={l.nama}>
                    {l.nama}
                  </td>
                  <td>
                    <JenisLibur jenis={l.jenis} />
                  </td>
                  <td>
                    {isWeekend(l.tanggal) ? (
                      <span className="muted">Akhir pekan</span>
                    ) : liburDihitung.has(l.tanggal) ? (
                      'Libur'
                    ) : (
                      'Masuk kerja'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function isWeekend(tgl: string) {
  const d = new Date(`${tgl}T00:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
}

function labelJenis(j: Jenis) {
  return {
    kerja: 'hari kerja',
    'akhir-pekan': 'akhir pekan',
    libur: 'libur',
    'cuti-masuk': 'cuti bersama, tetap masuk',
    luar: 'di luar rentang',
  }[j];
}
