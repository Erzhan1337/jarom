import type { Component } from 'vue'
import { CircleCheckBig, FolderKanban, House, KeyRound, NotebookPen, Settings } from '@lucide/vue'

export interface Section {
  path: string
  label: string
  icon: Component
  /** Цифра для Alt+цифра. Закреплена за разделом, чтобы не менялась с появлением новых. */
  digit: number
}

/** 4 и 5 оставлены для сниппетов и ссылок. */
export const sections: Section[] = [
  { path: '/', label: 'Главная', icon: House, digit: 1 },
  { path: '/tasks', label: 'Задачи', icon: CircleCheckBig, digit: 2 },
  { path: '/notes', label: 'Заметки', icon: NotebookPen, digit: 3 },
  { path: '/vault', label: 'Доступы', icon: KeyRound, digit: 6 },
  { path: '/projects', label: 'Проекты', icon: FolderKanban, digit: 7 },
  { path: '/settings', label: 'Настройки', icon: Settings, digit: 8 },
]
