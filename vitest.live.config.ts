import { defineConfig } from 'vitest/config';

// Test ke sumber data sungguhan. Tidak ikut `npm test` karena bergantung internet dan kondisi BMKG.
export default defineConfig({
  test: { include: ['tests/live/**/*.test.ts'], testTimeout: 30_000 },
});
