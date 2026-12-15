/**
 * Claude sebagai pilihan model kedua di demo, lewat Anthropic SDK. Kredensial dicari SDK sendiri
 * (ANTHROPIC_API_KEY, atau profil dari `ant auth login`); tanpa itu, demo tetap jalan dengan Ollama saja.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

export const MODEL_CLAUDE = process.env.ANTHROPIC_MODEL ?? 'claude-opus-5-5';

let klien: Anthropic | null = null;
const ambilKlien = () => (klien ??= new Anthropic());

let siap: Promise<boolean> | null = null;

/** Memastikan kredensial dan modelnya sah lewat Models API, yang tidak memakai token. */
export function claudeSiap(): Promise<boolean> {
  siap ??= (async () => {
    try {
      await ambilKlien().models.retrieve(MODEL_CLAUDE, {}, { timeout: 5000, maxRetries: 0 });
      return true;
    } catch {
      // Dicoba lagi pada permintaan berikutnya, misalnya setelah koneksi pulih.
      siap = null;
      return false;
    }
  })();
  return siap;
}

type Opsi = {
  sistem: string;
  pertanyaan: string;
  tools: Tool[];
  maksLangkah: number;
  teks: (delta: string) => void;
  panggil: (nama: string, argumen: Record<string, unknown>) => Promise<{ teks: string; error: boolean }>;
  signal: AbortSignal;
};

export async function jawabClaude({ sistem, pertanyaan, tools, maksLangkah, teks, panggil, signal }: Opsi) {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: pertanyaan }];
  for (let langkah = 0; langkah < maksLangkah; langkah++) {
    const stream = ambilKlien().beta.messages.stream(
      {
        model: MODEL_CLAUDE,
        max_tokens: 16_000,
        // Jawabannya pendek dan datanya dari tool, jadi tidak perlu berpikir lama.
        output_config: { effort: 'low' },
        // Kalau pengaman model menolak permintaan, API mencobanya sekali lagi dengan model cadangan.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        cache_control: { type: 'ephemeral' },
        system: sistem,
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description ?? '',
          input_schema: t.inputSchema as Anthropic.Beta.BetaTool.InputSchema,
          // Argumen tidak lagi divalidasi API, tapi server MCP memvalidasinya dengan skema yang sama.
          eager_input_streaming: true,
        })),
        messages,
      },
      { signal },
    );
    stream.on('text', teks);
    const pesan = await stream.finalMessage();

    if (pesan.stop_reason === 'refusal') throw new Error('Claude menolak menjawab pertanyaan ini.');
    if (pesan.stop_reason === 'max_tokens')
      throw new Error('Jawaban Claude terpotong karena terlalu panjang.');
    const panggilan = pesan.content.filter((b) => b.type === 'tool_use');
    if (!panggilan.length) return;

    messages.push({ role: 'assistant', content: pesan.content });
    const hasil: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const p of panggilan) {
      const r = await panggil(p.name, p.input as Record<string, unknown>);
      hasil.push({ type: 'tool_result', tool_use_id: p.id, content: r.teks, is_error: r.error });
    }
    messages.push({ role: 'user', content: hasil });
  }
}

/** Pesan error yang bisa langsung ditindaklanjuti pengguna. */
export function pesanClaude(e: unknown): string {
  if (
    e instanceof Anthropic.AuthenticationError ||
    (e instanceof Error &&
      /authentication method|apiKey/i.test(e.message) &&
      !(e instanceof Anthropic.APIError))
  )
    return 'Belum ada kredensial Claude API. Jalankan `ant auth login` atau isi ANTHROPIC_API_KEY, lalu jalankan ulang demo.';
  if (e instanceof Anthropic.RateLimitError)
    return 'Batas pemakaian Claude API tercapai. Coba lagi sebentar lagi.';
  if (e instanceof Anthropic.APIConnectionError) return 'Claude API tidak bisa dihubungi.';
  if (e instanceof Anthropic.APIError) return `Claude API membalas HTTP ${e.status}: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}
