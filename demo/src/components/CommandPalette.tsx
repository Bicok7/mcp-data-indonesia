import {
  Autocomplete,
  Dialog,
  Header,
  Input,
  Menu,
  MenuItem,
  MenuSection,
  Modal,
  ModalOverlay,
  SearchField,
  useFilter,
  type Key,
} from 'react-aria-components';
import type { ReactNode } from 'react';
import { CONTOH, tombolContoh } from '../lib/contoh';
import { MODE_LABEL, type Mode } from '../lib/riwayat';
import { Icon, type NamaIkon } from './Icon';

export type AksiPalet =
  | { type: 'contoh'; indeks: number }
  | { type: 'mode'; mode: Mode }
  | { type: 'tema' }
  | { type: 'kepadatan' }
  | { type: 'buka'; halaman: 'konsol' | 'tool' | 'data' }
  | { type: 'hapus' };

type Item = { id: string; teks: string; ikon: NamaIkon; kbd?: ReactNode; aksi: AksiPalet };

function Butir({ item }: { item: Item }) {
  return (
    <MenuItem id={item.id} textValue={item.teks} className="palette-item">
      <Icon name={item.ikon} />
      <span>{item.teks}</span>
      {item.kbd}
    </MenuItem>
  );
}

export function CommandPalette({
  terbuka,
  onTerbuka,
  mode,
  tema,
  kepadatan,
  onAksi,
}: {
  terbuka: boolean;
  onTerbuka: (b: boolean) => void;
  mode: Mode;
  tema: 'light' | 'dark';
  kepadatan: 'compact' | 'comfortable';
  onAksi: (a: AksiPalet) => void;
}) {
  const { contains } = useFilter({ sensitivity: 'base' });

  const bagian: { judul: string; item: Item[] }[] = [
    {
      judul: 'Contoh pertanyaan',
      item: CONTOH.map((c, i) => ({
        id: `contoh-${i}`,
        teks: `${c.label}: ${c.pertanyaan}`,
        ikon: 'konsol',
        kbd: tombolContoh(i) ? <kbd>{tombolContoh(i)}</kbd> : undefined,
        aksi: { type: 'contoh', indeks: i },
      })),
    },
    {
      judul: 'Mode',
      item: (Object.keys(MODE_LABEL) as Mode[]).map((m) => ({
        id: `mode-${m}`,
        teks: `Mode: ${MODE_LABEL[m]}${m === mode ? ' (aktif)' : ''}`,
        ikon: 'mcp',
        aksi: { type: 'mode', mode: m },
      })),
    },
    {
      judul: 'Tampilan',
      item: [
        {
          id: 'tema',
          teks: tema === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap',
          ikon: tema === 'dark' ? 'sun' : 'moon',
          aksi: { type: 'tema' },
        },
        {
          id: 'kepadatan',
          teks: kepadatan === 'compact' ? 'Baris lega (40 px)' : 'Baris rapat (32 px)',
          ikon: kepadatan === 'compact' ? 'lega' : 'rapat',
          aksi: { type: 'kepadatan' },
        },
      ],
    },
    {
      judul: 'Navigasi',
      item: [
        { id: 'buka-konsol', teks: 'Buka Konsol', ikon: 'konsol', aksi: { type: 'buka', halaman: 'konsol' } },
        { id: 'buka-tool', teks: 'Buka daftar tool', ikon: 'tool', aksi: { type: 'buka', halaman: 'tool' } },
        {
          id: 'buka-data',
          teks: 'Buka Data: tarik data dan cari langsung',
          ikon: 'data',
          aksi: { type: 'buka', halaman: 'data' },
        },
      ],
    },
    {
      judul: 'Riwayat',
      item: [
        { id: 'hapus', teks: 'Hapus riwayat yang sudah selesai', ikon: 'hapus', aksi: { type: 'hapus' } },
      ],
    },
  ];

  const pilih = (key: Key) => {
    const item = bagian.flatMap((b) => b.item).find((i) => i.id === key);
    if (!item) return;
    onTerbuka(false);
    onAksi(item.aksi);
  };

  return (
    <ModalOverlay className="overlay" isOpen={terbuka} onOpenChange={onTerbuka} isDismissable>
      <Modal className="palette">
        <Dialog aria-label="Palet perintah" style={{ outline: 'none' }}>
          <Autocomplete filter={contains}>
            <SearchField aria-label="Cari perintah" autoFocus className="palette-search">
              <Icon name="search" />
              <Input placeholder="Cari perintah atau pertanyaan contoh" />
              <kbd>Esc</kbd>
            </SearchField>
            <Menu
              className="palette-list"
              onAction={pilih}
              renderEmptyState={() => <p className="palette-empty">Tidak ada perintah yang cocok.</p>}
            >
              {bagian.map((b) => (
                <MenuSection key={b.judul} id={b.judul} className="palette-section">
                  <Header className="palette-section-title">{b.judul}</Header>
                  {b.item.map((item) => (
                    <Butir key={item.id} item={item} />
                  ))}
                </MenuSection>
              ))}
            </Menu>
          </Autocomplete>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
