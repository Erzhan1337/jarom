import { Archive, ArchiveRestore, Copy, CopyPlus, Pin, PinOff, Star, StarOff, Trash2, Undo2 } from '@lucide/vue'
import type { Note, NotePatch } from '@/db/types'
import { noteById, removeForever, writeNote } from '@/db/notes'
import { router } from '@/router'
import { confirmAction } from './confirm'
import type { MenuEntry } from './menu'
import { noteTitle } from './note-text'
import { prefs } from './prefs'
import { attempt, copyText, toast } from './toast'
import { ui } from './ui'

/** Новые заметки, которых ещё нет в базе, и с чем их создавать. */
export const drafts = new Map<string, NotePatch>()

export const changeNote = (id: string, patch: NotePatch) =>
  attempt(() => writeNote(id, patch, drafts.get(id)), 'Не удалось сохранить заметку')

export function openNote(id: string, focus = false) {
  ui.focusEditor = focus
  const note = noteById.value.get(id)
  // Архив и корзина живут в своих представлениях, в общем списке такой заметки нет.
  const view = note?.deletedAt ? 'trash' : note?.archivedAt ? 'archive' : 'all'
  void router.push({ path: `/notes/${view}`, query: { note: id } })
}

export async function newNote(create: NotePatch = {}) {
  const id = crypto.randomUUID()
  drafts.set(id, { projectId: prefs.scope, ...create })
  // Название уже введено, значит, терять есть что.
  if (create.title) await changeNote(id, {})
  openNote(id, true)
}

export async function trashNote(note: Note) {
  await changeNote(note.id, { deletedAt: Date.now() })
  toast(`«${noteTitle(note)}» в корзине`, {
    action: { label: 'Вернуть', run: () => void changeNote(note.id, { deletedAt: null }) },
  })
}

async function archive(note: Note) {
  await changeNote(note.id, { archivedAt: Date.now() })
  toast(`«${noteTitle(note)}» в архиве`, {
    action: { label: 'Вернуть', run: () => void changeNote(note.id, { archivedAt: null }) },
  })
}

export async function restoreNote(note: Note) {
  await changeNote(note.id, { deletedAt: null })
  toast(note.archivedAt ? 'Заметка возвращена в архив' : 'Заметка возвращена')
}

export async function eraseNotes(list: Note[]) {
  const one = list.length === 1
  const yes = await confirmAction({
    title: one ? 'Удалить заметку навсегда?' : `Удалить навсегда заметок: ${list.length}?`,
    text: one ? `«${noteTitle(list[0]!)}» нельзя будет вернуть.` : 'Вернуть их будет нельзя.',
    action: 'Удалить навсегда',
  })
  if (!yes) return
  for (const { id } of list) drafts.delete(id)
  await attempt(() => removeForever(list.map((n) => n.id)), 'Не удалось удалить')
}

async function duplicate(note: Note) {
  const { id: _, createdAt: _c, updatedAt: _u, ...rest } = note
  const id = crypto.randomUUID()
  await attempt(
    () => writeNote(id, {}, { ...rest, title: note.title && `${note.title} (копия)`, tags: [...note.tags], taskIds: [...note.taskIds], pinned: false }),
    'Не удалось создать копию',
  )
  openNote(id)
}

export function noteMenu(note: Note): MenuEntry[] {
  if (note.deletedAt) {
    return [
      { label: 'Вернуть', icon: Undo2, run: () => void restoreNote(note) },
      { label: 'Удалить навсегда', icon: Trash2, danger: true, run: () => void eraseNotes([note]) },
    ]
  }
  return [
    { label: note.pinned ? 'Открепить' : 'Закрепить', icon: note.pinned ? PinOff : Pin, run: () => void changeNote(note.id, { pinned: !note.pinned }) },
    { label: note.favorite ? 'Убрать из избранного' : 'В избранное', icon: note.favorite ? StarOff : Star, run: () => void changeNote(note.id, { favorite: !note.favorite }) },
    'separator',
    { label: 'Скопировать текст', icon: Copy, run: () => void copyText(note.body) },
    { label: 'Создать копию', icon: CopyPlus, run: () => void duplicate(note) },
    'separator',
    note.archivedAt
      ? { label: 'Вернуть из архива', icon: ArchiveRestore, run: () => void changeNote(note.id, { archivedAt: null }) }
      : { label: 'В архив', icon: Archive, run: () => void archive(note) },
    { label: 'В корзину', icon: Trash2, danger: true, run: () => void trashNote(note) },
  ]
}
