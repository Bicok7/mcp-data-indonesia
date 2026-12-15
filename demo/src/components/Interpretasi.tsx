import { useEffect, useRef, useState } from 'react';
import { Button, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { interpretasikan } from '../lib/api';
import { durasi } from '../lib/format';
import { PENYEDIA_LABEL } from '../lib/riwayat';
import type { InfoServer, Penyedia } from '../types';
import { Icon } from './Icon';
import { PetunjukModel } from './PetunjukModel';
import { Skeleton } from './Status';
import { TeksModel } from './TeksModel';

type Keadaan = {
  status: 'kosong' | 'jalan' | 'selesai' | 'gagal';
  teks: string;
  pesan?: string;
  ms?: number;
  penyedia?: Penyedia;
};

const KOSONG: Keadaan = { status: 'kosong', teks: '' };

/** Penjelasan satu hasil pencarian oleh model. Pasang dengan key nomor hasil supaya isinya tidak tertukar. */
export function Interpretasi({
  nomor,
  info,
  penyedia,
  onPenyedia,
}: {
  nomor: number;
  info: InfoServer | null;
  penyedia: Penyedia;
  onPenyedia: (p: Penyedia) => void;
}) {
  const [k, setK] = useState<Keadaan>(KOSONG);
  // Hasil bisa diganti saat model masih menulis; sisa tulisannya diabaikan.
  const aktif = useRef(true);
  useEffect(() => {
    aktif.current = true;
    return () => {
      aktif.current = false;
    };
  }, []);

  const siap = info?.model[penyedia].siap ?? false;

  const mulai = async () => {
    setK({ status: 'jalan', teks: '', penyedia });
    const ubah = (f: (lama: Keadaan) => Keadaan) => aktif.current && setK(f);
    try {
      await interpretasikan(nomor, penyedia, (p) =>
        ubah((lama) =>
          p.type === 'teks'
            ? { ...lama, teks: lama.teks + p.delta }
            : p.type === 'selesai'
              ? { ...lama, status: 'selesai', ms: p.ms }
              : p.type === 'gagal'
                ? { ...lama, status: 'gagal', pesan: p.pesan }
                : lama,
        ),
      );
    } catch (e) {
      ubah((lama) => ({ ...lama, status: 'gagal', pesan: e instanceof Error ? e.message : String(e) }));
    }
  };

  return (
    <section className="section" aria-labelledby="judul-interpretasi">
      <div className="section-head">
        <h2 className="label" id="judul-interpretasi">
          Interpretasi
        </h2>
        <div className="end aksi-interpretasi">
          <ToggleButtonGroup
            className="seg"
            aria-label="Model untuk interpretasi"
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
          <Button className="btn" onPress={() => void mulai()} isDisabled={!siap || k.status === 'jalan'}>
            {k.status === 'jalan' ? 'Menulis…' : k.status === 'kosong' ? 'Interpretasikan' : 'Ulangi'}
          </Button>
        </div>
      </div>
      {info && !siap && <PetunjukModel info={info} penyedia={penyedia} />}
      <div aria-live="polite" aria-busy={k.status === 'jalan'}>
        {k.status === 'kosong' ? (
          siap && (
            <p className="muted small">
              Model menjelaskan data ini dengan kalimat biasa, memakai angka yang sudah dihitung dari
              tabelnya.
            </p>
          )
        ) : k.status === 'jalan' && !k.teks ? (
          <Skeleton />
        ) : (
          k.teks && <TeksModel teks={k.teks} />
        )}
      </div>
      {k.status === 'gagal' && (
        <div className="alert" role="alert">
          <Icon name="error" />
          <div>{k.pesan}</div>
        </div>
      )}
      {k.status === 'selesai' && k.penyedia && (
        <p className="muted small">
          Ditulis {info?.model[k.penyedia].nama} dalam {durasi(k.ms ?? 0)}. Cocokkan dengan tabelnya sebelum
          dipakai.
        </p>
      )}
    </section>
  );
}
