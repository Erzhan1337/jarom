import { describe, expect, it } from 'vitest'
import { KEY_PATTERN, suggestKey, uniqueKey } from '../project-key'

describe('suggestKey', () => {
  it.each([
    ['Backend', 'BAC'],
    ['Интернет магазин', 'IM'],
    ['Личный кабинет клиента', 'LKK'],
    ['Щит', 'SCH'],
    ['2026 отчёты', 'OTC'],
    ['X', 'XP'],
    ['', 'PRJ'],
    ['🚀', 'PRJ'],
  ])('%s → %s', (name, key) => {
    expect(suggestKey(name)).toBe(key)
    expect(key).toMatch(KEY_PATTERN)
  })
})

describe('uniqueKey', () => {
  it('не трогает свободный ключ', () => expect(uniqueKey('API', ['WEB'])).toBe('API'))
  it('подбирает следующий номер', () => expect(uniqueKey('API', ['API', 'API2'])).toBe('API3'))
  it('не выходит за допустимую длину', () => {
    const key = uniqueKey('ABCDEF', ['ABCDEF'])
    expect(key).toBe('ABCDE2')
    expect(key).toMatch(KEY_PATTERN)
  })
})
