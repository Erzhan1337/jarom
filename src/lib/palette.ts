import { computed, type Component } from 'vue'
import { Archive, CalendarClock, CircleAlert, DatabaseBackup, FileText, FolderOpen, Keyboard, KeyRound, Layers, LockKeyhole, Moon, PanelLeft, Plus, Search, SquarePen, Star, Sun, Sunrise, Trash2, Zap } from '@lucide/vue'
import { ENVIRONMENTS, STATUSES, type Note, type Project, type Task } from '@/db/types'
import { noteById, notes } from '@/db/notes'
import { projectById, projects } from '@/db/projects'
import { taskById, taskKey, tasks } from '@/db/tasks'
import ProjectMark from '@/components/ProjectMark.vue'
import StatusIcon from '@/components/StatusIcon.vue'
import { router } from '@/router'
import { sections } from '@/sections'
import { hotkeys } from './hotkeys'
import type { MenuEntry } from './menu'
import { noteMenu, openNote } from './note-actions'
import { noteExcerpt, noteTitle } from './note-text'
import { prefs } from './prefs'
import { projectMenu } from './project-actions'
import { currentRecord } from './recent'
import { indexItem, type Indexed } from './search'
import { changeTask, openTask, taskMenu } from './task-actions'
import { statusNames } from './task-query'
import { toast } from './toast'
import { shortUrl } from './url'
import { secretMenu } from './vault/actions'
import { cards, type SecretCard } from './vault/vault'

export const ENTRY_KINDS = { task: 'Задачи', note: 'Заметки', secret: 'Доступы', project: 'Проекты', command: 'Команды' } as const
export type EntryKind = keyof typeof ENTRY_KINDS

export interface Entry {
  id: string
  kind: EntryKind
  title: string
  icon: Component
  iconProps?: Record<string, unknown>
  /** Короткая подпись перед названием, например номер задачи. */
  hint?: string
  /** Подпись справа. */
  note?: string
  combo?: string
  color?: string
  run: () => void
  /** Что копирует Ctrl+C. */
  copy?: string
  actions?: () => MenuEntry[]
}

const projectOf = (id: string | null) => (id ? projectById.value.get(id) : undefined)
const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(', ')

function setStatus(task: Task, status: Task['status']) {
  void changeTask(task.id, { status }).then(() => toast(`${taskKey(task)}: ${STATUSES[status]}`))
}

export function taskEntry(task: Task): Entry {
  const project = projectOf(task.projectId)
  return {
    id: `task:${task.id}`,
    kind: 'task',
    title: task.title,
    hint: taskKey(task),
    note: join(project?.name, !!task.archivedAt && 'в архиве'),
    icon: StatusIcon,
    iconProps: { status: task.status },
    color: project?.color,
    run: () => openTask(task.id),
    copy: `${taskKey(task)} ${task.title}`,
    actions: () => [
      ...statusNames
        .filter((status) => status !== task.status)
        .map((status) => ({ label: `Статус: ${STATUSES[status]}`, icon: StatusIcon, iconProps: { status }, run: () => setStatus(task, status) })),
      'separator',
      ...taskMenu(task),
    ],
  }
}

export function noteEntry(note: Note, query = ''): Entry {
  const project = projectOf(note.projectId)
  return {
    id: `note:${note.id}`,
    kind: 'note',
    title: noteTitle(note),
    note: join(project?.name, !!note.archivedAt && 'в архиве') || (query && noteExcerpt(note, query).slice(0, 60)),
    icon: FileText,
    color: project?.color,
    run: () => openNote(note.id),
    copy: note.body || note.title,
    actions: () => noteMenu(note),
  }
}

export function projectEntry(project: Project): Entry {
  return {
    id: `project:${project.id}`,
    kind: 'project',
    title: project.name,
    hint: project.key,
    icon: ProjectMark,
    iconProps: { project },
    color: project.color,
    run: () => void router.push(`/projects/${project.id}`),
    copy: project.repoUrl || project.name,
    actions: () => [
      { label: 'Показывать только его записи', icon: FolderOpen, run: () => (prefs.scope = project.id) },
      'separator',
      ...projectMenu(project),
    ],
  }
}

/** Сам секрет сюда не попадает: Ctrl+C копирует логин, а пароль копируется отдельным действием. */
export function secretEntry(card: SecretCard): Entry {
  const project = projectOf(card.projectId)
  return {
    id: `secret:${card.id}`,
    kind: 'secret',
    title: card.title,
    note: join(project?.name, card.env ? ENVIRONMENTS[card.env] : ''),
    icon: KeyRound,
    color: project?.color,
    run: () => void router.push({ path: '/vault', query: { item: card.id } }),
    copy: card.login || card.email || card.url,
    actions: () => secretMenu(card),
  }
}

const go = (path: string) => () => void router.push(path)

