import { computed } from 'vue'
import { db } from './index'
import { nextNumber } from './counters'
import { liveList } from './live'
import { projectById } from './projects'
import type { Status, Task, TaskPatch } from './types'
import { placeAt, type Anchor } from '@/lib/task-order'

export const tasks = liveList(() => db.tasks.toArray())
export const taskById = computed(() => new Map(tasks.value?.map((t) => [t.id, t])))

export const subtasksOf = computed(() => {
  const map = new Map<string, Task[]>()
  for (const task of tasks.value ?? []) {
    if (!task.parentId) continue
    if (!map.has(task.parentId)) map.set(task.parentId, [])
    map.get(task.parentId)!.push(task)
  }
  for (const list of map.values()) list.sort((a, b) => a.createdAt - b.createdAt)
  return map
})

export const allTags = computed(() => {
  const tags = new Set((tasks.value ?? []).flatMap((t) => t.tags))
  return [...tags].sort((a, b) => a.localeCompare(b, 'ru'))
})

/** API-42, а для задач без проекта T-42: префиксы проектов не бывают короче двух букв. */
export function taskKey(task: Pick<Task, 'projectId' | 'number'>): string {
  return `${(task.projectId && projectById.value.get(task.projectId)?.key) || 'T'}-${task.number}`
}

const writable = [db.tasks, db.counters]

async function place(id: string, status: Status, anchor?: Anchor) {
  const column = await db.tasks.filter((t) => t.status === status && !t.archivedAt).toArray()
  for (const { id: taskId, order } of placeAt(column, id, anchor)) await db.tasks.update(taskId, { order })
}

export type NewTask = { title: string } & Partial<Omit<Task, 'id' | 'number' | 'title'>>

export function createTask(input: NewTask, anchor?: Anchor): Promise<string> {
  return db.transaction('rw', writable, async () => {
    const now = Date.now()
    const projectId = input.projectId ?? null
    const status = input.status ?? 'todo'
    const id = crypto.randomUUID()
    await db.tasks.add({
      id,
      projectId,
      number: await nextNumber(projectId),
      parentId: input.parentId ?? null,
      title: input.title,
      description: input.description ?? '',
      status,
      priority: input.priority ?? 'none',
      tags: [...(input.tags ?? [])],
      due: input.due ?? null,
      checklist: (input.checklist ?? []).map((item) => ({ ...item })),
      links: [...(input.links ?? [])],
      order: 0,
      createdAt: now,
      updatedAt: now,
      completedAt: status === 'done' ? now : null,
      archivedAt: null,
    })
    await place(id, status, anchor)
    return id
  })
}

export function updateTask(id: string, patch: TaskPatch, anchor?: Anchor) {
  return db.transaction('rw', writable, async () => {
    const task = await db.tasks.get(id)
    if (!task) return
    const now = Date.now()
    const changes: Partial<Task> = { ...patch, updatedAt: now }

    if (patch.projectId !== undefined && patch.projectId !== task.projectId) {
      changes.number = await nextNumber(patch.projectId)
      // Подзадачи переезжают вместе с родителем.
      for (const child of await db.tasks.where('parentId').equals(id).toArray()) {
        await db.tasks.update(child.id, { projectId: patch.projectId, number: await nextNumber(patch.projectId), updatedAt: now })
      }
    }
    const statusChanged = patch.status !== undefined && patch.status !== task.status
    if (statusChanged) changes.completedAt = patch.status === 'done' ? now : null

    await db.tasks.update(id, changes)
    if (statusChanged || anchor) await place(id, patch.status ?? task.status, anchor)
  })
}

/** Возвращает задачи ровно в прежнее состояние: для отмены удаления, архива и завершения. */
export function putBack(snapshot: Task[]) {
  return db.transaction('rw', db.tasks, db.projects, db.counters, async () => {
    for (const task of snapshot) {
      const orphaned = task.projectId && !(await db.projects.get(task.projectId))
      await db.tasks.put(orphaned ? { ...task, projectId: null, number: await nextNumber(null) } : task)
    }
  })
}

/** Удаляет задачу с подзадачами и возвращает удалённое. */
export function deleteTask(id: string): Promise<Task[]> {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(id)
    if (!task) return []
    const removed = [task, ...(await db.tasks.where('parentId').equals(id).toArray())]
    await db.tasks.bulkDelete(removed.map((t) => t.id))
    return removed
  })
}

export async function setArchived(ids: string[], archived: boolean) {
  await db.transaction('rw', db.tasks, async () => {
    const archivedAt = archived ? Date.now() : null
    for (const id of ids) await db.tasks.update(id, { archivedAt })
  })
}
