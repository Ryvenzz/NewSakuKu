import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function syncOcrAssetsPlugin(): Plugin {
  const copies: Array<[string, string]> = [
    ['node_modules/tesseract.js/dist/worker.min.js', 'public/ocr/worker.min.js'],
    [
      'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
      'public/ocr/tesseract-core-lstm.wasm.js',
    ],
    [
      'node_modules/@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz',
      'public/ocr/ind.traineddata.gz',
    ],
    [
      'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
      'public/ocr/eng.traineddata.gz',
    ],
  ];

  const sync = () => {
    const outDir = path.resolve(__dirname, 'public/ocr');
    fs.mkdirSync(outDir, { recursive: true });
    for (const [srcRel, destRel] of copies) {
      const src = path.resolve(__dirname, srcRel);
      const dest = path.resolve(__dirname, destRel);
      if (!fs.existsSync(src)) {
        throw new Error(`Aset OCR tidak ditemukan: ${srcRel}`);
      }
      fs.copyFileSync(src, dest);
    }
  };

  return {
    name: 'sakuku-sync-ocr-assets',
    configResolved() {
      sync();
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    syncOcrAssetsPlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: [
        'favicon.ico',
        'icons/favicon-32x32.png',
        'icons/icon.svg',
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-512.png',
      ],
      manifest: {
        name: 'SakuKu — Pengelola Keuangan & Tabungan',
        short_name: 'SakuKu',
        description:
          'Pengelola keuangan pribadi, multi-bank, anggaran, utang/piutang, dan tabungan bersama.',
        lang: 'id',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#EBF1EC',
        theme_color: '#1F4800',
        icons: [
          {
            src: './icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['ocr/**'],
        navigateFallback: 'index.html',
      },
    }),
  ],
});
