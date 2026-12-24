import type { Priority, Project } from '@/db/types'
import { addDays, fromDay, toDay } from './dates'

export type CaptureKind = 'task' | 'note'

export interface Mark {
  kind: 'priority' | 'due' | 'project' | 'tag'
  /** Кусок текста, который распознан и уйдёт из названия. */
  raw: string
  value: string
}

export interface Captured {
  title: string
  rest: string
  marks: Mark[]
}

const PRIORITY_WORDS: Record<string, Priority> = {
  urgent: 'urgent', срочно: 'urgent', срочный: 'urgent', '1': 'urgent',
  high: 'high', высокий: 'high', важно: 'high', '2': 'high',
  medium: 'medium', средний: 'medium', '3': 'medium',
  low: 'low', низкий: 'low', '4': 'low',
}

const WEEKDAYS: [RegExp, number][] = [
  [/^(понедельник|пн$|monday)/, 1], [/^(вторник|вт$|tuesday)/, 2], [/^(сред|ср$|wednesday)/, 3], [/^(четверг|чт$|thursday)/, 4],
  [/^(пятниц|пт$|friday)/, 5], [/^(суббот|сб$|saturday)/, 6], [/^(воскресень|вс$|sunday)/, 0],
]

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'ма', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

const START = '(?<=^|\\s)'
const END = '(?=$|[\\s,.;:!?)])'
const rule = (body: string) => new RegExp(START + body + END, 'iu')

const PREPOSITION = '(?:до|к|ко|на|в|во|by|on)\\s+'
const FULL_DAYS = 'понедельник[ау]?|вторник[ау]?|четверг[ау]?|пятниц[аеуы]|суббот[аеуы]|воскресенье|воскресенья|воскресенью|monday|tuesday|wednesday|thursday|friday|saturday|sunday'

/** Каждое правило находит дату в строке или отказывается, если такой даты нет. */
const DATE_RULES: [RegExp, (match: RegExpExecArray, now: string) => string | undefined][] = [
  [rule(`(?:${PREPOSITION})?(сегодня|завтра|послезавтра|today|tomorrow)`), ([, word], now) =>
    addDays(now, { сегодня: 0, today: 0, завтра: 1, tomorrow: 1, послезавтра: 2 }[word!.toLowerCase()]!)],
  [rule('через\\s+(?:(\\d{1,3})\\s+)?(день|дня|дней|недел[юиь]|месяц|месяца|месяцев)'), ([, count, unit], now) => {
    const n = Number(count ?? 1)
    if (/^д/i.test(unit!)) return addDays(now, n)
    if (/^н/i.test(unit!)) return addDays(now, n * 7)
    const target = fromDay(now)
    const day = target.getDate()
    target.setDate(1)
    target.setMonth(target.getMonth() + n)
    // 31 января плюс месяц это конец февраля, а не март.
    target.setDate(Math.min(day, new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()))
    return toDay(target)
  }],
  // «Среда» и сокращения только с предлогом: «среда разработки» это не дата.
  [rule(`(?:(?:${PREPOSITION})(сред[ауеы]|пн|вт|ср|чт|пт|сб|вс)|(?:${PREPOSITION})?(${FULL_DAYS}))`), ([, short, full], now) => {
    const word = (short ?? full)!.toLowerCase()
    const target = WEEKDAYS.find(([pattern]) => pattern.test(word))![1]
    return addDays(now, (target - fromDay(now).getDay() + 7) % 7 || 7)
  }],
  [rule(`(?:${PREPOSITION})?(\\d{4})-(\\d{2})-(\\d{2})`), ([, y, m, d]) => exactDay(Number(y), Number(m), Number(d))],
  [rule(`(?:${PREPOSITION})?(\\d{1,2})\\.(\\d{2})(?:\\.(\\d{4}))?`), ([, d, m, y], now) => dayOf(now, Number(d), Number(m), y)],
  [rule(`(?:${PREPOSITION})?(\\d{1,2})\\s+(январ|феврал|март|апрел|ма|июн|июл|август|сентябр|октябр|ноябр|декабр)[яа]`), ([, d, name], now) =>
    dayOf(now, Number(d), MONTHS.findIndex((month) => month === 'ма' ? name!.toLowerCase() === 'ма' : name!.toLowerCase().startsWith(month)) + 1)],
]

