import { reactive, watch } from 'vue'

export type Theme = 'dark' | 'light' | 'system'

interface Prefs {
  theme: Theme
  sidebarCollapsed: boolean
}

const STORAGE_KEY = 'jarom:prefs'
const systemLight = matchMedia('(prefers-color-scheme: light)')

function load(): Prefs {
  const defaults: Prefs = { theme: 'dark', sidebarCollapsed: false }
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') }
  } catch {
    return defaults
  }
}

// Здесь только настройки вида. Записи и тем более секреты в localStorage не хранятся.
export const prefs = reactive(load())

function applyTheme() {
  const light = prefs.theme === 'system' ? systemLight.matches : prefs.theme === 'light'
  document.documentElement.dataset.theme = light ? 'light' : 'dark'
}

watch(prefs, () => {
  applyTheme()
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Хранилище недоступно: настройка действует до закрытия вкладки.
  }
})

systemLight.addEventListener('change', applyTheme)
applyTheme()
