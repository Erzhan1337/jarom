import { reactive } from 'vue'
import type { Priority } from '@/db/types'
import { db } from '@/db'
import { projects } from '@/db/projects'
import { writeNote } from '@/db/notes'
import { createTask, taskKey } from '@/db/tasks'
import { parseCapture, type Captured, type CaptureKind } from './capture-parse'
import { today } from './dates'
import { openNote } from './note-actions'
import { openTask } from './task-actions'
import { attempt, toast } from './toast'

/** Черновик живёт, пока открыта вкладка: случайный Escape не должен терять текст. */
export const captureDraft = reactive({ text: '', ignored: new Set<string>(), useScope: true })

export function clearCapture() {
  captureDraft.text = ''
  captureDraft.ignored.clear()
  captureDraft.useScope = true
}

export const parse = (text: string, kind: CaptureKind, ignored?: ReadonlySet<string>) =>
  parseCapture(text, kind, projects.value ?? [], today.value, ignored)

export const isEmpty = ({ title, rest }: Captured) => !title.trim() && !rest.trim()

const valueOf = (captured: Captured, kind: Captured['marks'][number]['kind']) => captured.marks.find((m) => m.kind === kind)?.value

/** Создаёт запись. fallbackProject: выбранный сейчас проект, если в тексте нет своего. */
export async function saveCapture(kind: CaptureKind, captured: Captured, fallbackProject: string | null, open = false): Promise<boolean> {
  const tags = captured.marks.filter((m) => m.kind === 'tag').map((m) => m.value)
  const projectId = valueOf(captured, 'project') ?? fallbackProject
  if (kind === 'note') {
    const id = crypto.randomUUID()
    const body = [captured.title, captured.rest].filter((part) => part.trim()).join('\n')
    const saved = await attempt(() => writeNote(id, { body }, { tags, projectId }), 'Не удалось создать заметку')
    if (!saved) return false
    if (open) openNote(id, true)
    else toast('Заметка создана', { action: { label: 'Открыть', run: () => openNote(id) } })
    return true
  }
  const title = captured.title.trim() || captured.rest.trim().split('\n')[0]!
  const id = await attempt(
    () =>
      createTask({
        title,
        description: captured.rest,
        projectId,
        tags,
        priority: valueOf(captured, 'priority') as Priority | undefined,
        due: valueOf(captured, 'due'),
      }),
    'Не удалось создать задачу',
  )
  if (!id) return false
  if (open) openTask(id)
  else {
    // Список обновится чуть позже, поэтому номер берём прямо из базы.
    const task = await db.tasks.get(id)
    toast(task ? `${taskKey(task)} создана` : 'Задача создана', { action: { label: 'Открыть', run: () => openTask(id) } })
  }
  return true
}
