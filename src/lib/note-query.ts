import type { Note } from '@/db/types'

export const NOTE_VIEWS = { all: 'Все', favorites: 'Избранное', archive: 'Архив', trash: 'Корзина' } as const
export type NoteView = keyof typeof NOTE_VIEWS

export interface NoteFilter {
  text: string
  category: string
  tags: string[]
}

export function noteInView(note: Note, view: NoteView): boolean {
  if (view === 'trash') return !!note.deletedAt
  if (note.deletedAt) return false
  if (view === 'archive') return !!note.archivedAt
  return !note.archivedAt && (view === 'all' || note.favorite)
}

export function noteMatches(note: Note, filter: NoteFilter): boolean {
  if (filter.category && note.category !== filter.category) return false
  if (filter.tags.length && !filter.tags.some((tag) => note.tags.includes(tag))) return false
  const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = `${note.title}\n${note.body}\n${note.category} ${note.tags.join(' ')}`.toLowerCase()
  return words.every((word) => text.includes(word))
}

export function sortNotes(list: Note[], view: NoteView): Note[] {
  if (view === 'trash') return [...list].sort((a, b) => b.deletedAt! - a.deletedAt!)
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
}
