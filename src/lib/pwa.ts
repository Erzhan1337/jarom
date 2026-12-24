import { ref, shallowRef } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import { toast } from './toast'

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const offlineReady = ref(false)
export const updateReady = ref(false)
export const installPrompt = shallowRef<InstallPrompt>()
export const installed = ref(matchMedia('(display-mode: standalone)').matches)

let update: (reload?: boolean) => Promise<void>
export async function applyUpdate() {
  const registration = await navigator.serviceWorker.getRegistration()
  // Новая версия могла включиться сама, тогда остаётся только перезагрузить страницу.
  if (registration?.waiting) await update()
  else location.reload()
}

export function setupPwa() {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Предложение браузера показываем сами в настройках, а не поверх работы.
    event.preventDefault()
    installPrompt.value = event as InstallPrompt
  })
  window.addEventListener('appinstalled', () => {
    installed.value = true
    installPrompt.value = undefined
  })

  update = registerSW({
    onNeedRefresh() {
      updateReady.value = true
      // Библиотека не перезагружает вкладку первого посещения, хотя старых файлов для неё уже нет.
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
      // Обновление перезагружает страницу, поэтому момент выбирает человек.
      toast('Вышла новая версия сайта', { kind: 'info', action: { label: 'Обновить', run: applyUpdate } })
    },
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => navigator.onLine && void registration.update().catch(() => {}), 60 * 60_000)
    },
  })
  if (import.meta.env.PROD) void navigator.serviceWorker?.ready.then(() => (offlineReady.value = true))
}

export async function install() {
  const prompt = installPrompt.value
  // Одно событие можно использовать только один раз.
  installPrompt.value = undefined
  await prompt?.prompt()
}
