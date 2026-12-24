import { shallowReactive } from 'vue'

export interface Toast {
  id: number
  text: string
  kind: 'ok' | 'info' | 'error'
  action?: { label: string; run: () => void }
}

export const toasts = shallowReactive<Toast[]>([])
const timers = new Map<number, ReturnType<typeof setTimeout>>()
let nextId = 1

export function dismissToast(id: number) {
  holdToast(id)
  const index = toasts.findIndex((t) => t.id === id)
  if (index >= 0) toasts.splice(index, 1)
}

export function holdToast(id: number) {
  clearTimeout(timers.get(id))
  timers.delete(id)
}

export function releaseToast(toast: Toast) {
  holdToast(toast.id)
  const ms = toast.action || toast.kind === 'error' ? 8000 : 2500
  timers.set(toast.id, setTimeout(() => dismissToast(toast.id), ms))
}

export function toast(text: string, options: Partial<Pick<Toast, 'kind' | 'action'>> = {}) {
  const item: Toast = { id: nextId++, text, kind: 'ok', ...options }
  if (toasts.length >= 3) dismissToast(toasts[0]!.id)
  toasts.push(item)
  releaseToast(item)
}

/** Выполняет действие и сообщает об ошибке, чтобы сбой записи не прошёл незамеченным. */
export async function attempt<T>(action: () => Promise<T>, errorText: string): Promise<T | undefined> {
  try {
    return await action()
  } catch (error) {
    console.error(errorText, error instanceof Error ? error.name : '')
    toast(errorText, { kind: 'error' })
  }
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    forgetCopy()
    return true
  } catch {
    toast('Браузер не дал доступ к буферу обмена', { kind: 'error' })
    return false
  }
}

export async function copyText(text: string, done = 'Скопировано') {
  if (await writeClipboard(text)) toast(done)
}

const CLEAR_AFTER = 30_000
let forgetCopy = () => {}

/**
 * Копирует секрет и через полминуты очищает буфер. Если за это время уходили в другое окно, там могли
 * скопировать что-то нужное. Проверить это без разрешения браузера нельзя, поэтому тогда спрашиваем.
 */
export async function copySecret(text: string, done: string) {
  if (!(await writeClipboard(text))) return
  toast(`${done}. Через 30 секунд буфер очистится`)
  const stop = new AbortController()
  let left = false
  let due = false
  const clear = () => {
    stop.abort()
    if (left) toast('Секрет мог остаться в буфере обмена', { kind: 'info', action: { label: 'Очистить', run: () => void copyText('', 'Буфер обмена очищен') } })
    else void copyText('', 'Буфер обмена очищен')
  }
  const timer = setTimeout(() => {
    due = true
    if (document.hasFocus()) clear()
    else left = true
  }, CLEAR_AFTER)
  stop.signal.addEventListener('abort', () => clearTimeout(timer))
  window.addEventListener('blur', () => (left = true), { signal: stop.signal })
  window.addEventListener('focus', () => due && clear(), { signal: stop.signal })
  // В буфере уже что-то другое, очищать нечего.
  document.addEventListener('copy', () => stop.abort(), { signal: stop.signal })
  document.addEventListener('cut', () => stop.abort(), { signal: stop.signal })
  forgetCopy = () => stop.abort()
}
