import { defineConfig, devices } from '@playwright/test';

// Pengujian ini butuh Ollama yang sedang jalan dan internet (BMKG, Frankfurter, data libur),
// jadi hanya dijalankan di mesin lokal, tidak di CI.
export default defineConfig({
  testDir: 'tests',
  timeout: 240_000,
  expect: { timeout: 180_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4310',
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
  },
  webServer: {
    command: 'npm run serve',
    url: 'http://localhost:4310/api/info',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
