import { useState } from 'react';
import { Button, Cell, Column, Row, Table, TableBody, TableHeader } from 'react-aria-components';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { Skeleton } from '../components/Status';
import { useLayarKecil } from '../hooks/usePreferensi';
import { CONTOH } from '../lib/contoh';
import type { InfoServer, InfoTool } from '../types';
import { StatusModel } from './Konsol';

/** Urutan contoh mengikuti urutan tool di server, jadi contoh ke-i cocok dengan tool ke-i. */
const CONTOH_TOOL: Record<string, number> = {
  gempa_terbaru: 0,
  daftar_gempa: 1,
  kurs: 2,
  libur_nasional: 3,
  hitung_hari_kerja: 4,
  prakiraan_cuaca: 10,
  peringatan_cuaca: 11,
  harga_pangan: 12,
  jadwal_sholat: 14,
  riwayat_kurs: 16,
  cari_wilayah: 17,
};

function DetailTool({ tool, onCoba }: { tool: InfoTool; onCoba: (pertanyaan: string) => void }) {
  const contoh = CONTOH[CONTOH_TOOL[tool.name] ?? -1];
  return (
    <div>
      <div className="detail-head">
        <h2>{tool.title}</h2>
        <div className="meta">
          <code>{tool.name}</code>
          <span>{tool.argumen.length} argumen</span>
        </div>
      </div>
      <section className="section" aria-label="Keterangan">
        <span className="label">Keterangan untuk model</span>
        <p className="answer">{tool.description}</p>
      </section>
      <section className="section" aria-label="Argumen">
        <span className="label">Argumen</span>
        {tool.argumen.length ? (
          <div className="box">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Nama</th>
                  <th scope="col">Tipe</th>
                  <th scope="col">Wajib</th>
                  <th scope="col">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {tool.argumen.map((a) => (
                  <tr key={a.nama}>
                    <td className="mono">{a.nama}</td>
                    <td className="mono muted">{a.tipe}</td>
                    <td>
                      {a.wajib ? (
                        <span className="status info">Wajib</span>
                      ) : (
                        <span className="status idle">Opsional</span>
                      )}
                    </td>
                    <td className="wrap">{a.keterangan || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Tool ini tidak butuh argumen.</p>
        )}
      </section>
      {contoh && (
        <section className="section" aria-label="Contoh pertanyaan">
          <span className="label">Contoh pertanyaan</span>
          <p>{contoh.pertanyaan}</p>
          <div>
            <Button className="btn" onPress={() => onCoba(contoh.pertanyaan)}>
              Coba di Konsol
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

export function Tool({
  info,
  galat,
  onCoba,
}: {
  info: InfoServer | null;
  galat: string | null;
  onCoba: (pertanyaan: string) => void;
}) {
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const kecil = useLayarKecil();
  const tools = info?.tools ?? [];
  const aktif = tools.find((t) => t.name === terpilih) ?? tools[0];

  const daftar = (
    <section className="pane" aria-labelledby="judul-tool">
      <div className="pane-head">
        <h2 id="judul-tool">Tool</h2>
        <span className="count">{tools.length}</span>
      </div>
      {info ? (
        <Table
          aria-label="Daftar tool"
          className="table"
          selectionMode="single"
          selectionBehavior="replace"
          disallowEmptySelection
          selectedKeys={aktif ? [aktif.name] : []}
          onSelectionChange={(s) => {
            if (s === 'all') return;
            const [k] = s;
            if (typeof k === 'string') setTerpilih(k);
          }}
        >
          <TableHeader>
            <Column isRowHeader>Nama</Column>
            <Column>Judul</Column>
            <Column className="num">Argumen</Column>
          </TableHeader>
          <TableBody items={tools}>
            {(t) => (
              <Row id={t.name} className="clickable">
                <Cell className="mono">{t.name}</Cell>
                <Cell className="trunc">{t.title}</Cell>
                <Cell className="num">{t.argumen.length}</Cell>
              </Row>
            )}
          </TableBody>
        </Table>
      ) : (
        <div style={{ padding: 16 }}>{galat ? <p className="muted">{galat}</p> : <Skeleton baris={5} />}</div>
      )}
    </section>
  );

  const detail = (
    <section className="pane" aria-label="Detail tool">
      {aktif ? (
        <DetailTool tool={aktif} onCoba={onCoba} />
      ) : (
        <div className="empty">
          <strong>Daftar tool belum dimuat</strong>
          Tool dibaca langsung dari server MCP lewat tools/list.
        </div>
      )}
    </section>
  );

  return (
    <>
      <header className="pagebar">
        <h1>Tool</h1>
        <span className="crumb hide-sm">dibaca dari server MCP lewat tools/list</span>
        <div className="pagebar-end">
          <StatusModel info={info} galat={galat} />
        </div>
      </header>
      <div className="work">
        {kecil ? (
          <div className="stack">
            {daftar}
            {detail}
          </div>
        ) : (
          <Group orientation="horizontal" style={{ height: '100%' }}>
            <Panel defaultSize="40" minSize="28">
              {daftar}
            </Panel>
            <Separator className="separator" />
            <Panel minSize="32">{detail}</Panel>
          </Group>
        )}
      </div>
    </>
  );
}
