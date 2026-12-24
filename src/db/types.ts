export const PROJECT_COLORS = {
  blue: 'Синий',
  teal: 'Бирюзовый',
  green: 'Зелёный',
  yellow: 'Жёлтый',
  orange: 'Оранжевый',
  pink: 'Розовый',
  purple: 'Фиолетовый',
  slate: 'Серый',
} as const
export type ProjectColor = keyof typeof PROJECT_COLORS

export const ENVIRONMENTS = {
  local: 'Local',
  development: 'Development',
  staging: 'Staging',
  production: 'Production',
} as const
export type Environment = keyof typeof ENVIRONMENTS

export interface Project {
  id: string
  name: string
  /** Префикс идентификаторов задач: API даёт API-1, API-2. */
  key: string
  description: string
  color: ProjectColor
  icon: string
  repoUrl: string
  envs: Partial<Record<Environment, string>>
  createdAt: number
  updatedAt: number
}

export type ProjectInput = Omit<Project, 'id' | 'createdAt' | 'updatedAt'>

export const STATUSES = {
  backlog: 'Backlog',
  todo: 'To Do',
  progress: 'In Progress',
  review: 'In Review',
  done: 'Done',
} as const
export type Status = keyof typeof STATUSES

/** От важного к неважному: порядок используется в сортировке. */
export const PRIORITIES = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  none: 'No Priority',
} as const
export type Priority = keyof typeof PRIORITIES

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface Task {
  id: string
  projectId: string | null
  /** Номер внутри проекта. Вместе с префиксом даёт идентификатор API-42. */
  number: number
  parentId: string | null
  title: string
  description: string
  status: Status
  priority: Priority
  tags: string[]
  /** Локальная дата YYYY-MM-DD: срок не должен сдвигаться со сменой часового пояса. */
  due: string | null
  checklist: ChecklistItem[]
  links: string[]
  /** Место в колонке доски, меньше значит выше. */
  order: number
  createdAt: number
  updatedAt: number
  completedAt: number | null
  archivedAt: number | null
}

export type TaskPatch = Partial<
  Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'tags' | 'due' | 'checklist' | 'links' | 'projectId'>
>

/** Последний выданный номер задачи. Хранится отдельно, чтобы номера удалённых задач не повторялись. */
export interface Counter {
  id: string
  last: number
}

export interface Note {
  id: string
  /** Необязателен: без него в списке показывается первая строка текста. */
  title: string
  body: string
  projectId: string | null
  category: string
  tags: string[]
  taskIds: string[]
  pinned: boolean
  favorite: boolean
  createdAt: number
  /** Меняется вместе с содержимым. Закрепление и избранное дату не трогают. */
  updatedAt: number
  archivedAt: number | null
  deletedAt: number | null
}

/** Чем закрыт ключ хранилища: параметры Argon2id и сам ключ, зашифрованный мастер-паролем. */
export interface VaultLock {
  salt: string
  memory: number
  iterations: number
  parallelism: number
  key: string
}

export interface Vault {
  id: string
  lock: VaultLock
  createdAt: number
  updatedAt: number
}

/** Доступ к сервису. Открыты только проект и окружение, остальное зашифровано в data. */
export interface Secret {
  id: string
  vaultId: string
  projectId: string | null
  env: Environment | null
  data: string
  /** Вторая версия записи, которую изменили в двух местах. */
  conflict: boolean
  createdAt: number
  updatedAt: number
}

/** Подключение к серверу синхронизации, одна строка на браузер. */
export interface SyncLink {
  id: 'main'
  url: string
  token: string
  key: CryptoKey
  /** Номер последнего полученного изменения. */
  cursor: number
  space?: string
  syncedAt?: number
}

/** Какой запись была при последнем обмене. data: null значит, что на сервере она удалена. */
export interface SyncedRow {
  key: string
  rev: number
  data: string | null
  /** Отправлено, но ответа сервера ещё нет. */
  sent?: string | null
}

export type NotePatch = Partial<Omit<Note, 'id' | 'createdAt' | 'updatedAt'>>
