import { KpiStrip } from '../components/Kpi';
import { angka, tanggal } from '../lib/format';
import type { DataRiwayatKurs, TitikKurs } from '../types';

const L = 640;
const T = 200;
const PAD = { kiri: 8, kanan: 8, atas: 14, bawah: 22 };

function desimal(kurs: number) {
  return kurs >= 100 ? 0 : kurs >= 1 ? 2 : 6;
}

function Grafik({ data }: { data: DataRiwayatKurs }) {
  const titik = data.data;
  const min = data.terendah.kurs;
  const maks = data.tertinggi.kurs;
  const rentang = maks - min || 1;
  const x = (i: number) => PAD.kiri + (i / Math.max(1, titik.length - 1)) * (L - PAD.kiri - PAD.kanan);
  const y = (k: number) => PAD.atas + (1 - (k - min) / rentang) * (T - PAD.atas - PAD.bawah);
  const garis = titik.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(t.kurs).toFixed(1)}`).join(' ');
  const d = desimal(maks);
  const penanda = (t: TitikKurs, label: string) => {
    const i = titik.findIndex((p) => p.tanggal === t.tanggal);
    const kiri = x(i) > L / 2;
    return (
      <g key={label}>
        <circle cx={x(i)} cy={y(t.kurs)} r={3.5} className="grafik-titik" />
        <text
          x={x(i) + (kiri ? -6 : 6)}
          y={y(t.kurs) + (label === 'tertinggi' ? -6 : 14)}
          textAnchor={kiri ? 'end' : 'start'}
          className="grafik-label"
        >
          {angka(t.kurs, d)}
        </text>
      </g>
    );
  };
  return (
    <svg
      viewBox={`0 0 ${L} ${T}`}
      className="grafik"
      role="img"
      aria-label={
        `Kurs ${data.dari} ke ${data.ke} dari ${data.awal.tanggal} sampai ${data.akhir.tanggal}: ` +
        `awal ${angka(data.awal.kurs, d)}, akhir ${angka(data.akhir.kurs, d)}, ` +
        `tertinggi ${angka(maks, d)} pada ${data.tertinggi.tanggal}, terendah ${angka(min, d)} pada ${data.terendah.tanggal}`
      }
    >
      <line x1={PAD.kiri} x2={L - PAD.kanan} y1={y(min)} y2={y(min)} className="grafik-acuan" />
      <line x1={PAD.kiri} x2={L - PAD.kanan} y1={y(maks)} y2={y(maks)} className="grafik-acuan" />
      <path d={garis} className="grafik-garis" />
      {penanda(data.tertinggi, 'tertinggi')}
      {data.terendah.tanggal !== data.tertinggi.tanggal && penanda(data.terendah, 'terendah')}
      <text x={PAD.kiri} y={T - 4} className="grafik-sumbu">
        {tanggal(data.awal.tanggal)}
      </text>
      <text x={L - PAD.kanan} y={T - 4} textAnchor="end" className="grafik-sumbu">
        {tanggal(data.akhir.tanggal)}
      </text>
    </svg>
  );
}

export function RiwayatKurs({ data }: { data: DataRiwayatKurs }) {
  const d = desimal(data.tertinggi.kurs);
  const naik = data.perubahanPersen > 0;
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Riwayat kurs</span>
        <span className="mono">
          {data.dari} → {data.ke}
        </span>
        <span className="count">{data.data.length} hari kerja</span>
        <span className="end muted small">
          Kurs referensi ECB lewat Frankfurter, bukan JISDOR Bank Indonesia
          {data.dataLama && <span className="status warn"> Data lama</span>}
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          {
            label: 'Perubahan',
            nilai: `${naik ? '+' : ''}${angka(data.perubahanPersen, 2)}`,
            satuan: '%',
            sorot: true,
          },
          {
            label: `Awal (${tanggal(data.awal.tanggal, {})})`,
            nilai: angka(data.awal.kurs, d),
            satuan: data.ke,
          },
          {
            label: `Akhir (${tanggal(data.akhir.tanggal, {})})`,
            nilai: angka(data.akhir.kurs, d),
            satuan: data.ke,
          },
          { label: 'Tertinggi', nilai: angka(data.tertinggi.kurs, d), satuan: data.ke },
          { label: 'Terendah', nilai: angka(data.terendah.kurs, d), satuan: data.ke },
        ]}
      />
      <div className="box grafik-box">
        <Grafik data={data} />
      </div>
    </div>
  );
}
