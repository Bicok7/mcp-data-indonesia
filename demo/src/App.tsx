import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { CommandPalette, type AksiPalet } from './components/CommandPalette';
import { Rail } from './components/Rail';
import { useHalaman, useKepadatan, useTema } from './hooks/usePreferensi';
import { ambilInfo, tanya } from './lib/api';
import { CONTOH } from './lib/contoh';
import { jalanBaru, reducer, type Jalan, type Mode } from './lib/riwayat';
import { Konsol } from './pages/Konsol';
import { Data } from './pages/Data';
import { Tool } from './pages/Tool';
import type { InfoServer, Penyedia } from './types';

function sedangMengetik(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function App() {
  const halaman = useHalaman();
  const [tema, gantiTema] = useTema();
  const [kepadatan, gantiKepadatan] = useKepadatan();
  const [info, setInfo] = useState<InfoServer | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [riwayat, dispatch] = useReducer(reducer, []);
  const [terpilih, setTerpilih] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('mcp');
  const [penyedia, setPenyedia] = useState<Penyedia>('ollama');
  const [palet, setPalet] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nomor = useRef(0);
  // Pertanyaan dijalankan satu per satu supaya model lokal tidak berebut memori.
  const antrean = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    ambilInfo()
      .then(setInfo)
      .catch((e: Error) => setGalat(`${e.message} Jalankan npm start di folder demo.`));
  }, []);

  const jalankan = useCallback((pertanyaan: string, m: Mode, dengan: Penyedia) => {
    const jalan = jalanBaru(++nomor.current, pertanyaan, m, dengan);
    dispatch({ type: 'tambah', jalan });
    setTerpilih(jalan.id);
    if (window.location.hash.startsWith('#/tool') || window.location.hash.startsWith('#/data'))
      window.location.hash = '#/';

    antrean.current = antrean.current.then(async () => {
      for (const [ke, j] of jalan.jawaban.entries()) {
        dispatch({ type: 'mulai', id: jalan.id, ke });
        try {
          await tanya(pertanyaan, j.pakaiMcp, dengan, (p) =>
            dispatch({ type: 'peristiwa', id: jalan.id, ke, p }),
          );
        } catch (e) {
          dispatch({ type: 'gagal', id: jalan.id, ke, pesan: e instanceof Error ? e.message : String(e) });
        }
      }
    });
  }, []);

  const ulang = useCallback((j: Jalan) => jalankan(j.pertanyaan, j.mode, j.penyedia), [jalankan]);

  const pindah = useCallback(
    (arah: 1 | -1) => {
      if (!riwayat.length) return;
      const i = riwayat.findIndex((r) => r.id === terpilih);
      const baru = riwayat[Math.min(riwayat.length - 1, Math.max(0, i + arah))];
      if (baru) setTerpilih(baru.id);
    },
    [riwayat, terpilih],
  );

  const aksiPalet = (a: AksiPalet) => {
    switch (a.type) {
      case 'contoh':
        jalankan(CONTOH[a.indeks]!.pertanyaan, mode, penyedia);
        break;
      case 'mode':
        setMode(a.mode);
        break;
      case 'tema':
        gantiTema();
        break;
      case 'kepadatan':
        gantiKepadatan();
        break;
      case 'buka':
        window.location.hash = a.halaman === 'konsol' ? '#/' : `#/${a.halaman}`;
        break;
      case 'hapus':
        dispatch({ type: 'hapus' });
        setTerpilih(null);
        break;
    }
  };

  useEffect(() => {
    const tekan = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalet((b) => !b);
        return;
      }
      if (palet || e.ctrlKey || e.metaKey || e.altKey || sedangMengetik(e.target)) return;
      if (e.key === '/') {
        e.preventDefault();
        if (halaman !== 'konsol') window.location.hash = '#/';
        requestAnimationFrame(() => inputRef.current?.focus());
      } else if (/^[0-9]$/.test(e.key)) {
        const contoh = CONTOH[(Number(e.key) + 9) % 10];
        if (contoh) jalankan(contoh.pertanyaan, mode, penyedia);
      } else if (halaman === 'konsol' && (e.key === 'j' || e.key === 'k')) {
        pindah(e.key === 'j' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', tekan);
    return () => window.removeEventListener('keydown', tekan);
  }, [palet, halaman, mode, penyedia, jalankan, pindah]);

  return (
    <div className="shell">
      <Rail
        halaman={halaman}
        tema={tema}
        kepadatan={kepadatan}
        onTema={gantiTema}
        onKepadatan={gantiKepadatan}
        onPalet={() => setPalet(true)}
      />
      <main className="main">
        {halaman === 'tool' ? (
          <Tool info={info} galat={galat} onCoba={(p) => jalankan(p, mode, penyedia)} />
        ) : halaman === 'data' ? (
          <Data info={info} penyedia={penyedia} onPenyedia={setPenyedia} />
        ) : (
          <Konsol
            info={info}
            galat={galat}
            riwayat={riwayat}
            terpilih={terpilih}
            onPilih={setTerpilih}
            mode={mode}
            onMode={setMode}
            penyedia={penyedia}
            onPenyedia={setPenyedia}
            onTanya={(p, m) => jalankan(p, m, penyedia)}
            onUlang={ulang}
            inputRef={inputRef}
          />
        )}
      </main>
      <CommandPalette
        terbuka={palet}
        onTerbuka={setPalet}
        mode={mode}
        tema={tema}
        kepadatan={kepadatan}
        onAksi={aksiPalet}
      />
    </div>
  );
}
