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

export async function copyText(text: string, done = 'Скопировано') {
  try {
    await navigator.clipboard.writeText(text)
    toast(done)
  } catch {
    toast('Браузер не дал доступ к буферу обмена', { kind: 'error' })
  }
}
