import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const FOLDER = resolve(import.meta.dirname, '../../docs/screenshots');
const AMBIL = process.env.SCREENSHOTS === '1';
if (AMBIL) mkdirSync(FOLDER, { recursive: true });

async function pasangTema(page: Page, tema: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('mcp-demo:tema', t), tema);
}

type HalamanAxe = ConstructorParameters<typeof AxeBuilder>[0]['page'];

async function periksa(page: Page) {
  // @axe-core/playwright membawa playwright-core versinya sendiri; objeknya sama, hanya tipenya beda versi.
  const hasil = await new AxeBuilder({ page: page as unknown as HalamanAxe }).analyze();
  expect(
    hasil.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
  const lebar = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(lebar).toBeLessThanOrEqual(0);
}

async function foto(page: Page, nama: string) {
  if (AMBIL) await page.screenshot({ path: resolve(FOLDER, `${nama}.png`) });
}

/** Tunggu baris riwayat teratas selesai, lalu biarkan peta dan font termuat. */
async function tungguSelesai(page: Page) {
  const baris = page.getByRole('row').nth(1);
  await expect(baris.getByText(/Selesai|Gagal/)).toBeVisible();
  await expect(baris.getByText('Selesai')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.mouse.move(0, 0);
}

// Sepuluh contoh pertama dijalankan lewat tombol angka, sisanya lewat klik pada chip-nya.
const CONTOH: { tombol?: string; label?: string; nama: string; tool: string }[] = [
  { tombol: '1', nama: '01-gempa-terbaru', tool: 'gempa_terbaru' },
  { tombol: '2', nama: '02-gempa-dirasakan', tool: 'daftar_gempa' },
  { tombol: '3', nama: '03-kurs', tool: 'kurs' },
  { tombol: '4', nama: '04-libur-desember', tool: 'libur_nasional' },
  { tombol: '5', nama: '05-hari-kerja', tool: 'hitung_hari_kerja' },
  { tombol: '6', nama: '11-gempa-m5', tool: 'daftar_gempa' },
  { tombol: '7', nama: '12-kurs-2020', tool: 'kurs' },
  { tombol: '8', nama: '13-libur-2027', tool: 'libur_nasional' },
  { tombol: '9', nama: '14-hari-kerja-mei', tool: 'hitung_hari_kerja' },
  { tombol: '0', nama: '15-rupiah-yen', tool: 'kurs' },
  { label: 'Cuaca Bandung', nama: '16-cuaca-bandung', tool: 'prakiraan_cuaca' },
  { label: 'Peringatan cuaca', nama: '17-peringatan-cuaca', tool: 'peringatan_cuaca' },
  { label: 'Harga cabai', nama: '18-harga-cabai', tool: 'harga_pangan' },
  { label: 'Pangan Jatim', nama: '19-pangan-jatim', tool: 'harga_pangan' },
  { label: 'Maghrib Surabaya', nama: '20-maghrib-surabaya', tool: 'jadwal_sholat' },
  { label: 'Imsakiyah sebulan', nama: '21-imsakiyah', tool: 'jadwal_sholat' },
  { label: 'Dolar November', nama: '22-dolar-november', tool: 'riwayat_kurs' },
  { label: 'Kode wilayah', nama: '23-kode-wilayah', tool: 'cari_wilayah' },
];

for (const tema of ['light', 'dark'] as const) {
  test(`kosong, ${tema}`, async ({ page }) => {
    await pasangTema(page, tema);
    await page.goto('/');
    await expect(page.getByText('Ollama siap')).toBeVisible();
    await periksa(page);
  });
}

for (const c of CONTOH) {
  test(`contoh ${c.tombol ?? c.label}: ${c.tool}`, async ({ page }) => {
    await pasangTema(page, 'light');
    await page.goto('/');
    await expect(page.getByText('Ollama siap')).toBeVisible();
    if (c.tombol) await page.keyboard.press(c.tombol);
    else await page.getByRole('button', { name: new RegExp(`^${c.label}:`) }).click();
    await tungguSelesai(page);
    await expect(page.locator('.call code').first()).toContainText(c.tool);
    await periksa(page);
    await foto(page, c.nama);
  });
}

test('bandingkan tanpa dan dengan MCP', async ({ page }) => {
  await pasangTema(page, 'light');
  await page.goto('/');
  await expect(page.getByText('Ollama siap')).toBeVisible();
  await page.getByRole('radio', { name: 'Bandingkan' }).click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('5');
  await tungguSelesai(page);
  await expect(page.getByLabel('Tanpa MCP', { exact: true })).toBeVisible();
  await periksa(page);
  await foto(page, '06-bandingkan');
});

test('tema gelap, log, palet perintah', async ({ page }) => {
  await pasangTema(page, 'dark');
  await page.goto('/');
  await expect(page.getByText('Ollama siap')).toBeVisible();
  await page.keyboard.press('3');
  await tungguSelesai(page);
  await periksa(page);
  await foto(page, '07-gelap');

  await page.getByRole('tab', { name: /Log/ }).click();
  await expect(page.locator('pre.log').first()).toBeVisible();
  await periksa(page);

  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Palet perintah' })).toBeVisible();
  await page.keyboard.type('libur');
  await expect(page.getByRole('menuitem').first()).toContainText('Libur');
  // Setelah mengetik, React Aria memindahkan fokus virtual ke butir pertama yang tersisa. Tunggu sampai
  // aria-activedescendant menunjuk butir yang memang ada, baru jalankan axe.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const id = document.activeElement?.getAttribute('aria-activedescendant');
        return !id || document.getElementById(id) !== null;
      }),
    )
    .toBe(true);
  await periksa(page);
  await foto(page, '08-palet');
});

