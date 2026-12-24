import { computed } from 'vue'
import { db } from './index'
import { liveList } from './live'
import type { Note, NotePatch } from './types'

export const notes = liveList(() => db.notes.toArray())
export const noteById = computed(() => new Map(notes.value?.map((n) => [n.id, n])))

export const allCategories = computed(() =>
  [...new Set((notes.value ?? []).map((n) => n.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')),
)

export const notesOfTask = computed(() => {
  const map = new Map<string, Note[]>()
  for (const note of notes.value ?? []) {
    if (note.deletedAt) continue
    for (const id of note.taskIds) map.set(id, [...(map.get(id) ?? []), note])
  }
  return map
})

/** Заметки, которые можно привязать к задаче: свежие сверху. */
export const allLinkable = computed(() =>
  (notes.value ?? []).filter((n) => !n.deletedAt && !n.archivedAt).sort((a, b) => b.updatedAt - a.updatedAt),
)

const contentFields: (keyof NotePatch)[] = ['title', 'body', 'projectId', 'category', 'tags', 'taskIds']

/**
 * Записывает изменения заметки. Новая заметка появляется в базе только с первым
 * изменением, поэтому открытый и брошенный пустой редактор не оставляет мусора.
 */
export function writeNote(id: string, patch: NotePatch, create?: NotePatch) {
  return db.transaction('rw', db.notes, async () => {
    const now = Date.now()
    const note = await db.notes.get(id)
    if (note) {
      const touched = contentFields.some((field) => field in patch)
      await db.notes.update(id, touched ? { ...patch, updatedAt: now } : patch)
      return true
    }
    if (!create) return false
    await db.notes.add({
      title: '', body: '', projectId: null, category: '', tags: [], taskIds: [], pinned: false, favorite: false,
      archivedAt: null, deletedAt: null, ...create, ...patch, id, createdAt: now, updatedAt: now,
    })
    return true
  })
}

export async function removeForever(ids: string[]) {
  await db.notes.bulkDelete(ids)
}
