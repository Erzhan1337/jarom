import { onScopeDispose, shallowReactive } from 'vue'

export interface Hotkey {
  /** Модификаторы и KeyboardEvent.code: 'Alt+KeyP'. Код не зависит от раскладки. */
  combo: string
  label: string
  group: string
  run: () => void
}

type KeyLike = Pick<KeyboardEvent, 'code' | 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>

export const HELP_COMBO = '?'

export function matches(combo: string, e: KeyLike): boolean {
  // «?» в английской раскладке Shift+/, в русской Shift+7, поэтому сверяем и символ, и клавишу.
  if (combo === HELP_COMBO) {
    return !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '?' || (e.shiftKey && e.code === 'Slash'))
  }
  const parts = combo.split('+')
  const code = parts.pop()
  return (
    e.code === code &&
    e.altKey === parts.includes('Alt') &&
    e.shiftKey === parts.includes('Shift') &&
    (e.ctrlKey || e.metaKey) === parts.includes('Ctrl')
  )
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function comboKeys(combo: string): string[] {
  const names: Record<string, string> = isMac
    ? { Ctrl: '⌘', Alt: '⌥', Shift: '⇧', Escape: 'Esc' }
    : { Escape: 'Esc' }
  return combo.split('+').map((part) => names[part] ?? part.replace(/^(Key|Digit)/, '').replace('Space', 'Пробел').replace('Slash', '/'))
}

export const hotkeys = shallowReactive<Hotkey[]>([])

export function useHotkeys(list: Hotkey[]) {
  hotkeys.push(...list)
  onScopeDispose(() => {
    for (const item of list) hotkeys.splice(hotkeys.indexOf(item), 1)
  })
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && !!target.closest('input, textarea, select, [contenteditable="true"]')
}

export function listenHotkeys() {
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.isComposing) return
    const hit = hotkeys.find((h) => matches(h.combo, e))
    if (!hit) return
    const hasModifier = e.altKey || e.ctrlKey || e.metaKey
    if (!hasModifier && isTyping(e.target)) return
    e.preventDefault()
    // Под открытым окном или меню действие было бы не видно.
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
    hit.run()
  })
}
