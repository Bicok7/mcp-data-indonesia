export type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal; headers?: Record<string, string>; redirect?: 'follow' | 'manual' },
) => Promise<Response>;

/** Kesalahan dari sumber data luar, dengan pesan yang aman ditampilkan ke pengguna. */
export class SourceError extends Error {
  constructor(
    message: string,
    readonly source: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'SourceError';
  }
}

/** HTTP 429: sumber membatasi jumlah permintaan. `tungguMs` dari header Retry-After atau RateLimit-Reset. */
export class RateLimitError extends SourceError {
  constructor(
    source: string,
    readonly tungguMs: number | null,
  ) {
    super(
      `${source} membatasi jumlah permintaan (HTTP 429).` +
        (tungguMs ? ` Coba lagi dalam ${Math.ceil(tungguMs / 1000)} detik.` : ''),
      source,
      false,
    );
    this.name = 'RateLimitError';
  }
}

/** Retry-After dalam detik, atau RateLimit-Reset sebagai detik epoch atau detik dari sekarang. */
function lamaTunggu(res: Response, now = Date.now()): number | null {
  const retryAfter = res.headers.get('retry-after');
  if (retryAfter !== null && Number.isFinite(Number(retryAfter)) && Number(retryAfter) >= 0) {
    return Number(retryAfter) * 1000;
  }
  const reset = Number(res.headers.get('ratelimit-reset') ?? res.headers.get('x-ratelimit-reset'));
  if (!Number.isFinite(reset) || reset <= 0) return null;
  return reset > 1e9 ? Math.max(0, reset * 1000 - now) : reset * 1000;
}

export const USER_AGENT = 'mcp-data-indonesia/0.1';

type RequestOptions = { timeoutMs?: number; retries?: number };

/**
 * Ambil data dengan batas waktu dan satu kali percobaan ulang untuk gangguan sementara
 * (jaringan putus, timeout, HTTP 5xx). Error 4xx tidak diulang karena hasilnya akan sama.
 */
async function request<T>(
  fetchImpl: FetchLike,
  url: string,
  source: string,
  accept: string,
  read: (res: Response) => Promise<T>,
  { timeoutMs = 8000, retries = 1 }: RequestOptions,
): Promise<T> {
  let lastError: SourceError | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: { accept, 'user-agent': USER_AGENT },
      });
      if (res.status >= 500) {
        lastError = new SourceError(`${source} sedang bermasalah (HTTP ${res.status}).`, source, true);
        continue;
      }
      if (res.status === 429) throw new RateLimitError(source, lamaTunggu(res));
      if (!res.ok) {
        throw new SourceError(`${source} menolak permintaan (HTTP ${res.status}).`, source, false);
      }
      try {
        return await read(res);
      } catch {
        throw new SourceError(`${source} mengirim data yang tidak bisa dibaca.`, source, true);
      }
    } catch (e) {
      if (e instanceof SourceError && !e.retryable) throw e;
      if (e instanceof SourceError) {
        lastError = e;
        continue;
      }
      const timeout = e instanceof DOMException && e.name === 'TimeoutError';
      lastError = new SourceError(
        timeout
          ? `${source} tidak menjawab dalam ${timeoutMs / 1000} detik.`
          : `Tidak bisa terhubung ke ${source}.`,
        source,
        true,
      );
    }
  }
  throw lastError!;
}

export function fetchJson(
  fetchImpl: FetchLike,
  url: string,
  source: string,
  options: RequestOptions = {},
): Promise<unknown> {
  return request(fetchImpl, url, source, 'application/json', (res) => res.json(), options);
}

/** Untuk sumber yang mengirim XML atau teks, misalnya RSS peringatan dini BMKG. */
export function fetchText(
  fetchImpl: FetchLike,
  url: string,
  source: string,
  options: RequestOptions = {},
): Promise<string> {
  return request(fetchImpl, url, source, 'application/xml, text/xml, */*', (res) => res.text(), options);
}
