import { reactive, watch } from 'vue'
import type { CaptureKind } from './capture-parse'
import type { NoteView } from './note-query'
import type { Grouping, Sorting, TaskFilter, TaskView } from './task-query'

export type Theme = 'dark' | 'light' | 'system'

interface Prefs {
  theme: Theme
  sidebarCollapsed: boolean
  /** Выбранный проект отбирает записи во всех разделах. null: все проекты. */
  scope: string | null
  tasks: {
    view: TaskView
    grouping: Grouping
    sorting: Sorting
    filter: TaskFilter
    collapsed: string[]
  }
  notes: { view: NoteView; preview: boolean }
  vault: { grouping: 'project' | 'env' }
  /** Через сколько минут бездействия закрывать хранилище доступов. */
  vaultMinutes: number
  /** Что создавали в быстром добавлении в прошлый раз. */
  capture: CaptureKind
  /** Недавно открытое, только идентификаторы. */
  recent: string[]
  /** Когда скачивали последнюю копию и до какого времени не напоминать. */
  backupAt: number | null
  backupSnoozed: number
}

const STORAGE_KEY = 'jarom:prefs'
const systemLight = matchMedia('(prefers-color-scheme: light)')

function load(): Prefs {
  const defaults: Prefs = {
    theme: 'dark',
    sidebarCollapsed: false,
    scope: null,
    tasks: {
      view: 'list',
      grouping: 'status',
      sorting: 'priority',
      filter: { text: '', statuses: [], priorities: [], tags: [] },
      collapsed: ['status:done'],
    },
    notes: { view: 'all', preview: false },
    vault: { grouping: 'project' },
    vaultMinutes: 5,
    capture: 'task',
    recent: [],
    backupAt: null,
    backupSnoozed: 0,
  }
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return {
      ...defaults,
      ...stored,
      tasks: { ...defaults.tasks, ...stored.tasks, filter: { ...defaults.tasks.filter, ...stored.tasks?.filter } },
      notes: { ...defaults.notes, ...stored.notes },
    }
  } catch {
    return defaults
  }
}

// Здесь только настройки вида и id недавних записей. Сами записи и тем более секреты в localStorage не хранятся.
export const prefs = reactive(load())

/** После выхода не должно остаться следов чужих записей: ни недавних, ни текста в фильтрах. */
export function forgetPrefs() {
  const { theme, sidebarCollapsed, vaultMinutes } = prefs
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme, sidebarCollapsed, vaultMinutes }))
}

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
