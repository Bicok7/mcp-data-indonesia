import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from 'react-aria-components';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { Icon } from '../components/Icon';
import { Interpretasi } from '../components/Interpretasi';
import { useLayarKecil } from '../hooks/usePreferensi';
import { cari, ambilStatusData, sinkronkan } from '../lib/api';
import { angka, durasi, waktuWib } from '../lib/format';
import type { DataDataset, HasilCari, InfoServer, LaporanSinkron, Penyedia, StatusData } from '../types';
import { VisualTool } from '../viz';

/** Contoh pencarian langsung. Tanpa model, jadi kalimatnya pendek dan berbentuk kata kunci. */
export const CONTOH_CARI = [
  'teknologi',
  'stunting',
  'produksi padi',
  'umkm bandung',
  'penduduk sleman',
  'cabai jatim',
  'harga beras',
  'cuaca sleman',
  'peringatan cuaca jateng',
  'maghrib surabaya',
  'imsakiyah bandung desember',
  'kurs usd',
  '1 juta rupiah ke yen',
  'pergerakan dolar november',
  'libur mei 2027',
  'hari kerja maret 2027',
  'gempa dirasakan',
  'kecamatan sleman',
];

type Kemajuan = { teks: string; status: 'jalan' | 'selesai' | 'gagal' | 'sebagian' };

function argumenTeks(argumen: Record<string, unknown>) {
  const isi = Object.entries(argumen)
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join(', ');
  return isi ? `{ ${isi} }` : '';
}

function Hasil({
  hasil,
  memuat,
  onAmbil,
  info,
  penyedia,
  onPenyedia,
}: {
  hasil: HasilCari | null;
  memuat: boolean;
  onAmbil: (id: string) => void;
  info: InfoServer | null;
  penyedia: Penyedia;
  onPenyedia: (p: Penyedia) => void;
}) {
  if (memuat)
    return (
      <p className="muted" role="status">
        Mencari… Dataset yang belum ada di lokal sedang ditarik dari sumbernya, biasanya beberapa detik.
      </p>
    );
  if (!hasil)
    return (
      <div className="empty">
        <strong>Cari langsung tanpa model</strong>
        Ketik topik apa saja. Yang belum ada di lokal dicari di data.go.id, ditarik, lalu disimpan, jadi
        pencarian berikutnya langsung muncul.
      </div>
    );
  if (!hasil.tafsiran)
    return (
      <div className="alert alert-warn" role="status">
        <Icon name="warning" />
        <div>{hasil.pesan}</div>
      </div>
    );
  const { tafsiran, hasil: h } = hasil;
  // Tidak ada yang bisa dijelaskan kalau tool-nya gagal atau datasetnya tidak bisa diambil.
  const bisaDijelaskan =
    !h.error &&
    tafsiran.tool !== 'status_data' &&
    !(tafsiran.tool === 'ambil_dataset' && !(h.data as DataDataset).dataset);
  const asal = (h.data as { asal?: string } | null)?.asal;
  return (
    <>
      <div className="section">
        <div className="section-head">
          <span className="label">Dibaca sebagai</span>
          <code className="mono">
            {tafsiran.tool}({argumenTeks(tafsiran.argumen)})
          </code>
          <span className="end small">
            {asal === 'lokal' ? (
              <span className="status ok">Data lokal</span>
            ) : asal === 'sumber' ? (
              <span className="status info">Langsung dari sumber</span>
            ) : (
              <span className="status idle">Selalu langsung dari sumber</span>
            )}
            <span className="muted"> · {durasi(h.ms)}</span>
          </span>
        </div>
        {h.error && (
          <div className="alert" role="alert">
            <Icon name="error" />
            <div>{h.teks}</div>
          </div>
        )}
      </div>
      {bisaDijelaskan && (
        <Interpretasi
          key={hasil.nomor}
          nomor={hasil.nomor}
          info={info}
          penyedia={penyedia}
          onPenyedia={onPenyedia}
        />
      )}
      {!h.error && (
        <VisualTool
          panggilan={{ id: 1, tool: tafsiran.tool, argumen: tafsiran.argumen, hasil: h }}
          onAmbilDataset={onAmbil}
        />
      )}
      {!h.error && tafsiran.tool === 'status_data' && <pre className="log">{h.teks}</pre>}
    </>
  );
}

