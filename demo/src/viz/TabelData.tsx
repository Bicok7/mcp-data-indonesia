import { Fragment } from 'react';

type Sel = string | number | null;
type Props = { kolom: string[]; baris: Sel[][]; nama: string };

const PEMISAH = ' › ';
/** Kolom berisi angka yang bukan ukuran, jadi tidak diberi titik ribuan. */
const PENANDA =
  /^(no|nomor|id|kode|tahun|nik|npsn|nip|telp|telepon|rt|rw|pos)\b|(^|[^a-z])(kode|id|tahun|latitude|longitude|lintang|bujur)([^a-z]|$)/i;
const NOMOR = /^(no|nomor|kode)\b/i;
const KOSONG = /^[-–—]?$/;
const ANGKA_TEKS = /^-?\d{1,3}([ .,]\d{3})*([.,]\d+)?%?$|^-?\d+([.,]\d+)?%?$/;

const format = (n: number) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: Math.abs(n) < 1 ? 4 : 2 }).format(n);

/** "nama_kabupaten_kota" dari ekspor basis data menjadi "Nama kabupaten kota". */
const rapikanNama = (s: string) =>
  /^[a-z0-9]+(_[a-z0-9]+)+$/i.test(s) || /^[a-z]/.test(s)
    ? (s[0]!.toUpperCase() + s.slice(1)).replaceAll('_', ' ')
    : s;

type SelKepala = { teks: string; mulai: number; lebar: number; tinggi: number; daun: boolean };

/** Nama "Kelompok › Kolom" menjadi baris-baris kepala tabel dengan sel gabungan. */
export function susunKepala(kolom: string[]): SelKepala[][] {
  const bagian = kolom.map((k) => k.split(PEMISAH));
  const dalam = Math.max(...bagian.map((b) => b.length));
  return Array.from({ length: dalam }, (_, t) => {
    const hasil: SelKepala[] = [];
    for (let k = 0; k < bagian.length; k++) {
      const b = bagian[k]!;
      if (b.length <= t) continue;
      const daun = b.length - 1 === t;
      let lebar = 1;
      const awalan = b.slice(0, t + 1).join(PEMISAH) + PEMISAH;
      while (!daun && kolom[k + lebar]?.startsWith(awalan)) lebar++;
      hasil.push({ teks: rapikanNama(b[t]!), mulai: k, lebar, tinggi: daun ? dalam - t : 1, daun });
      k += lebar - 1;
    }
    return hasil;
  });
}

type Jenis = 'angka' | 'penanda' | 'teks';

function jenisKolom(nama: string, nilai: Sel[]): Jenis {
  const ada = nilai.filter((s) => s !== null && !KOSONG.test(String(s)));
  const angka = ada.filter((s) => typeof s === 'number' || ANGKA_TEKS.test(s as string));
  if (!ada.length || angka.length < ada.length * 0.6) return 'teks';
  const daun = nama.split(PEMISAH).at(-1)!;
  const tahun = ada.every((s) => /^(19|20)\d\d$/.test(String(s)));
  return tahun || PENANDA.test(daun) ? 'penanda' : 'angka';
}

function Isi({ s, jenis }: { s: Sel; jenis: Jenis }) {
  if (s === null || KOSONG.test(String(s))) return <span className="muted">–</span>;
  if (jenis !== 'angka') return <>{String(s)}</>;
  if (typeof s === 'number') return <>{format(s)}</>;
  // Teks "1.234" bisa berarti dua hal, jadi hanya bilangan bulat polos yang diberi titik ribuan.
  return <>{/^-?[1-9]\d{3,14}$/.test(s) ? format(Number(s)) : s}</>;
}

/** Tabel dari berkas instansi: kepala bertingkat, baris bagian, dan baris jumlah. */
export function TabelData({ kolom, baris, nama }: Props) {
  const jenis = kolom.map((k, i) =>
    jenisKolom(
      k,
      baris.map((b) => b[i]!),
    ),
  );
  // Kolom nama baris tetap terlihat saat tabel lebar digeser ke samping.
  const label = jenis.findIndex((j, i) => j === 'teks' && !NOMOR.test(kolom[i]!));
  const kepala = susunKepala(kolom);
  const adaBagian = baris.some((b) => cekBagian(b));

  /** Baris seperti "1. JUMLAH PERPUSTAKAAN" yang hanya membuka bagian baru. */
  function cekBagian(b: Sel[]) {
    return kolom.length > 2 && typeof b[label] === 'string' && b.every((s, i) => i <= label || s === null);
  }
  const kelas = (i: number, s?: Sel) =>
    [
      jenis[i] === 'angka' && 'num',
      i === label && 'nama-baris',
      s !== undefined && jenis[i] === 'teks' && String(s ?? '').length > 40 && 'wrap',
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  const tingkat = (s: Sel) =>
    !adaBagian || typeof s !== 'string'
      ? undefined
      : /^[a-z][.)]\s/.test(s)
        ? 'anak'
        : /^\d+\)/.test(s)
          ? 'cucu'
          : undefined;

  return (
    <div className="box gulir" role="region" aria-label={nama} tabIndex={0}>
      <table className="table tabel-data">
        <thead>
          {kepala.map((b, t) => (
            <tr key={t}>
              {b.map((s) => (
                <th
                  key={s.mulai}
                  colSpan={s.lebar}
                  rowSpan={s.tinggi}
                  scope={s.daun ? 'col' : 'colgroup'}
                  className={s.daun ? kelas(s.mulai) : 'kelompok'}
                >
                  {s.daun ? s.teks : <span>{s.teks}</span>}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {baris.map((b, i) => {
            const jumlah = b.some(
              (s) => typeof s === 'string' && /^(grand )?(total|jumlah)( total)?\b.{0,12}$/i.test(s),
            );
            const bagian = !jumlah && cekBagian(b);
            return (
              <tr key={i} className={bagian ? 'bagian' : jumlah ? 'jumlah' : undefined}>
                {b.map((s, k) => (
                  <td key={k} className={kelas(k, s)} data-tingkat={k === label ? tingkat(s) : undefined}>
                    {s === null && (bagian || NOMOR.test(kolom[k]!)) ? (
                      <Fragment />
                    ) : (
                      <Isi s={s} jenis={jenis[k]!} />
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
