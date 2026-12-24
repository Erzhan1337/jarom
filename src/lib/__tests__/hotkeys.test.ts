import { describe, expect, it } from 'vitest'
import { comboKeys, matches } from '../hotkeys'

const event = (e: Partial<Parameters<typeof matches>[1]>) => ({
  code: '', key: '', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...e,
})

describe('matches', () => {
  it('срабатывает в русской раскладке', () => {
    expect(matches('Alt+KeyP', event({ code: 'KeyP', key: 'з', altKey: true }))).toBe(true)
  })
  it('не путает AltGr (Ctrl+Alt) с Alt', () => {
    expect(matches('Alt+KeyP', event({ code: 'KeyP', altKey: true, ctrlKey: true }))).toBe(false)
  })
  it('требует точного набора модификаторов', () => {
    expect(matches('Ctrl+KeyB', event({ code: 'KeyB', ctrlKey: true, shiftKey: true }))).toBe(false)
  })
  it('принимает Cmd вместо Ctrl', () => {
    expect(matches('Ctrl+KeyB', event({ code: 'KeyB', metaKey: true }))).toBe(true)
  })
  it('открывает справку в обеих раскладках', () => {
    expect(matches('?', event({ code: 'Slash', key: '?', shiftKey: true }))).toBe(true)
    expect(matches('?', event({ code: 'Slash', key: ',', shiftKey: true }))).toBe(true)
    expect(matches('?', event({ code: 'Digit7', key: '?', shiftKey: true }))).toBe(true)
  })
})

it('comboKeys показывает понятные названия', () => {
  expect(comboKeys('Alt+Digit1')).toEqual(['Alt', '1'])
})
