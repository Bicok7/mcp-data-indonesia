import { Cell, Column, Row, Table, TableBody, TableHeader, type Selection } from 'react-aria-components';
import { durasi, jamWib } from '../lib/format';
import { MODE_LABEL, durasiJalan, statusJalan, type Jalan } from '../lib/riwayat';
import { StatusJalan } from './Status';

function namaTool(jalan: Jalan) {
  const nama = new Set(jalan.jawaban.flatMap((j) => j.panggilan.map((c) => c.tool)));
  return nama.size ? [...nama].join(', ') : '-';
}

export function RiwayatTabel({
  riwayat,
  terpilih,
  onPilih,
}: {
  riwayat: Jalan[];
  terpilih: number | null;
  onPilih: (id: number) => void;
}) {
  const ubah = (s: Selection) => {
    if (s === 'all') return;
    const [id] = s;
    if (typeof id === 'number') onPilih(id);
  };

  return (
    <Table
      aria-label="Riwayat pertanyaan"
      className="table"
      selectionMode="single"
      selectionBehavior="replace"
      disallowEmptySelection
      selectedKeys={terpilih === null ? [] : [terpilih]}
      onSelectionChange={ubah}
    >
      <TableHeader>
        <Column className="num">#</Column>
        <Column>Waktu</Column>
        <Column isRowHeader>Pertanyaan</Column>
        <Column className="hide-sm">Mode</Column>
        <Column className="hide-sm">Tool</Column>
        <Column>Status</Column>
        <Column className="num">Durasi</Column>
      </TableHeader>
      <TableBody
        items={riwayat}
        renderEmptyState={() => (
          <div className="empty">
            <strong>Belum ada pertanyaan</strong>
            Pilih contoh di atas, atau tekan <kbd>Ctrl</kbd> <kbd>K</kbd>.
          </div>
        )}
      >
        {(r) => {
          const ms = durasiJalan(r);
          return (
            <Row id={r.id} className="clickable">
              <Cell className="num mono muted">{r.id}</Cell>
              <Cell className="mono">{jamWib(r.mulai)}</Cell>
              <Cell className="trunc">
                <span title={r.pertanyaan}>{r.pertanyaan}</span>
              </Cell>
              <Cell className="hide-sm">{MODE_LABEL[r.mode]}</Cell>
              <Cell className="hide-sm mono">{namaTool(r)}</Cell>
              <Cell>
                <StatusJalan status={statusJalan(r)} />
              </Cell>
              <Cell className="num">{ms === undefined ? '-' : durasi(ms)}</Cell>
            </Row>
          );
        }}
      </TableBody>
    </Table>
  );
}
