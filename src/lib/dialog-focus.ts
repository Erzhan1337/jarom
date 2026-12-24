import { watch } from 'vue'

/**
 * Окно открывают клавишей, без кнопки, поэтому вернуть фокус на прежнее место нужно самим.
 * after откладывает действие до закрытия: иначе возврат фокуса перебил бы его.
 */
export function useDialogFocus(isOpen: () => boolean) {
  let previous: HTMLElement | null = null
  let pending: (() => void) | undefined

  watch(isOpen, (open) => {
    if (open) previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }, { flush: 'sync' })

  return {
    after: (run: () => void) => (pending = run),
    onClose(event: Event) {
      event.preventDefault()
      if (previous?.isConnected) previous.focus()
      const run = pending
      pending = undefined
      run?.()
    },
  }
}
