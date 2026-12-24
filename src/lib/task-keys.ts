import { taskById } from '@/db/tasks'
import { pickDue, pickPriority, pickStatus, removeTask, toggleDone } from './task-actions'

/** Клавиши для списка и доски. Колонка доски помечена data-column. */
export function onTaskKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  const link = event.target as HTMLElement
  if (!link.matches('[data-row]')) return
  const row = link.closest<HTMLElement>('[data-task]')!
  const id = row.dataset.task!
  const task = taskById.value.get(id)
  const container = event.currentTarget as HTMLElement
  const column = link.closest<HTMLElement>('[data-column]')
  const links = [...(column ?? container).querySelectorAll<HTMLElement>('[data-row]')]
  const index = links.indexOf(link)
  if (!task) return

  const sideways = (step: number) => {
    const columns = [...container.querySelectorAll<HTMLElement>('[data-column]')]
    for (let i = columns.indexOf(column!) + step; columns[i]; i += step) {
      const cards = columns[i]!.querySelectorAll<HTMLElement>('[data-row]')
      if (cards.length) return cards[Math.min(index, cards.length - 1)]!.focus()
    }
  }

  const actions: Record<string, () => void> = {
    ArrowDown: () => links[index + 1]?.focus(),
    ArrowUp: () => links[index - 1]?.focus(),
    ...(column && { ArrowRight: () => sideways(1), ArrowLeft: () => sideways(-1) }),
    KeyS: () => pickStatus(link, task),
    KeyP: () => pickPriority(link, task),
    KeyD: () => pickDue(link, task),
    Space: () => void toggleDone(task),
    Delete: () => void removeTask(task),
  }
  const action = actions[event.code]
  if (!action) return
  event.preventDefault()
  action()
}
