import type { Component } from 'vue'
import { CircleCheckBig, FolderKanban, House, NotebookPen, Settings } from '@lucide/vue'

export interface Section {
  path: string
  label: string
  icon: Component
  /** Цифра для Alt+цифра. Закреплена за разделом, чтобы не менялась с появлением новых. */
  digit: number
}

/** 4–6 заняты будущими разделами: сниппеты, ссылки, доступы. */
export const sections: Section[] = [
  { path: '/', label: 'Главная', icon: House, digit: 1 },
  { path: '/tasks', label: 'Задачи', icon: CircleCheckBig, digit: 2 },
  { path: '/notes', label: 'Заметки', icon: NotebookPen, digit: 3 },
  { path: '/projects', label: 'Проекты', icon: FolderKanban, digit: 7 },
  { path: '/settings', label: 'Настройки', icon: Settings, digit: 8 },
]
