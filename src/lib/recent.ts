import { router } from '@/router'
import { prefs } from './prefs'

const LIMIT = 12
let timer: ReturnType<typeof setTimeout> | undefined

/** Запись, открытая сейчас: «task:id», «note:id» или «project:id». */
export function currentRecord(): string | undefined {
  const { path, query, params } = router.currentRoute.value
  if (typeof query.task === 'string') return `task:${query.task}`
  if (typeof query.note === 'string') return `note:${query.note}`
  if (path.startsWith('/projects/') && typeof params.id === 'string') return `project:${params.id}`
}

/** Запоминает открытое, но не то, что промелькнуло при листании списка. Хранятся только id. */
export function trackRecent() {
  router.afterEach(() => {
    clearTimeout(timer)
    const record = currentRecord()
    if (!record) return
    timer = setTimeout(() => {
      prefs.recent = [record, ...prefs.recent.filter((r) => r !== record)].slice(0, LIMIT)
    }, 1200)
  })
}
