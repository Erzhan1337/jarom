import { ref } from 'vue'

const pad = (n: number) => String(n).padStart(2, '0')

export function toDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function fromDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y!, m! - 1, d)
}

export function addDays(day: string, count: number): string {
  const date = fromDay(day)
  date.setDate(date.getDate() + count)
  return toDay(date)
}

export function nextMonday(day: string): string {
  const weekday = fromDay(day).getDay()
  return addDays(day, ((8 - weekday) % 7) || 7)
}

/** Сегодняшняя дата. Обновляется сама, если вкладка открыта через полночь. */
export const today = ref(toDay(new Date()))
const refresh = () => (today.value = toDay(new Date()))
setInterval(refresh, 30_000)
document.addEventListener('visibilitychange', refresh)

const short = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short' })
const withYear = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', year: 'numeric' })
const long = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' })
const moment = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function relative(day: string, now: string): string | undefined {
  if (day === now) return 'Сегодня'
  if (day === addDays(now, 1)) return 'Завтра'
  if (day === addDays(now, -1)) return 'Вчера'
}

export function formatDay(day: string, now: string): string {
  return relative(day, now) ?? (day.slice(0, 4) === now.slice(0, 4) ? short : withYear).format(fromDay(day))
}

export function formatDayLong(day: string, now?: string): string {
  const text = long.format(fromDay(day))
  const name = now && relative(day, now)
  return name ? `${name}, ${text}` : text[0]!.toUpperCase() + text.slice(1)
}

export const formatMoment = (time: number) => moment.format(time)
