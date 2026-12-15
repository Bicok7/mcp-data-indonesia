import { useState, type FormEvent, type RefObject } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { Button, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { Detail } from '../components/Detail';
import { Icon } from '../components/Icon';
import { KpiStrip } from '../components/Kpi';
import { PetunjukModel } from '../components/PetunjukModel';
import { RiwayatTabel } from '../components/RiwayatTabel';
import { useLayarKecil } from '../hooks/usePreferensi';
import { CONTOH, tombolContoh } from '../lib/contoh';
import { angka, durasi } from '../lib/format';
import { MODE_LABEL, PENYEDIA_LABEL, type Jalan, type Mode } from '../lib/riwayat';
import type { InfoServer, Penyedia } from '../types';

function rataRata(nilai: number[]) {
  return nilai.length ? nilai.reduce((a, b) => a + b, 0) / nilai.length : undefined;
}

export function StatusModel({
  info,
  galat,
  penyedia = 'ollama',
}: {
  info: InfoServer | null;
  galat: string | null;
  penyedia?: Penyedia;
}) {
  if (galat) return <span className="status down">Server demo tidak terhubung</span>;
  if (!info) return <span className="status idle">Memeriksa</span>;
  return info.model[penyedia].siap ? (
    <span className="status ok">{PENYEDIA_LABEL[penyedia]} siap</span>
  ) : (
    <span className="status down">Model belum tersedia</span>
  );
}

export function Konsol({
  info,
  galat,
  riwayat,
  terpilih,
  onPilih,
  mode,
  onMode,
  penyedia,
  onPenyedia,
  onTanya,
  onUlang,
  inputRef,
}: {
  info: InfoServer | null;
  galat: string | null;
  riwayat: Jalan[];
  terpilih: number | null;
  onPilih: (id: number) => void;
  mode: Mode;
  onMode: (m: Mode) => void;
  penyedia: Penyedia;
  onPenyedia: (p: Penyedia) => void;
  onTanya: (pertanyaan: string, mode: Mode) => void;
  onUlang: (jalan: Jalan) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const [teks, setTeks] = useState('');
  const kecil = useLayarKecil();
  const jalan = riwayat.find((r) => r.id === terpilih);

  const kirim = (e: FormEvent) => {
    e.preventDefault();
    const t = teks.trim();
    if (!t) return;
    onTanya(t, mode);
    setTeks('');
  };

  const semuaPanggilan = riwayat.flatMap((r) => r.jawaban.flatMap((j) => j.panggilan));
  const msTool = semuaPanggilan.flatMap((c) => (c.hasil ? [c.hasil.ms] : []));
  const msJawab = riwayat.flatMap((r) => r.jawaban.flatMap((j) => (j.ms === undefined ? [] : [j.ms])));
  const rataTool = rataRata(msTool);
  const rataJawab = rataRata(msJawab);

  const daftar = (
    <section className="pane" aria-labelledby="judul-riwayat">
      <div className="pane-head">
        <h2 id="judul-riwayat">Riwayat</h2>
        <span className="count">{riwayat.length}</span>
        <span className="pagebar-end muted small hide-sm">
          <kbd>J</kbd> <kbd>K</kbd> pindah baris
        </span>
      </div>
      <RiwayatTabel riwayat={riwayat} terpilih={terpilih} onPilih={onPilih} />
    </section>
  );

  const detail = (
    <section className="pane" aria-label="Detail pertanyaan">
      <Detail jalan={jalan} onUlang={onUlang} />
    </section>
  );

  return (
    <>
      <header className="pagebar">
        <h1>Konsol</h1>
        <span className="crumb hide-sm">mcp-data-indonesia / tanya data publik Indonesia</span>
        <div className="pagebar-end">
          <StatusModel info={info} galat={galat} penyedia={penyedia} />
        </div>
      </header>

      <form className="toolbar" onSubmit={kirim} role="search" aria-label="Ajukan pertanyaan">
        <label className="ask">
          <Icon name="search" />
          <span className="visually-hidden">Pertanyaan</span>
          <input
            ref={inputRef}
            value={teks}
            onChange={(e) => setTeks(e.target.value)}
            maxLength={500}
            placeholder="Tanya apa saja: gempa, cuaca, harga pangan, kurs, atau topik seperti teknologi dan stunting"
            onKeyDown={(e) => {
              if (e.key === 'Escape') e.currentTarget.blur();
            }}
          />
          <kbd aria-hidden="true">/</kbd>
        </label>
        <ToggleButtonGroup
          className="seg"
          aria-label="Mode"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[mode]}
          onSelectionChange={(s) => {
            const [m] = s;
            if (m) onMode(m as Mode);
          }}
        >
          {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
            <ToggleButton key={m} id={m} className="seg-item">
              {MODE_LABEL[m]}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <ToggleButtonGroup
          className="seg"
          aria-label="Model"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[penyedia]}
          onSelectionChange={(s) => {
            const [p] = s;
            if (p) onPenyedia(p as Penyedia);
          }}
        >
          {(Object.keys(PENYEDIA_LABEL) as Penyedia[]).map((p) => (
            <ToggleButton key={p} id={p} className="seg-item">
              {PENYEDIA_LABEL[p]}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Button type="submit" className="btn btn-primary" isDisabled={!teks.trim()}>
          Tanya
          <Icon name="enter" size={14} />
        </Button>
      </form>

      {info && !info.model[penyedia].siap && (
        <div style={{ margin: '10px 16px 0' }}>
          <PetunjukModel info={info} penyedia={penyedia} />
        </div>
      )}
      {galat && (
        <div className="alert" role="alert" style={{ margin: '10px 16px 0' }}>
          <Icon name="error" />
          <div>
            <strong>Server demo tidak terhubung</strong>
            {galat}
          </div>
        </div>
      )}

      <div className="examples">
        <span className="examples-label">Contoh</span>
        {CONTOH.map((c, i) => (
          <Button
            key={c.label}
            className="chip"
            onPress={() => onTanya(c.pertanyaan, mode)}
            aria-label={`${c.label}: ${c.pertanyaan}`}
          >
            {tombolContoh(i) && <kbd aria-hidden="true">{tombolContoh(i)}</kbd>}
            {c.label}
          </Button>
        ))}
      </div>

      <KpiStrip
        items={[
          { label: 'Model', nilai: <span className="mono">{info?.model[penyedia].nama ?? '-'}</span> },
          { label: 'Tool tersedia', nilai: info ? angka(info.tools.length) : '-' },
          { label: 'Pertanyaan', nilai: angka(riwayat.length) },
          { label: 'Panggilan tool', nilai: angka(semuaPanggilan.length) },
          { label: 'Rata-rata waktu tool', nilai: rataTool === undefined ? '-' : durasi(rataTool) },
          { label: 'Rata-rata waktu jawaban', nilai: rataJawab === undefined ? '-' : durasi(rataJawab) },
        ]}
      />

      <div className="work">
        {kecil ? (
          <div className="stack">
            {daftar}
            {detail}
          </div>
        ) : (
          <Group orientation="horizontal" style={{ height: '100%' }}>
            <Panel defaultSize="44" minSize="28">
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
