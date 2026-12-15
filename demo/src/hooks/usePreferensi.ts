import { useCallback, useEffect, useState } from 'react';

export type Tema = 'light' | 'dark';
export type Kepadatan = 'compact' | 'comfortable';

function simpan(kunci: string, nilai: string) {
  try {
    localStorage.setItem(kunci, nilai);
  } catch {
    // Tanpa penyimpanan, pilihan berlaku sampai halaman ditutup.
  }
}

function temaSistem(): Tema {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Tema mengikuti sistem sampai dipilih sendiri; pilihan awal sudah dipasang skrip di index.html. */
export function useTema(): [Tema, () => void] {
  const [tema, setTema] = useState<Tema>(
    () => (document.documentElement.dataset.theme as Tema) ?? temaSistem(),
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const ubah = () => {
      if (!document.documentElement.dataset.theme) setTema(temaSistem());
    };
    media.addEventListener('change', ubah);
    return () => media.removeEventListener('change', ubah);
  }, []);

  const ganti = useCallback(() => {
    setTema((kini) => {
      const baru: Tema = kini === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = baru;
      simpan('mcp-demo:tema', baru);
      return baru;
    });
  }, []);

  return [tema, ganti];
}

export function useKepadatan(): [Kepadatan, () => void] {
  const [kepadatan, setKepadatan] = useState<Kepadatan>(() =>
    document.documentElement.dataset.density === 'comfortable' ? 'comfortable' : 'compact',
  );

  const ganti = useCallback(() => {
    setKepadatan((kini) => {
      const baru: Kepadatan = kini === 'compact' ? 'comfortable' : 'compact';
      document.documentElement.dataset.density = baru;
      simpan('mcp-demo:kepadatan', baru);
      return baru;
    });
  }, []);

  return [kepadatan, ganti];
}

export function useSekarang(intervalMs = 5000): number {
  const [sekarang, setSekarang] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setSekarang(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return sekarang;
}

export function useLayarKecil(): boolean {
  const query = '(max-width: 900px)';
  const [kecil, setKecil] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const ubah = () => setKecil(media.matches);
    media.addEventListener('change', ubah);
    return () => media.removeEventListener('change', ubah);
  }, []);
  return kecil;
}

export type Halaman = 'konsol' | 'tool' | 'data';

export function useHalaman(): Halaman {
  const baca = (): Halaman =>
    window.location.hash.startsWith('#/tool')
      ? 'tool'
      : window.location.hash.startsWith('#/data')
        ? 'data'
        : 'konsol';
  const [halaman, setHalaman] = useState(baca);
  useEffect(() => {
    const ubah = () => setHalaman(baca());
    window.addEventListener('hashchange', ubah);
    return () => window.removeEventListener('hashchange', ubah);
  }, []);
  return halaman;
}
