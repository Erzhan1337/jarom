import { db } from './index'
import type { Counter, Task } from './types'
import { uniqueKey } from '@/lib/project-key'
import type { BackupData } from '@/lib/backup/data'

const tables = [db.projects, db.tasks, db.notes, db.counters, db.vaults, db.secrets]

export function readAll(): Promise<BackupData> {
  return db.transaction('r', tables, async () => ({
    projects: await db.projects.toArray(),
    tasks: await db.tasks.toArray(),
    notes: await db.notes.toArray(),
    counters: await db.counters.toArray(),
    vaults: await db.vaults.toArray(),
    secrets: await db.secrets.toArray(),
  }))
}

/** Убирает ссылки в никуда, повторы префиксов и номеров. Из повторов первая запись остаётся как есть. */
export function repair({ projects, tasks, notes, counters, vaults, secrets }: BackupData): BackupData {
  const keys = new Set<string>()
  for (const project of projects) {
    project.key = uniqueKey(project.key, keys)
    keys.add(project.key)
  }
  const projectIds = new Set(projects.map((p) => p.id))
  const byId = new Map(tasks.map((t) => [t.id, t]))
  for (const task of tasks) {
    const parent = task.parentId ? byId.get(task.parentId) : undefined
    // Подзадачи бывают только одного уровня.
    if (!parent || parent === task || parent.parentId) task.parentId = null
    if (task.projectId && !projectIds.has(task.projectId)) task.projectId = null
  }
  for (const row of [...notes, ...secrets]) {
    if (row.projectId && !projectIds.has(row.projectId)) row.projectId = null
  }

  const last = new Map(counters.map((c) => [c.id, c.last]))
  const used = new Map<string, Set<number>>()
  const clashes: Task[] = []
  for (const task of tasks) {
    const group = task.projectId ?? 'none'
    const numbers = used.get(group) ?? new Set()
    used.set(group, numbers)
    if (!task.number || numbers.has(task.number)) clashes.push(task)
    else numbers.add(task.number)
    last.set(group, Math.max(last.get(group) ?? 0, task.number))
  }
  for (const task of clashes) {
    const group = task.projectId ?? 'none'
    task.number = last.get(group)! + 1
    last.set(group, task.number)
  }
  return { projects, tasks, notes, counters: [...last].map(([id, value]): Counter => ({ id, last: value })), vaults, secrets }
}

function writeAll(data: BackupData) {
  return db.transaction('rw', tables, async () => {
    for (const table of tables) await table.clear()
    await db.projects.bulkAdd(data.projects)
    await db.tasks.bulkAdd(data.tasks)
    await db.notes.bulkAdd(data.notes)
    await db.counters.bulkAdd(data.counters)
    await db.vaults.bulkAdd(data.vaults)
    await db.secrets.bulkAdd(data.secrets)
  })
}

/** Из двух версий записи остаётся изменённая позже. Свои записи идут первыми и сохраняют номера. */
function mergeRows<T extends { id: string; updatedAt: number }>(mine: T[], theirs: T[]): T[] {
  const rows = new Map(mine.map((row) => [row.id, row]))
  for (const row of theirs) {
    const own = rows.get(row.id)
    if (!own || row.updatedAt > own.updatedAt) rows.set(row.id, row)
  }
  return [...rows.values()]
}

export type RestoreMode = 'replace' | 'merge'

/** Возвращает прежние данные, чтобы восстановление можно было отменить. */
export async function restoreAll(data: BackupData, mode: RestoreMode): Promise<BackupData> {
  return db.transaction('rw', tables, async () => {
    const before = await readAll()
    const copy = structuredClone(data)
    if (mode === 'replace') await writeAll(repair(copy))
    else {
      const mine = structuredClone(before)
      const last = new Map(mine.counters.map((c) => [c.id, c.last]))
      for (const c of copy.counters) last.set(c.id, Math.max(last.get(c.id) ?? 0, c.last))
      await writeAll(
        repair({
          projects: mergeRows(mine.projects, copy.projects),
          tasks: mergeRows(mine.tasks, copy.tasks),
          notes: mergeRows(mine.notes, copy.notes),
          counters: [...last].map(([id, value]) => ({ id, last: value })),
          vaults: mergeRows(mine.vaults, copy.vaults),
          secrets: mergeRows(mine.secrets, copy.secrets),
        }),
      )
    }
    return before
  })
}

export const undoRestore = (before: BackupData) => writeAll(before)
