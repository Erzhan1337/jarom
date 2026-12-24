import { describe, expect, it } from 'vitest'
import { normalizeUrl } from '../url'

describe('normalizeUrl', () => {
  it.each([
    ['', ''],
    ['github.com/a/b', 'https://github.com/a/b'],
    ['https://example.com', 'https://example.com'],
    ['https://example.com/docs/', 'https://example.com/docs/'],
    ['localhost:5173', 'http://localhost:5173'],
    ['192.168.0.10:8080/admin', 'http://192.168.0.10:8080/admin'],
    ['  staging.example.com?x=1  ', 'https://staging.example.com/?x=1'],
    ['https://example.com/?next=/', 'https://example.com/?next=/'],
  ])('%s → %s', (input, output) => expect(normalizeUrl(input)).toBe(output))

  it.each(['javascript:alert(1)', 'javascript://x/%0aalert(1)', 'ftp://host/file', 'два слова'])(
    'отклоняет %s',
    (input) => expect(normalizeUrl(input)).toBeNull(),
  )
})
