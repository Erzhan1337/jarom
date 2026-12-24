import type { Component } from 'vue'
import { CircleCheckBig, FolderKanban, Settings } from '@lucide/vue'

export interface Section {
  path: string
  label: string
  icon: Component
  /** Цифра для Alt+цифра. Закреплена за разделом, чтобы не менялась с появлением новых. */
  digit: number
}

/** 1, 3–6 заняты будущими разделами: главная, заметки, сниппеты, ссылки, доступы. */
export const sections: Section[] = [
  { path: '/tasks', label: 'Задачи', icon: CircleCheckBig, digit: 2 },
  { path: '/projects', label: 'Проекты', icon: FolderKanban, digit: 7 },
  { path: '/settings', label: 'Настройки', icon: Settings, digit: 8 },
]
