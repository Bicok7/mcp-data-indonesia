import { Button } from 'react-aria-components';
import { angka, tanggal } from '../lib/format';
import { TabelData } from './TabelData';
import type { DataCariDataset, DataDataset, RingkasanDataset } from '../types';

const desimal = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 });

type Ambil = ((id: string) => void) | undefined;

function DaftarPilihan({ daftar, onAmbil }: { daftar: RingkasanDataset[]; onAmbil: Ambil }) {
  return (
    <div className="box">
      <table className="table">
        <thead>
          <tr>
            <th>Dataset</th>
            <th>Instansi</th>
            <th>Format</th>
            {onAmbil && (
              <th>
                <span className="visually-hidden">Aksi</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {daftar.map((d) => (
            <tr key={d.id}>
              <td className="wrap">
                <a href={d.halaman} target="_blank" rel="noreferrer">
                  {d.judul}
                </a>
              </td>
              <td className="wrap muted">{d.instansi}</td>
              <td className="muted small">{d.format.join(', ') || '–'}</td>
              {onAmbil && (
                <td>
                  <Button className="btn" aria-label={`Buka ${d.judul}`} onPress={() => onAmbil(d.id)}>
                    Buka
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Dataset({ data, onAmbil }: { data: DataDataset; onAmbil?: Ambil }) {
  const { dataset, tabel } = data;
  // Banyak instansi menyalin judulnya ke kolom penjelasan.
  const penjelasan =
    dataset?.penjelasan?.toLowerCase() === dataset?.judul.toLowerCase() ? null : dataset?.penjelasan;
  return (
    <>
      {data.koreksi && (
        <div className="section">
          <p>
            Tidak ada hasil untuk “{data.kataKunci}”. Menampilkan hasil untuk <strong>{data.koreksi}</strong>.
          </p>
        </div>
      )}
      {dataset && tabel ? (
        <div className="section">
          <h2 className="dataset-judul">{dataset.judul}</h2>
          <p className="dataset-penjelasan">
            {penjelasan ?? 'Instansinya tidak mengisi penjelasan untuk dataset ini.'}
          </p>
          <dl className="dataset-asal">
            <dt>Sumber</dt>
            <dd>{dataset.instansi}</dd>
            <dt>Katalog</dt>
            <dd>
              <a href={dataset.halaman} target="_blank" rel="noreferrer">
                {data.sumber}
              </a>
              {data.urlBerkas && (
                <>
                  {' · '}
                  <a href={data.urlBerkas} target="_blank" rel="noreferrer">
                    berkas asli
                  </a>
                </>
              )}
            </dd>
            {dataset.diperbarui && (
              <>
                <dt>Diperbarui</dt>
                <dd>{tanggal(dataset.diperbarui)}</dd>
              </>
            )}
          </dl>
          {tabel.judulTabel && <p className="muted small">{tabel.judulTabel}</p>}
          {tabel.baris.length ? (
            <TabelData kolom={tabel.kolom} baris={tabel.baris} nama={`Isi ${dataset.judul}`} />
          ) : (
            <p className="muted">Tidak ada baris yang cocok.</p>
          )}
          <p className="muted small">
            {angka(tabel.baris.length)} dari {angka(tabel.jumlahBaris)} baris ditampilkan. Tanda “–” berarti
            kosong di berkas aslinya.
          </p>
          {tabel.catatan.length > 0 && (
            <ul className="dataset-catatan">
              {tabel.catatan.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          {data.ringkasan.length > 0 && (
            <>
              <h3 className="dataset-sub">Ringkasan dari semua baris</h3>
              <div className="box gulir" role="region" aria-label="Ringkasan kolom angka" tabIndex={0}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Kolom</th>
                      <th className="num">Terendah</th>
                      <th className="num">Tertinggi</th>
                      <th className="num">Rata-rata</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ringkasan.map((r) => (
                      <tr key={r.kolom}>
                        <td className="wrap">{r.kolom}</td>
                        <td className="num">
                          {desimal(r.min)}
                          {r.minPada && <div className="muted small">{r.minPada}</div>}
                        </td>
                        <td className="num">
                          {desimal(r.maks)}
                          {r.maksPada && <div className="muted small">{r.maksPada}</div>}
                        </td>
                        <td className="num">{desimal(r.rataRata)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="section">
          <p>
            {data.total === 0
              ? `Tidak ada dataset untuk “${data.kataKunci}” di ${data.sumber}. Coba kata yang lebih umum, atau tanpa nama daerah.`
              : 'Ada hasil di katalog, tapi tidak ada yang cocok dan berkasnya bisa dibuka.'}
          </p>
        </div>
      )}
      {data.gagal.length > 0 && (
        <details className="section">
          <summary>{angka(data.gagal.length)} dataset dicoba tapi tidak bisa dibuka</summary>
          <ul className="dataset-gagal">
            {data.gagal.map((g) => (
              <li key={g.id}>
                {g.judul}: <span className="muted">{g.alasan}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {data.lainnya.length > 0 && (
        <div className="section">
          <div className="section-head">
            <span className="label">{dataset ? 'Dataset lain' : 'Mungkin berkaitan'}</span>
            <span className="count">{angka(data.total)}</span>
          </div>
          <DaftarPilihan daftar={data.lainnya} onAmbil={onAmbil} />
        </div>
      )}
    </>
  );
}

export function CariDataset({ data, onAmbil }: { data: DataCariDataset; onAmbil?: Ambil }) {
  return (
    <div className="section">
      <div className="section-head">
        <span className="label">Dataset untuk “{data.koreksi ?? data.kataKunci}”</span>
        <span className="count">{angka(data.total)}</span>
        <span className="end muted small">{data.sumber}</span>
      </div>
      {data.dataset.length ? (
        <DaftarPilihan daftar={data.dataset} onAmbil={onAmbil} />
      ) : (
        <p className="muted">Tidak ada dataset yang cocok.</p>
      )}
    </div>
  );
}
