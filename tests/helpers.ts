import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FetchLike } from '../src/http.js';

export function fixture(name: string): unknown {
  return JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8'));
}

/** `text` untuk sumber non-JSON (RSS); selain itu `body` dikirim sebagai JSON. */
export function fixtureText(name: string): string {
  return readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
}

type Route = {
  status?: number;
  body?: unknown;
  text?: string;
  error?: Error;
  headers?: Record<string, string>;
};

/**
 * fetch palsu: URL dicocokkan dengan potongan teks. Setiap route bisa berupa satu jawaban
 * atau antrean jawaban (untuk menguji percobaan ulang). Semua URL yang diminta dicatat.
 */
export function fakeFetch(routes: Record<string, Route | Route[]>) {
  const calls: string[] = [];
  const queues = new Map(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]));

  const impl: FetchLike = async (url) => {
    calls.push(url);
    const key = [...queues.keys()].find((k) => url.includes(k));
    if (!key) throw new Error(`fetch palsu: tidak ada route untuk ${url}`);
    const queue = queues.get(key)!;
    const route = queue.length > 1 ? queue.shift()! : queue[0]!;
    if (route.error) throw route.error;
    if (route.text !== undefined) {
      return new Response(route.text, {
        status: route.status ?? 200,
        headers: { 'content-type': 'application/xml', ...route.headers },
      });
    }
    return new Response(JSON.stringify(route.body ?? {}), {
      status: route.status ?? 200,
      headers: { 'content-type': 'application/json', ...route.headers },
    });
  };
  return { impl, calls };
}

export const networkDown = (): Route => ({ error: new TypeError('fetch failed') });

type DatasetPortal = { name: string; title: string; notes?: string; url: string; format?: string };

/** Tiruan halaman pencarian data.go.id: hasil CKAN di dalam muatan Next.js, dipecah jadi beberapa potongan. */
export function halamanPortal(
  dataset: DatasetPortal[],
  { total = dataset.length, rujukan = {} }: { total?: number; rujukan?: Record<string, string> } = {},
): string {
  const results = dataset.map((d) => ({
    name: d.name,
    title: d.title,
    notes: d.notes ?? '',
    metadata_modified: '2026-08-13T02:40:52',
    organization: { title: 'Instansi Uji' },
    resources: [{ format: d.format ?? 'CSV', url: d.url }],
  }));
  const teks = Object.entries(rujukan)
    .map(([id, isi]) => `${id}:T${Buffer.byteLength(isi).toString(16)},${isi}`)
    .join('');
  const muatan = `${teks}\n5:["$","$L24",null,{"response":{"count":${total},"facets":{},"results":${JSON.stringify(results)}}}]\n`;
  const tengah = Math.floor(muatan.length / 2);
  return [muatan.slice(0, tengah), muatan.slice(tengah)]
    .map((p) => `<script>self.__next_f.push([1,${JSON.stringify(p)}])</script>`)
    .join('');
}