function exactDay(year: number, month: number, day: number): string | undefined {
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? toDay(date) : undefined
}

/** День без года: ближайший в будущем. */
function dayOf(now: string, day: number, month: number, year?: string): string | undefined {
  if (year) return exactDay(Number(year), month, day)
  const thisYear = Number(now.slice(0, 4))
  const result = exactDay(thisYear, month, day)
  return result && result < now ? exactDay(thisYear + 1, month, day) : result
}

const slug = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

export function findProject<T extends Pick<Project, 'name' | 'key'>>(name: string, projects: T[]): T | undefined {
  const wanted = slug(name)
  if (!wanted) return undefined
  return (
    projects.find((p) => p.key.toLowerCase() === wanted) ??
    projects.find((p) => slug(p.name) === wanted) ??
    projects.find((p) => slug(p.name).startsWith(wanted)) ??
    projects.find((p) => p.name.split(/[^\p{L}\p{N}]+/u).some((word) => slug(word).startsWith(wanted)))
  )
}

/** Как написать проект после @, чтобы разбор нашёл именно его. */
export function projectMention(project: Project, projects: Project[]): string {
  const name = project.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
  return findProject(name, projects) === project ? name : project.key
}

/**
 * Разбирает первую строку: «Починить вход !high #backend @api завтра».
 * ignored содержит куски, которые попросили оставить обычным текстом.
 */
export function parseCapture(text: string, kind: CaptureKind, projects: Project[], now: string, ignored: ReadonlySet<string> = new Set()): Captured {
  const [first = '', ...others] = text.trim().split('\n')
  const rest = others.join('\n').replace(/^\n+/, '')
  // Начало блока кода: #include и @decorator внутри него ничего не значат.
  if (/^\s*(```|~~~)/.test(first)) return { title: first, rest, marks: [] }

  const marks: (Mark & { from: number })[] = []
  const free = (from: number, raw: string) => !ignored.has(raw) && !marks.some((m) => from < m.from + m.raw.length && m.from < from + raw.length)
  const add = (mark: Mark, from: number) => free(from, mark.raw) && marks.push({ ...mark, from })

  for (const match of first.matchAll(new RegExp(`${START}#([\\p{L}\\p{N}_-]*\\p{L}[\\p{L}\\p{N}_-]*)${END}`, 'giu'))) {
    if (!marks.some((m) => m.value.toLowerCase() === match[1]!.toLowerCase())) add({ kind: 'tag', raw: match[0], value: match[1]! }, match.index)
  }
  for (const match of first.matchAll(new RegExp(`${START}@([\\p{L}\\p{N}_-]+)${END}`, 'giu'))) {
    const project = findProject(match[1]!, projects)
    if (project && !marks.some((m) => m.kind === 'project')) add({ kind: 'project', raw: match[0], value: project.id }, match.index)
  }
  if (kind === 'task') {
    for (const match of first.matchAll(new RegExp(`${START}!([\\p{L}\\d]+)${END}`, 'giu'))) {
      const priority = PRIORITY_WORDS[match[1]!.toLowerCase()]
      if (priority && !marks.some((m) => m.kind === 'priority')) add({ kind: 'priority', raw: match[0], value: priority }, match.index)
    }
    for (const [pattern, toDate] of DATE_RULES) {
      const match = pattern.exec(first)
      const due = match && toDate(match, now)
      if (match && due && free(match.index, match[0])) {
        add({ kind: 'due', raw: match[0], value: due }, match.index)
        break
      }
    }
  }

  marks.sort((a, b) => a.from - b.from)
  let title = ''
  let at = 0
  for (const mark of marks) {
    title += first.slice(at, mark.from)
    at = mark.from + mark.raw.length
  }
  title += first.slice(at)
  return {
    title: marks.length ? title.replace(/\s+/g, ' ').replace(/ (?=[,.;:!?)])/g, '').trim().replace(/[,;:]+$/, '') : title,
    rest,
    marks: marks.map(({ kind, raw, value }) => ({ kind, raw, value })),
  }
}
