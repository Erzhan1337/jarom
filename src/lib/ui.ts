import { reactive } from 'vue'
import type { ProjectInput } from '@/db/types'

export interface ProjectDraft {
  id: string | null
  values: ProjectInput
  keyTouched: boolean
}

/** Какие окна открыты. Открывать их можно из любого места, рисует их App.vue. */
export const ui = reactive({
  projectEditor: null as null | { id: string | null; draft?: ProjectDraft },
  hotkeysOpen: false,
  paletteOpen: false,
  captureOpen: false,
  mobileNavOpen: false,
  /** Задачу открыли с клавиатуры: панель должна забрать фокус. */
  focusPanel: false,
  /** Заметку открыли, чтобы сразу писать. */
  focusEditor: false,
})

export function editProject(id: string | null, draft?: ProjectDraft) {
  ui.mobileNavOpen = false
  ui.projectEditor = { id, draft }
}
