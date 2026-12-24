/**
 * Строка после правки может переехать или исчезнуть, и браузер сбросит фокус на страницу.
 * Вызывается до правки, а возвращённая функция после неё: фокус вернётся на задачу или на соседнюю.
 */
export function rememberFocus(id: string, kind: 'task' | 'note' = 'task'): () => Promise<void> {
  const linkOf = (key: string) => document.querySelector<HTMLElement>(`[data-${kind}="${key}"] [data-row]`)
  const rows = [...document.querySelectorAll<HTMLElement>(`[data-${kind}]`)].map((row) => row.dataset[kind]!)
  const index = rows.indexOf(id)
  const neighbour = rows[index + 1] ?? rows[index - 1]
  return async () => {
    if (index < 0) return
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve, 40))
      if (document.activeElement !== document.body) continue
      const target = linkOf(id) ?? (neighbour ? linkOf(neighbour) : null)
      target?.focus()
    }
  }
}
