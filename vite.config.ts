import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  // Относительные пути: сборка работает и в /jarom/ на GitHub Pages, и на отдельном домене.
  base: './',
  plugins: [
    vue(),
    vueDevTools(),
    VitePWA({
      // Новая версия ждёт согласия: перезагрузка посреди набора текста недопустима.
      registerType: 'prompt',
      injectRegister: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Иначе вкладка первого посещения остаётся без офлайн-копии и не может принять обновление.
        clientsClaim: true,
      },
      manifest: {
        name: 'Jarom',
        short_name: 'Jarom',
        description: 'Задачи, заметки и проекты в одном месте',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#181B20',
        theme_color: '#181B20',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
