/**
 * Приводит введённый адрес к полному. Возвращает '' для пустого ввода
 * и null, если это не http(s): так в ссылку не попадёт javascript:.
 */
export function normalizeUrl(input: string): string | null {
  const value = input.trim()
  if (!value) return ''
  if (/\s/.test(value)) return null
  const isLocal = /^(localhost|127\.|10\.|192\.168\.|\[)/i.test(value)
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value)
  try {
    const url = new URL(hasScheme ? value : `${isLocal ? 'http' : 'https'}://${value}`)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.href.replace(/\/$/, url.pathname === '/' && !url.search && !url.hash ? '' : '/')
  } catch {
    return null
  }
}

export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '')
}
