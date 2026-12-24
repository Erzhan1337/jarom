import { shallowRef, type Component } from 'vue'

export interface PickerOption<T = unknown> {
  value: T
  label: string
  icon?: Component
  iconProps?: Record<string, unknown>
  hint?: string
}

interface PickerState {
  anchor: HTMLElement
  options: PickerOption[]
  current: unknown
  pick: (value: unknown) => void
}

/** Одно меню выбора на всё приложение: в списке на сотни строк не нужно меню в каждой. */
export const picker = shallowRef<PickerState>()

export function openPicker<T>(anchor: HTMLElement, options: PickerOption<T>[], current: T, pick: (value: T) => void) {
  picker.value = { anchor, options, current, pick: pick as (value: unknown) => void }
}