const extraCommands: { title: string; keywords?: string; icon: Component; run: () => void }[] = [
  { title: 'Задачи на сегодня', icon: Sunrise, run: go('/tasks/today') },
  { title: 'Предстоящие задачи', icon: CalendarClock, run: go('/tasks/upcoming') },
  { title: 'Просроченные задачи', icon: CircleAlert, run: go('/tasks/overdue') },
  { title: 'Архив задач', icon: Archive, run: go('/tasks/archive') },
  { title: 'Избранные заметки', icon: Star, run: go('/notes/favorites') },
  { title: 'Архив заметок', icon: Archive, run: go('/notes/archive') },
  { title: 'Корзина заметок', icon: Trash2, run: go('/notes/trash') },
  { title: 'Сделать или восстановить копию', keywords: 'резервная backup экспорт импорт', icon: DatabaseBackup, run: go('/settings') },
  { title: 'Тёмная тема', keywords: 'dark', icon: Moon, run: () => (prefs.theme = 'dark') },
  { title: 'Светлая тема', keywords: 'light', icon: Sun, run: () => (prefs.theme = 'light') },
]

const comboIcons: Record<string, Component> = {
  ...Object.fromEntries(sections.map((s) => [`Alt+Digit${s.digit}`, s.icon])),
  'Ctrl+Shift+Space': SquarePen,
  'Alt+KeyT': Plus,
  'Alt+KeyN': Plus,
  'Alt+KeyP': Plus,
  'Alt+KeyL': Plus,
  'Alt+Shift+KeyL': LockKeyhole,
  'Ctrl+KeyB': PanelLeft,
  'Alt+Digit0': Layers,
  Slash: Search,
  '?': Keyboard,
}

/** Команды берутся из реестра клавиш: новая клавиша сама появляется в поиске. */
export const commands = computed<Entry[]>(() => [
  ...hotkeys
    .filter((h) => h.combo !== 'Ctrl+KeyK')
    .map((h) => ({ id: `command:${h.combo}`, kind: 'command' as const, title: h.label, icon: comboIcons[h.combo] ?? Zap, combo: h.combo, run: h.run })),
  ...extraCommands.map((c) => ({ id: `command:${c.title}`, kind: 'command' as const, title: c.title, icon: c.icon, run: c.run })),
])

const DAY = 86_400_000

/** Собирается, только пока открыт поиск. Корзина в него не попадает. */
export function buildIndex(): Indexed<string>[] {
  const now = Date.now()
  const bonus = (item: Task | Note) =>
    (prefs.scope && item.projectId === prefs.scope ? 6 : 0) + 5 / (1 + (now - item.updatedAt) / (7 * DAY)) - (item.archivedAt ? 30 : 0)
  const tagText = (tags: string[]) => tags.map((tag) => `#${tag}`).join(' ')

  return [
    ...(tasks.value ?? []).map((t) =>
      indexItem(
        `task:${t.id}`,
        {
          title: t.title,
          extra: `${taskKey(t)} ${tagText(t.tags)} ${projectOf(t.projectId)?.name ?? ''}`,
          body: `${t.description}\n${t.checklist.map((item) => item.text).join('\n')}\n${t.links.join('\n')}`,
        },
        bonus(t) - (t.status === 'done' ? 8 : 0),
      ),
    ),
    ...(notes.value ?? [])
      .filter((n) => !n.deletedAt)
      .map((n) =>
        indexItem(
          `note:${n.id}`,
          { title: noteTitle(n), extra: `${n.category} ${tagText(n.tags)} ${projectOf(n.projectId)?.name ?? ''}`, body: n.body },
          bonus(n) + (n.pinned || n.favorite ? 3 : 0),
        ),
      ),
    // Пока хранилище закрыто, доступов в поиске нет. Паролей, полей и комментариев нет никогда.
    ...(cards.value ?? []).map((c) =>
      indexItem(
        `secret:${c.id}`,
        { title: c.title, extra: `${shortUrl(c.url)} ${c.login} ${projectOf(c.projectId)?.name ?? ''}`, body: '' },
        prefs.scope && c.projectId === prefs.scope ? 10 : 4,
      ),
    ),
    ...(projects.value ?? []).map((p) => indexItem(`project:${p.id}`, { title: p.name, extra: p.key, body: `${p.description}\n${p.repoUrl}` }, 4)),
    ...commands.value.map((c) => indexItem(c.id, { title: c.title, extra: extraCommands.find((e) => e.title === c.title)?.keywords ?? '', body: '' })),
  ]
}

export function entryById(id: string, query = ''): Entry | undefined {
  const [kind, ...rest] = id.split(':')
  const key = rest.join(':')
  if (kind === 'task') {
    const task = taskById.value.get(key)
    return task && taskEntry(task)
  }
  if (kind === 'note') {
    const note = noteById.value.get(key)
    return note && !note.deletedAt ? noteEntry(note, query) : undefined
  }
  if (kind === 'project') {
    const project = projectById.value.get(key)
    return project && projectEntry(project)
  }
  if (kind === 'secret') {
    const card = cards.value?.find((c) => c.id === key)
    return card && secretEntry(card)
  }
  return commands.value.find((c) => c.id === id)
}

export function recentEntries(): Entry[] {
  const current = currentRecord()
  return prefs.recent.filter((id) => id !== current).flatMap((id) => entryById(id) ?? []).slice(0, 7)
}
