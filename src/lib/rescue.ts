import { db } from '@/db'
import { writeNote } from '@/db/notes'
import type { NotePatch } from '@/db/types'

const KEY = 'jarom:rescue'

interface Rescue {
  id: string
  title: string
  body: string
  create?: NotePatch
  at: number
}

/**
 * Браузер может закрыть вкладку раньше, чем база допишет последние символы.
 * localStorage пишет сразу, поэтому несохранённый хвост переживает закрытие.
 */
export function keepUnsaved(rescue: Omit<Rescue, 'at'>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...rescue, at: Date.now() }))
  } catch {
    // Места нет: остаётся обычная запись в базу.
  }
}

export const forgetUnsaved = () => localStorage.removeItem(KEY)

export async function restoreUnsaved() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return
    const { id, title, body, create, at } = JSON.parse(raw) as Rescue
    const note = await db.notes.get(id)
    const changed = !note || note.title !== title || note.body !== body
    if (changed && (!note || note.updatedAt <= at)) await writeNote(id, { title, body }, create)
    localStorage.removeItem(KEY)
  } catch (error) {
    // Копию не удаляем: попробуем при следующем запуске.
    console.error('Не удалось вернуть несохранённый текст', error instanceof Error ? error.name : '')
  }
}