function PanelData({
  status,
  kemajuan,
  berjalan,
  topik,
  alasan,
  galat,
  onSinkron,
  onAmbil,
}: {
  status: StatusData | null;
  kemajuan: Record<string, Kemajuan>;
  berjalan: boolean;
  /** Topik dataset yang sedang dibuka, untuk ditarik sekaligus. */
  topik: string | null;
  /** Sebab dataset gagal pada penarikan terakhir, yang terbanyak lebih dulu. */
  alasan: [string, number][];
  galat: string | null;
  onSinkron: (opsi: { dataset?: string; lengkap?: boolean }) => void;
  onAmbil: (id: string) => void;
}) {
  // Daftar dari server dipotong di 200 dataset terbaru; jumlah sebenarnya ada di ringkasannya.
  const jumlahDataset = status?.data.find((d) => d.nama === 'dataset')?.jumlah ?? 0;
  return (
    <section className="pane" aria-labelledby="judul-data-lokal">
      <div className="pane-head">
        <h2 id="judul-data-lokal">Data lokal</h2>
        <div className="pane-head-end">
          <Button className="btn btn-primary" onPress={() => onSinkron({})} isDisabled={berjalan}>
            <Icon name="sinkron" size={14} />
            {berjalan ? 'Menarik data…' : 'Tarik data sekarang'}
          </Button>
        </div>
      </div>
      <div className="section">
        <p className="muted small">
          Disimpan di <code>{status?.folder ?? '…'}</code>. Sama dengan menjalankan <code>npm run sync</code>.
          Tool MCP membaca dari sini dulu; kalau belum ada, baru ke sumbernya.
        </p>
        <div className="box">
          <table className="table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Isi</th>
              </tr>
            </thead>
            <tbody>
              {(status?.data ?? []).map((d) => (
                <tr key={d.nama}>
                  <td>
                    {d.ada ? (
                      <span className="status ok">{d.judul}</span>
                    ) : (
                      <span className="status idle">{d.judul}</span>
                    )}
                  </td>
                  <td className="small wrap">
                    {kemajuan[d.nama] ? (
                      <span className={kemajuan[d.nama]!.status === 'gagal' ? 'status down' : ''}>
                        {kemajuan[d.nama]!.teks}
                      </span>
                    ) : (
                      d.keterangan
                    )}
                    {d.diperbarui && <div className="muted">Diperbarui {waktuWib(d.diperbarui)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="aksi-data">
          {topik && (
            <Button className="btn" onPress={() => onSinkron({ dataset: topik })} isDisabled={berjalan}>
              Tarik 50 dataset “{topik}”
            </Button>
          )}
          <Button className="btn" onPress={() => onSinkron({ dataset: 'semua' })} isDisabled={berjalan}>
            Tarik semua topik umum
          </Button>
          <Button className="btn" onPress={() => onSinkron({ lengkap: true })} isDisabled={berjalan}>
            Tarik sholat setahun
          </Button>
          <span className="muted small">
            Topik umum: 52 topik dari penduduk sampai olahraga, 25 dataset per topik. Keduanya bisa puluhan
            menit; jalankan lagi kapan saja untuk melanjutkan.
          </span>
        </div>
        {galat && (
          <div className="alert" role="alert">
            <Icon name="error" />
            <div>{galat}</div>
          </div>
        )}
        {alasan.length > 0 && (
          <details>
            <summary>{angka(alasan.reduce((n, [, j]) => n + j, 0))} dataset tidak bisa ditarik</summary>
            <ul className="dataset-gagal">
              {alasan.map(([sebab, n]) => (
                <li key={sebab}>
                  {angka(n)} karena {sebab}
                </li>
              ))}
            </ul>
          </details>
        )}
        {status && (
          <p className="muted small">
            Selalu diambil langsung karena cepat berubah: {status.selaluLangsung.join(', ')}.
          </p>
        )}
      </div>
      {status && status.dataset.length > 0 && (
        <div className="section">
          <div className="section-head">
            <span className="label">Dataset tersimpan</span>
            <span className="count">{angka(jumlahDataset)}</span>
          </div>
          <div className="box">
            <table className="table">
              <tbody>
                {status.dataset.map((d) => (
                  <tr key={d.id}>
                    <td className="wrap">
                      <Button className="tautan" onPress={() => onAmbil(d.id)}>
                        {d.judul}
                      </Button>
                      <div className="muted small">
                        {d.instansi} · {angka(d.jumlahBaris)} baris
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export function Data({
  info,
  penyedia,
  onPenyedia,
}: {
  info: InfoServer | null;
  penyedia: Penyedia;
  onPenyedia: (p: Penyedia) => void;
}) {
  const kecil = useLayarKecil();
  const [teks, setTeks] = useState('');
  const [hasil, setHasil] = useState<HasilCari | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [status, setStatus] = useState<StatusData | null>(null);
  const [kemajuan, setKemajuan] = useState<Record<string, Kemajuan>>({});
  const [berjalan, setBerjalan] = useState(false);
  const [alasan, setAlasan] = useState<[string, number][]>([]);
  const [galat, setGalat] = useState<string | null>(null);
  // Kalau pencarian baru dimulai sebelum yang lama selesai, hasil yang lama diabaikan.
  const urutan = useRef(0);

  const muatStatus = useCallback(() => {
    ambilStatusData()
      .then((s) => {
        setStatus(s);
        setBerjalan(s.berjalan);
      })
      .catch(() => {});
  }, []);
  useEffect(muatStatus, [muatStatus]);

  const jalankan = async (q: string) => {
    const ini = ++urutan.current;
    setTeks(q);
    setMemuat(true);
    try {
      const baru = await cari(q);
      if (ini !== urutan.current) return;
      setHasil(baru);
      // Dataset baru ikut tersimpan, jadi daftar di kanan perlu dimuat ulang.
      muatStatus();
    } catch (e) {
      if (ini === urutan.current)
        setHasil({ q, tafsiran: null, pesan: e instanceof Error ? e.message : String(e) });
    } finally {
      if (ini === urutan.current) setMemuat(false);
    }
  };

  const ambil = async (id: string) => {
    const ini = ++urutan.current;
    setMemuat(true);
    try {
      const baru = await cari(teks, id);
      if (ini !== urutan.current) return;
      setHasil((lama) => {
        const sebelum = lama?.hasil?.data as DataDataset | undefined;
        const sekarang = baru.hasil?.data as DataDataset | undefined;
        if (lama?.tafsiran?.tool !== 'ambil_dataset' || !sebelum?.lainnya.length || !sekarang) return baru;
        // Daftar pilihan dari pencarian sebelumnya dipertahankan, supaya bisa pindah-pindah dataset.
        const semua = [...(sebelum.dataset ? [sebelum.dataset] : []), ...sebelum.lainnya];
        sekarang.lainnya = semua.filter((d) => d.id !== sekarang.dataset?.id);
        sekarang.total = sebelum.total;
        return baru;
      });
      muatStatus();
    } catch (e) {
      if (ini === urutan.current)
        setHasil({ q: teks, tafsiran: null, pesan: e instanceof Error ? e.message : String(e) });
    } finally {
      if (ini === urutan.current) setMemuat(false);
    }
  };

  const kirim = (e: FormEvent) => {
    e.preventDefault();
    if (teks.trim()) void jalankan(teks.trim());
  };

  const tarik = async (opsi: { dataset?: string; lengkap?: boolean }) => {
    setBerjalan(true);
    setKemajuan({});
    setAlasan([]);
    setGalat(null);
    const ubah = (bagian: string, k: Kemajuan) => setKemajuan((lama) => ({ ...lama, [bagian]: k }));
    try {
      await sinkronkan(opsi, (l: LaporanSinkron) => {
        if (l.jenis === 'mulai')
          ubah(l.bagian, { teks: `Mulai, ${angka(l.total)} request`, status: 'jalan' });
        else if (l.jenis === 'maju')
          ubah(l.bagian, {
            teks: `${angka(l.selesai)}/${angka(l.total)} request${l.gagal ? `, ${l.gagal} gagal` : ''}`,
            status: 'jalan',
          });
        else if (l.jenis === 'jeda')
          ubah(l.bagian, { teks: `Sumber membatasi permintaan, menunggu ${l.detik} detik`, status: 'jalan' });
        else if (l.jenis === 'berhenti') ubah(l.bagian, { teks: l.pesan, status: 'sebagian' });
        else if (l.jenis === 'galat') ubah(l.bagian, { teks: `Gagal: ${l.pesan}`, status: 'gagal' });
        else if (l.jenis === 'selesai') {
          ubah(l.bagian, { teks: `Selesai dalam ${durasi(l.ms)}`, status: 'selesai' });
          if (l.alasan) setAlasan(Object.entries(l.alasan).sort(([, a], [, b]) => b - a));
          muatStatus();
        }
      });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : String(e));
    } finally {
      setBerjalan(false);
      // Teks kemajuan yang sudah selesai diganti ringkasan isi data; yang gagal tetap ditampilkan.
      setKemajuan((lama) =>
        Object.fromEntries(Object.entries(lama).filter(([, k]) => k.status !== 'selesai')),
      );
      muatStatus();
    }
  };

  const kunci = hasil?.tafsiran?.tool === 'ambil_dataset' ? hasil.tafsiran.argumen.kataKunci : undefined;
  const topik =
    typeof kunci === 'string' ? ((hasil?.hasil?.data as DataDataset | null)?.koreksi ?? kunci) : null;

  const kiri = (
    // Bisa digulir, jadi harus bisa difokus dengan keyboard walau isinya tidak punya tombol.
    <section className="pane" aria-label="Hasil pencarian" tabIndex={0}>
      <Hasil
        hasil={hasil}
        memuat={memuat}
        onAmbil={(id) => void ambil(id)}
        info={info}
        penyedia={penyedia}
        onPenyedia={onPenyedia}
      />
    </section>
  );
  const kanan = (
    <PanelData
      status={status}
      kemajuan={kemajuan}
      berjalan={berjalan}
      topik={topik}
      alasan={alasan}
      galat={galat}
      onSinkron={(o) => void tarik(o)}
      onAmbil={(id) => void ambil(id)}
    />
  );

  return (
    <>
      <header className="pagebar">
        <h1>Data</h1>
        <span className="crumb hide-sm">tarik sendiri ke lokal, cari langsung tanpa model</span>
      </header>

      <form className="toolbar" onSubmit={kirim} role="search" aria-label="Cari data">
        <label className="ask">
          <Icon name="search" />
          <span className="visually-hidden">Kata kunci</span>
          <input
            value={teks}
            onChange={(e) => setTeks(e.target.value)}
            maxLength={200}
            placeholder="Ketik apa saja: teknologi, stunting, umkm bandung, cabai jatim, cuaca sleman"
          />
        </label>
        <Button type="submit" className="btn btn-primary" isDisabled={!teks.trim() || memuat}>
          Cari
          <Icon name="enter" size={14} />
        </Button>
      </form>

      <div className="examples">
        <span className="examples-label">Coba</span>
        {CONTOH_CARI.map((c) => (
          <Button key={c} className="chip" onPress={() => void jalankan(c)}>
            {c}
          </Button>
        ))}
      </div>

      <div className="work">
        {kecil ? (
          <div className="stack">
            {kiri}
            {kanan}
          </div>
        ) : (
          <Group orientation="horizontal" style={{ height: '100%' }}>
            <Panel defaultSize="62" minSize="40">
              {kiri}
            </Panel>
            <Separator className="separator" />
            <Panel minSize="28">{kanan}</Panel>
          </Group>
        )}
      </div>
    </>
  );
}
