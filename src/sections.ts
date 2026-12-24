import type { Component } from 'vue'
import { FolderKanban, Settings } from '@lucide/vue'

export interface Section {
  path: string
  label: string
  icon: Component
}

/** Разделы боковой панели. Порядок задаёт клавиши Alt+1, Alt+2… */
export const sections: Section[] = [
  { path: '/projects', label: 'Проекты', icon: FolderKanban },
  { path: '/settings', label: 'Настройки', icon: Settings },
]
