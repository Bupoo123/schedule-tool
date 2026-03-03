import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const rawBasePath = process.env.BASE_PATH || '/';
const normalizedBasePath = rawBasePath.endsWith('/') ? rawBasePath : `${rawBasePath}/`;

export default defineConfig({
  base: normalizedBasePath,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '课程表工具',
        short_name: '课程表',
        start_url: normalizedBasePath,
        scope: normalizedBasePath,
        display: 'standalone',
        background_color: '#f3f7ff',
        theme_color: '#194b9a',
        icons: [
          {
            src: `${normalizedBasePath}pwa-192.png`,
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: `${normalizedBasePath}pwa-512.png`,
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    exclude: ['tests/e2e/**'],
    environment: 'jsdom',
    setupFiles: './tests/unit/setup.ts',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/lib/date.ts', 'src/lib/parser.ts', 'src/lib/storage.ts'],
      thresholds: {
        statements: 80,
        branches: 70,
        functions: 80,
        lines: 80
      }
    }
  }
});
