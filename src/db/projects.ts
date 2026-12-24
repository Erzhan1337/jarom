import { computed, shallowRef } from 'vue'
import { liveQuery, type Subscription } from 'dexie'
import { db } from './index'
import type { Project, ProjectInput } from './types'
import { uniqueKey } from '@/lib/project-key'

/** undefined, пока база не ответила. */
export const projects = shallowRef<Project[]>()
export const dbError = shallowRef<unknown>()

let subscription: Subscription | undefined

export function connectProjects() {
  subscription?.unsubscribe()
  dbError.value = undefined
  subscription = liveQuery(() => db.projects.orderBy('createdAt').toArray()).subscribe({
    next: (rows) => (projects.value = rows),
    error: (error) => (dbError.value = error),
  })
}

export const projectById = computed(() => new Map(projects.value?.map((p) => [p.id, p])))

// Vue отдаёт формы как Proxy, а IndexedDB их не клонирует: собираем обычный объект.
function plain(input: ProjectInput): ProjectInput {
  return {
    name: input.name,
    key: input.key,
    description: input.description,
    color: input.color,
    icon: input.icon,
    repoUrl: input.repoUrl,
    envs: { ...input.envs },
  }
}

export async function createProject(input: ProjectInput): Promise<string> {
  const now = Date.now()
  const id = crypto.randomUUID()
  await db.projects.add({ ...plain(input), id, createdAt: now, updatedAt: now })
  return id
}

export async function updateProject(id: string, input: ProjectInput) {
  const changed = await db.projects.update(id, { ...plain(input), updatedAt: Date.now() })
  if (!changed) throw new Error('Проект не найден')
}

export async function deleteProject(id: string) {
  await db.projects.delete(id)
}

/** Возвращает удалённый проект. Если его ключ успели занять, подбирает свободный. */
export async function restoreProject(project: Project) {
  await db.transaction('rw', db.projects, async () => {
    const taken = (await db.projects.toArray()).map((p) => p.key)
    await db.projects.put({ ...project, key: uniqueKey(project.key, taken) })
  })
}
