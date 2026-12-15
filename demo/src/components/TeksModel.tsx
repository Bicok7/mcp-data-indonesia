import type { ReactNode } from 'react';

/** Markdown secukupnya dari jawaban model: paragraf, daftar, dan **tebal**. Tidak pernah memasang HTML mentah. */
function sebaris(teks: string): ReactNode[] {
  return teks.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g).map((bagian, i) => {
    if (bagian.startsWith('**') && bagian.endsWith('**'))
      return <strong key={i}>{bagian.slice(2, -2)}</strong>;
    const tautan = bagian.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (tautan) {
      return (
        <a key={i} href={tautan[2]} target="_blank" rel="noreferrer">
          {tautan[1]}
        </a>
      );
    }
    return bagian;
  });
}

export function TeksModel({ teks }: { teks: string }) {
  const blok: ReactNode[] = [];
  let daftar: { urut: boolean; isi: string[] } | null = null;

  const tutup = () => {
    if (!daftar) return;
    const isi = daftar.isi.map((t, i) => <li key={i}>{sebaris(t)}</li>);
    blok.push(daftar.urut ? <ol key={blok.length}>{isi}</ol> : <ul key={blok.length}>{isi}</ul>);
    daftar = null;
  };

  for (const baris of teks.split('\n')) {
    const poin = baris.match(/^\s*[-*•]\s+(.*)$/);
    const nomor = baris.match(/^\s*\d+[.)]\s+(.*)$/);
    if (poin || nomor) {
      const urut = Boolean(nomor);
      if (daftar && daftar.urut !== urut) tutup();
      daftar ??= { urut, isi: [] };
      daftar.isi.push((poin ?? nomor)![1]!);
      continue;
    }
    const t = baris.replace(/^#+\s*/, '').trim();
    // Baris kosong di antara butir daftar tidak memutus daftarnya.
    if (!t) continue;
    tutup();
    blok.push(<p key={blok.length}>{sebaris(t)}</p>);
  }
  tutup();
  return <div className="answer">{blok}</div>;
}
