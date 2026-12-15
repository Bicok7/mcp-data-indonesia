import optimizeLocales from '@react-aria/optimize-locales-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    // Semua label ditulis sendiri dalam bahasa Indonesia; teks bawaan React Aria cukup en-US sebagai cadangan.
    { ...optimizeLocales.vite({ locales: ['en-US'] }), enforce: 'pre' },
  ],
  server: { proxy: { '/api': 'http://localhost:4310' } },
  // Satu bundel untuk demo lokal; React Aria dan peta memang membuatnya sedikit di atas 500 kB.
  build: { chunkSizeWarningLimit: 700 },
});