test('daftar tool', async ({ page }) => {
  await pasangTema(page, 'light');
  await page.goto('/#/tool');
  await page.getByRole('row', { name: /hitung_hari_kerja/ }).click();
  await expect(page.getByRole('heading', { name: 'Hitung hari kerja' })).toBeVisible();
  await periksa(page);
  await foto(page, '09-tool');
});

test('layar ponsel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await pasangTema(page, 'light');
  await page.goto('/');
  await expect(page.getByText('Ollama siap')).toBeVisible();
  await page.keyboard.press('1');
  await tungguSelesai(page);
  await periksa(page);
});

async function cariData(page: Page, kata: string) {
  await page.getByRole('searchbox').or(page.getByLabel('Kata kunci')).fill(kata);
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(page.getByText('Mencari…')).toBeHidden();
}

for (const tema of ['light', 'dark'] as const) {
  test(`halaman data, cari langsung, ${tema}`, async ({ page }) => {
    await pasangTema(page, tema);
    await page.goto('/#/data');
    await expect(page.getByRole('heading', { name: 'Data lokal' })).toBeVisible();
    await expect(page.getByRole('row', { name: /Kode wilayah/ })).toBeVisible();
    await periksa(page);

    const hasil = page.getByRole('region', { name: 'Hasil pencarian' });
    await cariData(page, 'cabai jatim');
    await expect(hasil.getByText('harga_pangan(', { exact: false })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await periksa(page);
    await foto(page, tema === 'light' ? '24-data-cari' : '25-data-cari-gelap');

    await page.getByRole('button', { name: 'pergerakan dolar november' }).click();
    await expect(hasil.getByText('riwayat_kurs(', { exact: false })).toBeVisible();
    await periksa(page);

    await page.getByRole('button', { name: 'cuaca sleman' }).click();
    await expect(hasil.getByText('Selalu langsung dari sumber')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await periksa(page);
  });
}

for (const tema of ['light', 'dark'] as const) {
  test(`dataset dari kata kunci dan interpretasinya, ${tema}`, async ({ page }) => {
    await pasangTema(page, tema);
    await page.goto('/#/data');
    const hasil = page.getByRole('region', { name: 'Hasil pencarian' });

    // Salah ketik tetap menemukan topiknya, dan pengguna diberi tahu.
    await cariData(page, 'Teonologi');
    await expect(hasil.getByText('ambil_dataset(', { exact: false })).toBeVisible();
    await expect(hasil.getByText('Menampilkan hasil untuk')).toContainText('teknologi');

    await cariData(page, 'stunting');
    await expect(hasil.getByRole('heading', { level: 2 }).nth(1)).toContainText(/stunting/i);
    await hasil.getByRole('button', { name: 'Interpretasikan' }).click();
    await expect(hasil.getByText(/^Ditulis .* Cocokkan dengan tabelnya/)).toBeVisible();
    await periksa(page);
    await foto(page, tema === 'light' ? '26-interpretasi' : '27-interpretasi-gelap');

    // Pindah ke dataset lain: interpretasi lama tidak boleh tertinggal.
    await hasil
      .getByRole('button', { name: /^Buka / })
      .first()
      .click();
    await expect(page.getByText('Mencari…')).toBeHidden();
    await expect(hasil.getByRole('button', { name: 'Interpretasikan' })).toBeVisible();
    await expect(hasil.getByText(/^Ditulis /)).toBeHidden();
    await periksa(page);
  });
}

test('Claude tanpa kredensial: petunjuk muncul dan tombolnya mati', async ({ page }) => {
  await pasangTema(page, 'light');
  await page.goto('/#/data');
  await expect(page.getByRole('heading', { name: 'Data lokal' })).toBeVisible();
  const { model } = await (await page.request.get('/api/info')).json();
  test.skip(model.claude.siap, 'Kredensial Claude API tersedia di mesin ini');
  await cariData(page, 'penduduk sleman');
  await expect(page.getByRole('row', { name: /Kabupaten Sleman/ }).first()).toContainText('1.125.571');
  await page.getByRole('radio', { name: 'Claude' }).click();
  await expect(page.getByText('Claude API belum terhubung')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Interpretasikan' })).toBeDisabled();
  await periksa(page);
});

test('tombol tarik data', async ({ page }) => {
  await pasangTema(page, 'light');
  await page.goto('/#/data');
  const tombol = page.getByRole('button', { name: 'Tarik data sekarang' });
  await tombol.click();
  await expect(page.getByRole('button', { name: 'Menarik data…' })).toBeDisabled();
  await expect(tombol).toBeEnabled();
  await expect(page.getByRole('row', { name: /Kurs harian ECB/ })).toContainText('hari kerja');
  await periksa(page);
});

test('halaman data di layar ponsel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await pasangTema(page, 'light');
  await page.goto('/#/data');
  await cariData(page, 'maghrib surabaya');
  await expect(page.getByText('jadwal_sholat(', { exact: false })).toBeVisible();
  await periksa(page);
  if (AMBIL) await page.screenshot({ path: resolve(FOLDER, '../../demo/test-results/ponsel-data.png') });
});
