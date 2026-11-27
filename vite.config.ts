import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  // Shown in the grown-up area so you can tell which version a device is running.
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a new version waits until the shell says it is safe (no module open), see src/platform/pwa.ts.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: './',
        name: 'Axolotl Academy',
        short_name: 'Axolotl',
        description: 'Learning, drawing, and calm games for kids. Works offline.',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'any',
        background_color: '#1b3a5c',
        theme_color: '#1b3a5c',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache everything the app ships; there is no runtime network.
        globPatterns: ['**/*.{js,css,html,png,svg,jpg,webp,json,mp3,ogg,wav,woff2,ttf}'],
        // The book library (public/library) downloads one book at a time on request, never all at once.
        globIgnores: ['library/**'],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: { environment: 'node' },
});
