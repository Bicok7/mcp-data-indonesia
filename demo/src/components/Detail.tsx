import { Button, Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { durasi, jamWib } from '../lib/format';
import {
  MODE_LABEL,
  PENYEDIA_LABEL,
  durasiJalan,
  statusJalan,
  type Jalan,
  type Jawaban,
} from '../lib/riwayat';
import { VisualTool } from '../viz';
import { Icon } from './Icon';
import { Skeleton, StatusJalan } from './Status';
import { TeksModel } from './TeksModel';

function argumenTeks(argumen: Record<string, unknown>) {
  const isi = Object.entries(argumen)
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join(', ');
  return isi ? `{ ${isi} }` : '';
}

function Langkah({ jawaban }: { jawaban: Jawaban }) {
  if (!jawaban.pakaiMcp) return null;
  if (!jawaban.panggilan.length) {
    return jawaban.status === 'selesai' ? (
      <p className="muted small">Model menjawab tanpa memanggil tool.</p>
    ) : jawaban.status === 'jalan' ? (
      <p className="muted small">Model memilih tool…</p>
    ) : null;
  }
  return (
    <ul
      className="calls"
      aria-label="Tool yang dipanggil"
      style={{ margin: 0, padding: 0, listStyle: 'none' }}
    >
      {jawaban.panggilan.map((c) => (
        <li key={c.id} className="call">
          <Icon name="mcp" size={14} />
          <code>
            {c.tool}({argumenTeks(c.argumen)})
          </code>
          {c.hasil ? (
            c.hasil.error ? (
              <span className="status down">Error</span>
            ) : (
              <span className="status ok">{durasi(c.hasil.ms)}</span>
            )
          ) : (
            <span className="status info">Memanggil</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function IsiJawaban({ jawaban, onUlang }: { jawaban: Jawaban; onUlang: () => void }) {
  if (jawaban.status === 'gagal') {
    return (
      <div className="alert" role="alert">
        <Icon name="error" />
        <div>
          <strong>Jawaban gagal dibuat</strong>
          {jawaban.pesan}
        </div>
        <Button className="btn" onPress={onUlang}>
          Coba lagi
        </Button>
      </div>
    );
  }
  if (!jawaban.teks)
    return jawaban.status === 'selesai' ? (
      <p className="muted">Model tidak menulis jawaban.</p>
    ) : (
      <Skeleton />
    );
  return <TeksModel teks={jawaban.teks} />;
}

function BlokJawaban({ jawaban, judul, onUlang }: { jawaban: Jawaban; judul: string; onUlang: () => void }) {
  return (
    <section className="section" aria-label={judul}>
      <div className="section-head">
        <span className="label">{judul}</span>
        <span className="end">
          {jawaban.ms !== undefined ? (
            <span className="muted small num">{durasi(jawaban.ms)}</span>
          ) : (
            <StatusJalan status={jawaban.status} />
          )}
        </span>
      </div>
      <Langkah jawaban={jawaban} />
      <IsiJawaban jawaban={jawaban} onUlang={onUlang} />
    </section>
  );
}

function Log({ jalan }: { jalan: Jalan }) {
  const semua = jalan.jawaban.flatMap((j) => j.panggilan);
  if (!semua.length) return <p className="empty">Belum ada tool yang dipanggil di pertanyaan ini.</p>;
  return (
    <>
      {semua.map((c) => (
        <section key={c.id} className="section" aria-label={`Panggilan ${c.id}`}>
          <div className="section-head">
            <span className="mono muted">#{c.id}</span>
            <code>{c.tool}</code>
            {c.hasil && (
              <span className="end muted small num">
                {c.hasil.error ? 'error' : 'ok'} · {durasi(c.hasil.ms)}
              </span>
            )}
          </div>
          <span className="label">Argumen</span>
          <pre className="log">{JSON.stringify(c.argumen, null, 2)}</pre>
          {c.hasil && (
            <>
              <span className="label">Teks untuk model</span>
              <pre className="log">{c.hasil.teks}</pre>
              {c.hasil.data !== null && (
                <>
                  <span className="label">structuredContent</span>
                  <pre className="log">{JSON.stringify(c.hasil.data, null, 2)}</pre>
                </>
              )}
            </>
          )}
        </section>
      ))}
    </>
  );
}

export function Detail({ jalan, onUlang }: { jalan: Jalan | undefined; onUlang: (jalan: Jalan) => void }) {
  if (!jalan) {
    return (
      <div className="empty">
        <strong>Belum ada yang dipilih</strong>
        Pilih baris di riwayat, atau ajukan pertanyaan baru.
      </div>
    );
  }
  const mcp = jalan.jawaban.find((j) => j.pakaiMcp);
  const tanpa = jalan.jawaban.find((j) => !j.pakaiMcp);
  const jumlahPanggilan = jalan.jawaban.reduce((s, j) => s + j.panggilan.length, 0);
  const total = durasiJalan(jalan);
  const ulang = () => onUlang(jalan);

  return (
    <div>
      <div className="detail-head">
        <h2>{jalan.pertanyaan}</h2>
        <div className="meta">
          <span className="mono">#{jalan.id}</span>
          <span>{MODE_LABEL[jalan.mode]}</span>
          <span>{PENYEDIA_LABEL[jalan.penyedia]}</span>
          <span className="mono">{jamWib(jalan.mulai)} WIB</span>
          {total !== undefined && <span className="num">{durasi(total)}</span>}
          <StatusJalan status={statusJalan(jalan)} />
        </div>
      </div>
      <Tabs>
        <TabList className="tabs-list" aria-label="Isi detail">
          <Tab id="hasil" className="tab">
            Hasil
          </Tab>
          <Tab id="log" className="tab">
            Log <span className="count">{jumlahPanggilan}</span>
          </Tab>
        </TabList>
        <TabPanel id="hasil">
          {jalan.mode === 'bandingkan' && tanpa && mcp ? (
            <div className="compare">
              <BlokJawaban jawaban={tanpa} judul="Tanpa MCP" onUlang={ulang} />
              <BlokJawaban jawaban={mcp} judul="Dengan MCP" onUlang={ulang} />
            </div>
          ) : (
            jalan.jawaban[0] && (
              <BlokJawaban
                jawaban={jalan.jawaban[0]}
                judul={jalan.mode === 'mcp' ? 'Jawaban, dengan MCP' : 'Jawaban, tanpa MCP'}
                onUlang={ulang}
              />
            )
          )}
          {mcp?.panggilan.map((c) => (
            <VisualTool key={c.id} panggilan={c} />
          ))}
        </TabPanel>
        <TabPanel id="log">
          <Log jalan={jalan} />
        </TabPanel>
      </Tabs>
    </div>
  );
}
