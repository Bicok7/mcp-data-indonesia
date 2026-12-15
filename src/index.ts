#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';
import { PenyimpananLokal } from './store.js';

// stdout dipakai protokol MCP. Log apa pun harus ke stderr, kalau tidak klien akan menerima JSON rusak.
// Data hasil `npm run sync` (lihat src/sync-cli.ts). Kalau foldernya belum ada, semua tool tetap jalan
// dengan mengambil langsung dari sumber.
const server = createServer({ store: new PenyimpananLokal() });
await server.connect(new StdioServerTransport());
console.error('mcp-data-indonesia berjalan lewat stdio');
