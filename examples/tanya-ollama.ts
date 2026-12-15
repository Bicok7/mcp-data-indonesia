/**
 * Contoh host MCP paling sederhana: model lokal di Ollama memilih sendiri tool mana yang dipanggil.
 *
 *   npm run contoh -- "Ada gempa di Aceh minggu ini?"
 *
 * Butuh Ollama aktif dengan model yang mendukung tool calling (bawaan: qwen2.5:7b).
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

const OLLAMA = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL ?? 'qwen2.5:7b';
const question = process.argv.slice(2).join(' ');
if (!question) {
  console.error('Pakai: npm run contoh -- "pertanyaan"');
  process.exit(1);
}

type Message = {
  role: string;
  content: string;
  tool_calls?: { function: { name: string; arguments: Record<string, unknown> } }[];
};

const client = new Client({ name: 'contoh-ollama', version: '0' });
await client.connect(
  new StdioClientTransport({ command: process.execPath, args: ['dist/index.js'], stderr: 'ignore' }),
);

const { tools } = await client.listTools();
const ollamaTools = tools.map((t) => ({
  type: 'function',
  function: { name: t.name, description: t.description, parameters: t.inputSchema },
}));

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const messages: Message[] = [
  {
    role: 'system',
    content: `Kamu asisten berbahasa Indonesia. Hari ini ${today}. Gunakan tool untuk data gempa, kurs, dan hari libur; jangan menebak angka. Jawab singkat dan sebutkan sumbernya.`,
  },
  { role: 'user', content: question },
];

console.log(`Pertanyaan: ${question}\n`);

for (let step = 0; step < 5; step++) {
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      messages,
      tools: ollamaTools,
      stream: false,
      options: { temperature: 0, num_ctx: 16_384 },
    }),
  });
  if (!res.ok) throw new Error(`Ollama membalas HTTP ${res.status}`);
  const { message } = (await res.json()) as { message: Message };
  messages.push(message);

  if (!message.tool_calls?.length) {
    console.log(`Jawaban model:\n${message.content}`);
    break;
  }

  for (const callInfo of message.tool_calls) {
    const { name, arguments: args } = callInfo.function;
    console.log(`> model memanggil ${name}(${JSON.stringify(args)})`);
    const result = (await client.callTool({ name, arguments: args })) as CallToolResult;
    const text = result.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
    console.log(
      `  ${result.isError ? 'error' : 'hasil'}: ${text.split('\n')[0]}${text.includes('\n') ? ' …' : ''}\n`,
    );
    messages.push({ role: 'tool', content: text });
  }
}

await client.close();
