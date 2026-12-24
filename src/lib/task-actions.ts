import { Archive, ArchiveRestore, CalendarDays, Check, Copy, CopyPlus, FolderKanban, SquareArrowOutUpRight, Trash2 } from '@lucide/vue'
import { PRIORITIES, STATUSES, type Priority, type Status, type Task, type TaskPatch } from '@/db/types'
import { projects } from '@/db/projects'
import { createTask, deleteTask, putBack, setArchived, taskKey, updateTask } from '@/db/tasks'
import PriorityIcon from '@/components/PriorityIcon.vue'
import ProjectMark from '@/components/ProjectMark.vue'
import StatusIcon from '@/components/StatusIcon.vue'
import { router } from '@/router'
import { addDays, formatDay, nextMonday, today } from './dates'
import { rememberFocus } from './keep-focus'
import type { MenuEntry } from './menu'
import { openPicker } from './picker'
import { attempt, copyText, toast } from './toast'
import { priorityNames, statusNames } from './task-query'

export async function changeTask(id: string, patch: TaskPatch) {
  const restoreFocus = rememberFocus(id)
  await attempt(() => updateTask(id, patch), 'Не удалось сохранить задачу')
  void restoreFocus()
}

const undo = (snapshot: Task[]) => ({
  label: 'Вернуть',
  run: () => void attempt(() => putBack(snapshot), 'Не удалось вернуть задачу'),
})

export function openTask(id: string) {
  const route = router.currentRoute.value
  const path = route.path === '/' || route.path.startsWith('/tasks/') ? route.path : '/tasks/list'
  void router.push({ path, query: { task: id } })
}

export async function toggleDone(task: Task) {
  const done = task.status !== 'done'
  await changeTask(task.id, { status: done ? 'done' : 'todo' })
  if (done) toast(`${taskKey(task)} завершена`, { action: undo([task]) })
}

export async function removeTask(task: Task) {
  const key = taskKey(task)
  const restoreFocus = rememberFocus(task.id)
  const removed = await attempt(() => deleteTask(task.id), 'Не удалось удалить задачу')
  if (!removed?.length) return
  void restoreFocus()
  const route = router.currentRoute.value
  if (removed.some((t) => t.id === route.query.task)) void router.replace({ path: route.path })
  toast(removed.length > 1 ? `${key} удалена вместе с подзадачами` : `${key} удалена`, { action: undo(removed) })
}

export async function archiveTasks(list: Task[]) {
  const ok = await attempt(async () => {
    await setArchived(list.map((t) => t.id), true)
    return true
  }, 'Не удалось отправить в архив')
  if (ok) toast(list.length === 1 ? `${taskKey(list[0]!)} в архиве` : `Отправлено в архив: ${list.length}`, { action: undo(list) })
}

async function unarchive(task: Task) {
  await attempt(() => setArchived([task.id], false), 'Не удалось вернуть из архива')
  toast(`${taskKey(task)} снова в списке`)
}

async function duplicate(task: Task) {
  const id = await attempt(
    () =>
      createTask(
        {
          title: task.title,
          description: task.description,
          projectId: task.projectId,
          parentId: task.parentId,
          status: task.status === 'done' ? 'todo' : task.status,
          priority: task.priority,
          tags: task.tags,
          due: task.due,
          links: task.links,
          checklist: task.checklist.map((item) => ({ ...item, id: crypto.randomUUID(), done: false })),
        },
        { after: task.id },
      ),
    'Не удалось создать копию',
  )
  if (id) toast('Копия создана', { action: { label: 'Открыть', run: () => openTask(id) } })
}

export function pickStatus(anchor: HTMLElement, task: Task) {
  const options = statusNames.map((value) => ({ value, label: STATUSES[value], icon: StatusIcon, iconProps: { status: value } }))
  openPicker<Status>(anchor, options, task.status, (status) => void changeTask(task.id, { status }))
}

export function pickPriority(anchor: HTMLElement, task: Task) {
  const options = priorityNames.map((value) => ({ value, label: PRIORITIES[value], icon: PriorityIcon, iconProps: { priority: value } }))
  openPicker<Priority>(anchor, options, task.priority, (priority) => void changeTask(task.id, { priority }))
}

export function pickDue(anchor: HTMLElement, task: Task) {
  const now = today.value
  const monday = nextMonday(now)
  const options = [
    { value: now, label: 'Сегодня' },
    { value: addDays(now, 1), label: 'Завтра' },
    { value: monday, label: 'В понедельник', hint: formatDay(monday, now) },
    { value: addDays(now, 7), label: 'Через неделю', hint: formatDay(addDays(now, 7), now) },
    { value: null, label: 'Без срока' },
  ].filter((option, i, all) => all.findIndex((o) => o.value === option.value) === i)
  openPicker<string | null>(anchor, options, task.due, (due) => void changeTask(task.id, { due }))
}

export function pickProject(anchor: HTMLElement, task: Task) {
  const options = [
    { value: null as string | null, label: 'Без проекта' },
    ...(projects.value ?? []).map((p) => ({ value: p.id as string | null, label: p.name, icon: ProjectMark, iconProps: { project: p } })),
  ]
  openPicker<string | null>(anchor, options, task.projectId, (projectId) => void changeTask(task.id, { projectId }))
}

/** Пункты с выбором рядом с задачей появляются, только если есть anchor. */
export function taskMenu(task: Task, anchor?: HTMLElement): MenuEntry[] {
  const key = taskKey(task)
  // Меню закрывается и возвращает фокус, только потом можно открыть следующее.
  const later = (open: (anchor: HTMLElement, task: Task) => void) => () => void setTimeout(() => open(anchor!, task), 60)
  return [
    { label: 'Открыть', icon: SquareArrowOutUpRight, run: () => openTask(task.id) },
    { label: task.status === 'done' ? 'Вернуть в работу' : 'Завершить', icon: Check, run: () => void toggleDone(task) },
    'separator',
    ...(anchor
      ? [
          { label: 'Срок…', icon: CalendarDays, run: later(pickDue) },
          // Подзадача всегда в проекте родителя.
          ...(task.parentId ? [] : [{ label: 'Проект…', icon: FolderKanban, run: later(pickProject) }]),
          'separator' as const,
        ]
      : []),
    { label: `Скопировать ${key}`, icon: Copy, run: () => void copyText(key) },
    { label: 'Скопировать название', icon: Copy, run: () => void copyText(task.title) },
    { label: 'Создать копию', icon: CopyPlus, run: () => void duplicate(task) },
    'separator',
    task.archivedAt
      ? { label: 'Вернуть из архива', icon: ArchiveRestore, run: () => void unarchive(task) }
      : { label: 'В архив', icon: Archive, run: () => void archiveTasks([task]) },
    { label: 'Удалить', icon: Trash2, danger: true, run: () => void removeTask(task) },
  ]
}
