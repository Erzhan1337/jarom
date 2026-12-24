import { ENVIRONMENTS, PRIORITIES, PROJECT_COLORS, STATUSES, type Counter, type Environment, type Note, type Project, type Task } from '@/db/types'
import { KEY_PATTERN, suggestKey } from '@/lib/project-key'
import { normalizeUrl } from '@/lib/url'

export interface BackupData {
  projects: Project[]
  tasks: Task[]
  notes: Note[]
  counters: Counter[]
}

/** Текст ошибки показывается как есть, поэтому в нём сказано, что делать. */
export class BackupError extends Error {}

type Raw = Record<string, unknown>

const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)
const str = (value: unknown) => (typeof value === 'string' ? value : '')
const time = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback)
const timeOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const count = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0)
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && !!v) : [])
const oneOf = <T extends string>(value: unknown, allowed: Record<T, unknown>, fallback: T): T =>
  typeof value === 'string' && Object.hasOwn(allowed, value) ? (value as T) : fallback
// Файл мог прийти откуда угодно: адрес вида javascript: в ссылку попасть не должен.
const url = (value: unknown) => normalizeUrl(str(value)) ?? ''

function rows(value: unknown, name: string): Raw[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new BackupError(`Файл повреждён: раздел «${name}» не читается.`)
  const seen = new Set<string>()
  return value.filter((row): row is Raw => {
    if (!isObject(row) || !str(row.id) || seen.has(str(row.id))) return false
    seen.add(str(row.id))
    return true
  })
}

function project(raw: Raw, now: number): Project {
  const name = str(raw.name).trim() || 'Без названия'
  const key = str(raw.key)
  const createdAt = time(raw.createdAt, now)
  const envs: Project['envs'] = {}
  if (isObject(raw.envs)) {
    for (const env of Object.keys(ENVIRONMENTS) as Environment[]) {
      const address = url(raw.envs[env])
      if (address) envs[env] = address
    }
  }
  return {
    id: str(raw.id),
    name,
    key: KEY_PATTERN.test(key) ? key : suggestKey(name),
    description: str(raw.description),
    color: oneOf(raw.color, PROJECT_COLORS, 'blue'),
    icon: str(raw.icon),
    repoUrl: url(raw.repoUrl),
    envs,
    createdAt,
    updatedAt: time(raw.updatedAt, createdAt),
  }
}

function task(raw: Raw, now: number): Task {
  const createdAt = time(raw.createdAt, now)
  const due = str(raw.due)
  return {
    id: str(raw.id),
    projectId: str(raw.projectId) || null,
    number: count(raw.number),
    parentId: str(raw.parentId) || null,
    title: str(raw.title).trim() || 'Без названия',
    description: str(raw.description),
    status: oneOf(raw.status, STATUSES, 'todo'),
    priority: oneOf(raw.priority, PRIORITIES, 'none'),
    tags: strings(raw.tags),
    due: /^\d{4}-\d{2}-\d{2}$/.test(due) && !Number.isNaN(Date.parse(due)) ? due : null,
    checklist: (Array.isArray(raw.checklist) ? raw.checklist : []).filter(isObject).map((item) => ({
      id: str(item.id) || crypto.randomUUID(),
      text: str(item.text),
      done: item.done === true,
    })),
    links: strings(raw.links).map(url).filter(Boolean),
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : 0,
    createdAt,
    updatedAt: time(raw.updatedAt, createdAt),
    completedAt: timeOrNull(raw.completedAt),
    archivedAt: timeOrNull(raw.archivedAt),
  }
}

function note(raw: Raw, now: number): Note {
  const createdAt = time(raw.createdAt, now)
  return {
    id: str(raw.id),
    title: str(raw.title),
    body: str(raw.body),
    projectId: str(raw.projectId) || null,
    category: str(raw.category),
    tags: strings(raw.tags),
    taskIds: strings(raw.taskIds),
    pinned: raw.pinned === true,
    favorite: raw.favorite === true,
    createdAt,
    updatedAt: time(raw.updatedAt, createdAt),
    archivedAt: timeOrNull(raw.archivedAt),
    deletedAt: timeOrNull(raw.deletedAt),
  }
}

/** Собирает записи заново по полям: в базу попадает только то, что сайт умеет показать. */
export function cleanData(value: unknown): BackupData {
  if (!isObject(value)) throw new BackupError('Файл повреждён: в нём нет записей.')
  const now = Date.now()
  return {
    projects: rows(value.projects, 'Проекты').map((raw) => project(raw, now)),
    tasks: rows(value.tasks, 'Задачи').map((raw) => task(raw, now)),
    notes: rows(value.notes, 'Заметки').map((raw) => note(raw, now)),
    counters: rows(value.counters, 'Счётчики').map((raw) => ({ id: str(raw.id), last: count(raw.last) })),
  }
}
