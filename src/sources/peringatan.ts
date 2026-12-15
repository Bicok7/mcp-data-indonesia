import { z } from 'zod';
import { fetchText, SourceError, type FetchLike } from '../http.js';

const URL = 'https://www.bmkg.go.id/alerts/nowcast/id';
export const PERINGATAN_SOURCE = 'BMKG, peringatan dini cuaca (nowcast)';

export const peringatanSchema = z.object({
  judul: z.string(),
  provinsi: z.string().describe('Diambil dari judul, misalnya "Kalimantan Timur"'),
  daerah: z.string().nullable().describe('Kecamatan atau daerah yang disebut BMKG, kalau ada'),
  berlakuHingga: z
    .string()
    .nullable()
    .describe('Seperti ditulis BMKG, misalnya "15 December 2026, 00:10 WITA"'),
  deskripsi: z.string(),
  terbit: z.string().describe('ISO 8601'),
  tautan: z.string(),
});

export type Peringatan = z.infer<typeof peringatanSchema>;

const ENTITAS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

function tag(xml: string, nama: string): string | null {
  const m = xml.match(new RegExp(`<${nama}[^>]*>([\\s\\S]*?)</${nama}>`));
  if (!m) return null;
  return m[1]!
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e: string) => ENTITAS[e]!)
    .replace(/\s+/g, ' ')
    .trim();
}

/** RSS peringatan dini BMKG: satu item per peringatan yang sedang atau akan berlaku. */
export function parsePeringatan(xml: string): Peringatan[] {
  if (!/<rss[\s>]/.test(xml))
    throw new SourceError('Format RSS peringatan dini BMKG berubah.', PERINGATAN_SOURCE, false);
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map((item) => {
    const judul = tag(item, 'title') ?? '';
    const deskripsi = tag(item, 'description') ?? '';
    const terbit = new Date(tag(item, 'pubDate') ?? '');
    return {
      judul,
      provinsi:
        judul
          .split(/\s+di\s+/i)
          .pop()
          ?.trim() ?? '',
      daerah: deskripsi.match(/khususnya di (.+?)\.(\s|$)/)?.[1]?.trim() ?? null,
      berlakuHingga: deskripsi.match(/berlangsung hingga (.+?)\.(\s|$)/)?.[1]?.trim() ?? null,
      deskripsi,
      terbit: Number.isNaN(terbit.getTime()) ? '' : terbit.toISOString(),
      tautan: tag(item, 'link') ?? URL,
    };
  });
}

export async function fetchPeringatan(fetchImpl: FetchLike): Promise<Peringatan[]> {
  return parsePeringatan(await fetchText(fetchImpl, URL, PERINGATAN_SOURCE));
}
