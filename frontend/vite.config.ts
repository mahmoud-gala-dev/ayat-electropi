import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: 'auto',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'fonts/*.woff2'],
      workbox: {
        // Self-hosted fonts are part of the offline shell, not just the JS bundle.
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,webp}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024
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
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: /\/api\/(meta|health)$/,
            handler: 'NetworkFirst',
            options: { cacheName: 'ayat-api-shell', networkTimeoutSeconds: 4 }
          }
        ]
      },
      devOptions: { enabled: false }
    })
  ],
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 1400 }
})
