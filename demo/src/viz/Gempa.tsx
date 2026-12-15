import { useState } from 'react';
import { Button, Disclosure, DisclosurePanel } from 'react-aria-components';
import { Icon } from '../components/Icon';
import { KpiStrip } from '../components/Kpi';
import { useSekarang } from '../hooks/usePreferensi';
import { angka, waktuWib, yangLalu } from '../lib/format';
import type { DataGempa, Gempa } from '../types';
import { INDONESIA, Peta, sekitar } from './Peta';

function koordinat(g: Gempa) {
  const lat = `${angka(Math.abs(g.lintang), 2)}° ${g.lintang < 0 ? 'LS' : 'LU'}`;
  return `${lat} ${angka(g.bujur, 2)}° BT`;
}

function Tsunami({ potensi }: { potensi: string | null }) {
  if (!potensi) return null;
  const tidak = /tidak/i.test(potensi);
  return tidak ? (
    <span className="status ok">Tidak berpotensi tsunami</span>
  ) : (
    <span className="pill pill-danger">
      <Icon name="warning" size={14} />
      {potensi}
    </span>
  );
}

function Kesegaran({ data }: { data: DataGempa }) {
  const sekarang = useSekarang();
  return (
    <span className="muted small">
      {data.sumber} · diambil {yangLalu(data.diambilPada, sekarang)}
      {data.dataLama && <span className="status warn"> Data lama</span>}
    </span>
  );
}

export function GempaTerbaru({ data }: { data: DataGempa }) {
  const g = data.gempa[0];
  if (!g) return <p className="muted">BMKG tidak mengirim data gempa.</p>;
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Gempa terbaru</span>
        <Tsunami potensi={g.potensiTsunami} />
        <span className="end">
          <Kesegaran data={data} />
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          { label: 'Magnitudo', nilai: angka(g.magnitudo, 1), satuan: 'M', sorot: true },
          { label: 'Kedalaman', nilai: angka(g.kedalamanKm), satuan: 'km' },
          { label: 'Waktu', nilai: <span className="mono">{waktuWib(g.waktu, true)}</span> },
          { label: 'Koordinat', nilai: <span className="mono">{koordinat(g)}</span> },
        ]}
      />
      <p>
        <strong>{g.wilayah}</strong>
        {g.dirasakan && <span className="muted"> · Dirasakan: {g.dirasakan}</span>}
      </p>
      <Peta
        batas={sekitar(g.lintang, g.bujur)}
        penanda={[{ lintang: g.lintang, bujur: g.bujur, ukuran: 18, judul: g.wilayah }]}
        label={`Peta lokasi gempa: ${g.wilayah}`}
      />
      {g.peta && (
        <Disclosure>
          <Button slot="trigger" className="disclosure-btn">
            <Icon name="buka" size={14} />
            Peta guncangan dari BMKG
          </Button>
          <DisclosurePanel>
            <img className="shakemap" src={g.peta} alt={`Peta guncangan BMKG untuk gempa ${g.wilayah}`} />
          </DisclosurePanel>
        </Disclosure>
      )}
    </div>
  );
}

type Kolom = 'waktu' | 'magnitudo' | 'kedalamanKm';

export function DaftarGempa({ data }: { data: DataGempa }) {
  const [aktif, setAktif] = useState<number | null>(null);
  const [urut, setUrut] = useState<{ kolom: Kolom; naik: boolean }>({ kolom: 'waktu', naik: false });
  const dirasakan = data.gempa.some((g) => g.dirasakan);

  const baris = data.gempa
    .map((g, i) => ({ g, no: i + 1 }))
    .sort((a, b) => {
      const va = urut.kolom === 'waktu' ? Date.parse(a.g.waktu) : a.g[urut.kolom];
      const vb = urut.kolom === 'waktu' ? Date.parse(b.g.waktu) : b.g[urut.kolom];
      return urut.naik ? va - vb : vb - va;
    });

  const Kepala = ({ kolom, children, num }: { kolom: Kolom; children: string; num?: boolean }) => {
    const ini = urut.kolom === kolom;
    return (
      <th
        className={num ? 'num' : undefined}
        aria-sort={ini ? (urut.naik ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          className="sort-btn"
          data-active={ini}
          onClick={() => setUrut({ kolom, naik: ini ? !urut.naik : false })}
        >
          {children}
          <Icon name={ini ? (urut.naik ? 'naik' : 'turun') : 'urut'} size={13} />
        </button>
      </th>
    );
  };

  if (!data.gempa.length)
    return <p className="section muted">Tidak ada gempa yang cocok di data terakhir BMKG.</p>;
  const terbesar = Math.max(...data.gempa.map((g) => g.magnitudo));

  return (
    <div className="section">
      <div className="section-head">
        <span className="label">{dirasakan ? 'Gempa dirasakan' : 'Gempa M5+'}</span>
        <span className="count">{data.gempa.length}</span>
        <span className="end">
          <Kesegaran data={data} />
        </span>
      </div>
      <KpiStrip
        kotak
        items={[
          { label: 'Jumlah gempa', nilai: data.gempa.length },
          { label: 'Magnitudo terbesar', nilai: angka(terbesar, 1), satuan: 'M', sorot: true },
          {
            label: 'Paling dangkal',
            nilai: angka(Math.min(...data.gempa.map((g) => g.kedalamanKm))),
            satuan: 'km',
          },
        ]}
      />
      <Peta
        batas={INDONESIA}
        penanda={data.gempa.map((g, i) => ({
          lintang: g.lintang,
          bujur: g.bujur,
          label: String(i + 1),
          ukuran: 22,
          aktif: aktif === i,
          judul: `${i + 1}. M${angka(g.magnitudo, 1)} ${g.wilayah}`,
        }))}
        label={`Peta ${data.gempa.length} gempa di Indonesia`}
      />
      <div className="box">
        <table className="table">
          <thead>
            <tr>
              <th className="num">#</th>
              <Kepala kolom="waktu">Waktu (WIB)</Kepala>
              <th>Wilayah</th>
              <Kepala kolom="magnitudo" num>
                M
              </Kepala>
              <Kepala kolom="kedalamanKm" num>
                Kedalaman
              </Kepala>
              {dirasakan && <th>Dirasakan</th>}
            </tr>
          </thead>
          <tbody>
            {baris.map(({ g, no }) => (
              <tr
                key={no}
                aria-selected={aktif === no - 1}
                onMouseEnter={() => setAktif(no - 1)}
                onMouseLeave={() => setAktif(null)}
              >
                <td className="num mono">{no}</td>
                <td className="mono">{waktuWib(g.waktu).replace(' WIB', '')}</td>
                <td className="trunc" title={g.wilayah}>
                  {g.wilayah}
                </td>
                <td className="num">
                  <span className="bar" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, (g.magnitudo / 8) * 100)}%` }} />
                  </span>
                  <strong>{angka(g.magnitudo, 1)}</strong>
                </td>
                <td className="num">{angka(g.kedalamanKm)} km</td>
                {dirasakan && (
                  <td className="trunc" title={g.dirasakan ?? ''}>
                    {g.dirasakan ?? '–'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
