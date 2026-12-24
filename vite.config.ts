import { fileURLToPath, URL } from 'node:url'

import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import vueDevTools from 'vite-plugin-vue-devtools'

/**
 * Запрещает странице запускать чужие скрипты и отправлять данные куда-либо, кроме сервера синхронизации.
 * Только в сборке: режиму разработки нужны встроенные скрипты.
 */
function contentPolicy(server: string): Plugin {
  const policy = [
    "default-src 'none'",
    // wasm-unsafe-eval нужен Argon2, обычный eval остаётся запрещён.
    "script-src 'self' 'wasm-unsafe-eval'",
    // Редактор и всплывающие окна задают стили на ходу.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Картинки в заметках показываются по ссылке.
    "img-src 'self' data: https:",
    `connect-src 'self' ${new URL(server).origin}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
  return {
    name: 'content-policy',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }],
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // Относительные пути: сборка работает и в /jarom/ на GitHub Pages, и на отдельном домене.
  base: './',
  plugins: [
    vue(),
    vueDevTools(),
    contentPolicy(loadEnv(mode, import.meta.dirname, 'VITE_').VITE_SYNC_URL ?? 'http://localhost:8787'),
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
        description: 'Задачи, заметки, доступы и проекты в одном месте',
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
}))
