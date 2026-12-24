import { PRIORITIES, STATUSES, type Priority, type Project, type Status, type Task } from '@/db/types'
import { formatDayLong } from './dates'

export const TASK_VIEWS = {
  list: 'Список',
  board: 'Доска',
  today: 'Сегодня',
  upcoming: 'Предстоящие',
  overdue: 'Просроченные',
  archive: 'Архив',
} as const
export type TaskView = keyof typeof TASK_VIEWS

export const GROUPINGS = { status: 'По статусу', project: 'По проекту', priority: 'По приоритету', none: 'Без группировки' } as const
export type Grouping = keyof typeof GROUPINGS

export const SORTINGS = {
  priority: 'По приоритету',
  due: 'По сроку',
  updated: 'Недавно изменённые',
  created: 'Недавно созданные',
  title: 'По названию',
  manual: 'Как на доске',
} as const
export type Sorting = keyof typeof SORTINGS

export interface TaskFilter {
  text: string
  statuses: Status[]
  priorities: Priority[]
  tags: string[]
}

export interface TaskGroup {
  key: string
  label: string
  tasks: Task[]
  status?: Status
  priority?: Priority
  project?: Project
  danger?: boolean
}

export const statusNames = Object.keys(STATUSES) as Status[]
export const priorityNames = Object.keys(PRIORITIES) as Priority[]

export const isOverdue = (task: Task, now: string) => !!task.due && task.due < now && task.status !== 'done'

/** Попадает ли задача в представление. В сроках завершённые не мешают. */
export function inView(task: Task, view: TaskView, now: string): boolean {
  if (view === 'archive') return !!task.archivedAt
  if (task.archivedAt) return false
  if (view === 'list' || view === 'board') return true
  if (!task.due || task.status === 'done') return false
  if (view === 'overdue') return task.due < now
  // Просроченное тоже нужно сделать сегодня, поэтому оно видно и здесь.
  return view === 'today' ? task.due <= now : task.due > now
}

export function matchesFilter(task: Task, filter: TaskFilter, key: string): boolean {
  if (filter.statuses.length && !filter.statuses.includes(task.status)) return false
  if (filter.priorities.length && !filter.priorities.includes(task.priority)) return false
  if (filter.tags.length && !filter.tags.some((tag) => task.tags.includes(tag))) return false
  const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const haystack = `${key} ${task.title} ${task.description} ${task.tags.join(' ')}`.toLowerCase()
  return words.every((word) => haystack.includes(word))
}

const byPriority = (a: Task, b: Task) => priorityNames.indexOf(a.priority) - priorityNames.indexOf(b.priority)
const byDue = (a: Task, b: Task) => (a.due ?? '9999').localeCompare(b.due ?? '9999')
const byOrder = (a: Task, b: Task) => a.order - b.order || b.createdAt - a.createdAt

const comparators: Record<Sorting, (a: Task, b: Task) => number> = {
  priority: (a, b) => byPriority(a, b) || byDue(a, b) || byOrder(a, b),
  due: (a, b) => byDue(a, b) || byPriority(a, b) || byOrder(a, b),
  updated: (a, b) => b.updatedAt - a.updatedAt,
  created: (a, b) => b.createdAt - a.createdAt,
  title: (a, b) => a.title.localeCompare(b.title, 'ru', { numeric: true }),
  manual: byOrder,
}

export function sortTasks(list: Task[], view: TaskView, sorting: Sorting): Task[] {
  if (view === 'archive') return [...list].sort((a, b) => b.archivedAt! - a.archivedAt!)
  if (view === 'board') return [...list].sort(byOrder)
  return [...list].sort(comparators[view === 'list' ? sorting : 'due'])
}

export function groupTasks(list: Task[], view: TaskView, grouping: Grouping, projects: Project[], now: string): TaskGroup[] {
  const bucket = <K>(make: (task: Task) => K) => {
    const map = new Map<K, Task[]>()
    for (const task of list) {
      const key = make(task)
      const tasks = map.get(key)
      if (tasks) tasks.push(task)
      else map.set(key, [task])
    }
    return map
  }
  let groups: TaskGroup[]

  if (view === 'today') {
    groups = [
      { key: 'overdue', label: 'Просрочено', danger: true, tasks: list.filter((t) => t.due! < now) },
      { key: 'today', label: 'Сегодня', tasks: list.filter((t) => t.due === now) },
    ]
  } else if (view === 'upcoming') {
    groups = [...bucket((t) => t.due!)].map(([day, tasks]) => ({ key: day, label: formatDayLong(day, now), tasks }))
  } else if (view !== 'list' || grouping === 'none') {
    groups = [{ key: 'all', label: '', tasks: list }]
  } else if (grouping === 'status') {
    const map = bucket((t) => t.status)
    // Сверху то, что уже в работе: ради этого список и открывают.
    const order: Status[] = ['progress', 'review', 'todo', 'backlog', 'done']
    groups = order.map((status) => ({ key: status, label: STATUSES[status], status, tasks: map.get(status) ?? [] }))
  } else if (grouping === 'priority') {
    const map = bucket((t) => t.priority)
    groups = priorityNames.map((priority) => ({ key: priority, label: PRIORITIES[priority], priority, tasks: map.get(priority) ?? [] }))
  } else {
    const map = bucket((t) => t.projectId ?? '')
    groups = [
      ...projects.map((project) => ({ key: project.id, label: project.name, project, tasks: map.get(project.id) ?? [] })),
      { key: 'none', label: 'Без проекта', tasks: map.get('') ?? [] },
    ]
  }
  return groups.filter((group) => group.tasks.length)
}
