import type { Quake } from './sources/bmkg.js';

const idNumber = (digits: number) =>
  new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: digits });

export function formatNumber(value: number, digits = 2): string {
  return idNumber(digits).format(value);
}

export function formatQuake(q: Quake): string {
  const lines = [
    `M${formatNumber(q.magnitudo, 1)}, kedalaman ${formatNumber(q.kedalamanKm, 0)} km, ${q.waktuWib}`,
    `Lokasi: ${q.wilayah} (${formatNumber(Math.abs(q.lintang))}° ${q.lintang >= 0 ? 'LU' : 'LS'}, ${formatNumber(q.bujur)}° BT)`,
  ];
  if (q.potensiTsunami) lines.push(`Potensi: ${q.potensiTsunami}`);
  if (q.dirasakan) lines.push(`Dirasakan: ${q.dirasakan}`);
  if (q.peta) lines.push(`Peta guncangan: ${q.peta}`);
  return lines.join('\n');
}

function formatFetchedAt(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function staleNote(stale: boolean, fetchedAt: Date, reason?: string): string {
  return stale
    ? `\n\nPERHATIAN: ${reason ?? 'Sumber sedang tidak bisa dihubungi.'} Ini data terakhir yang berhasil diambil pada ${formatFetchedAt(fetchedAt)} WIB, bisa jadi sudah tidak terbaru.`
    : '';
}
