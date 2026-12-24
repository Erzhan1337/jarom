import type { Component } from 'vue'
import {
  BookOpen, Bot, ChartLine, Cloud, Cpu, Database, Folder, Gamepad2,
  Globe, Package, Server, Shield, ShoppingCart, Smartphone, Terminal, Wrench,
} from '@lucide/vue'

export const PROJECT_ICONS: Record<string, { label: string; component: Component }> = {
  folder: { label: 'Папка', component: Folder },
  server: { label: 'Сервер', component: Server },
  globe: { label: 'Сайт', component: Globe },
  smartphone: { label: 'Мобильное приложение', component: Smartphone },
  database: { label: 'База данных', component: Database },
  terminal: { label: 'Терминал', component: Terminal },
  cloud: { label: 'Облако', component: Cloud },
  cart: { label: 'Магазин', component: ShoppingCart },
  bot: { label: 'Бот', component: Bot },
  game: { label: 'Игра', component: Gamepad2 },
  shield: { label: 'Безопасность', component: Shield },
  chart: { label: 'Аналитика', component: ChartLine },
  book: { label: 'Документация', component: BookOpen },
  package: { label: 'Библиотека', component: Package },
  cpu: { label: 'Железо', component: Cpu },
  wrench: { label: 'Инструменты', component: Wrench },
}

export const projectIcon = (name: string): Component => PROJECT_ICONS[name]?.component ?? Folder
