import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  define: {
    __BUILD_STAMP__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' '))
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon-180.png', 'fonts/*.woff2'],
      workbox: {
        // Self-hosted fonts and the scene art are part of the offline shell, not just the JS bundle.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,jpg,webp}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // A new build takes over on the next load instead of waiting behind a cached shell.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: /\/api\/(meta|health)$/,
            handler: 'NetworkFirst',
            options: { cacheName: 'ayat-api-shell', networkTimeoutSeconds: 4 }
          }
        ]
      },
      manifest: {
        name: 'Ayat ElectroPi - آيات إلكتروبي',
        short_name: 'Ayat ElectroPi',
        description: 'AI-powered business and sales intelligence: from company intelligence to sales opportunities.',
        theme_color: '#0b1030',
        background_color: '#070a1c',
        display: 'standalone',
        orientation: 'any',
        start_url: './index.html',
        scope: './',
        lang: 'ar',
        dir: 'rtl',
        categories: ['business', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }
        ]
      },
      devOptions: { enabled: false }
    })
  ],
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 1400 }
})
