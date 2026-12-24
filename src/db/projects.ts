import { computed } from 'vue'
import { db } from './index'
import { liveList } from './live'
import { nextNumber } from './counters'
import type { Project, ProjectInput, Task } from './types'
import { uniqueKey } from '@/lib/project-key'

export const projects = liveList(() => db.projects.orderBy('createdAt').toArray())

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

export interface DeletedProject {
  project: Project
  tasks: Pick<Task, 'id' | 'number'>[]
  noteIds: string[]
  secretIds: string[]
}

/** Удаляет проект, а его задачи, заметки и доступы оставляет без проекта. Возвращает всё нужное для отмены. */
export function deleteProject(project: Project): Promise<DeletedProject> {
  return db.transaction('rw', db.projects, db.tasks, db.notes, db.counters, db.secrets, async () => {
    const tasks = await db.tasks.where('projectId').equals(project.id).toArray()
    for (const task of tasks) {
      await db.tasks.update(task.id, { projectId: null, number: await nextNumber(null) })
    }
    const noteIds = await db.notes.where('projectId').equals(project.id).primaryKeys()
    for (const id of noteIds) await db.notes.update(id, { projectId: null })
    const secretIds = await db.secrets.where('projectId').equals(project.id).primaryKeys()
    for (const id of secretIds) await db.secrets.update(id, { projectId: null })
    await db.projects.delete(project.id)
    return { project, tasks: tasks.map(({ id, number }) => ({ id, number })), noteIds, secretIds }
  })
}

/** Возвращает проект вместе с записями. Если префикс успели занять, подбирает свободный. */
export async function restoreProject({ project, tasks, noteIds, secretIds }: DeletedProject) {
  await db.transaction('rw', db.projects, db.tasks, db.notes, db.secrets, async () => {
    const taken = (await db.projects.toArray()).map((p) => p.key)
    await db.projects.put({ ...project, key: uniqueKey(project.key, taken) })
    for (const { id, number } of tasks) await db.tasks.update(id, { projectId: project.id, number })
    for (const id of noteIds) await db.notes.update(id, { projectId: project.id })
    for (const id of secretIds) await db.secrets.update(id, { projectId: project.id })
  })
}
