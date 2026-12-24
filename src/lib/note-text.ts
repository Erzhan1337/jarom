import type { Note } from '@/db/types'

/** Убирает разметку Markdown: в списке нужен смысл, а не значки. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/^\s*(```|~~~).*$/gm, '')
    .replace(/^\s*(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
    .replace(/^\[[ xX]\]\s+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|~~|`/g, '')
}

const firstLine = (text: string) => text.split('\n').find((line) => line.trim())?.trim() ?? ''

export function noteTitle(note: Pick<Note, 'title' | 'body'>): string {
  return note.title.trim() || firstLine(plainText(note.body.slice(0, 600))).slice(0, 120) || 'Пустая заметка'
}

/** Строка под заголовком. При поиске показывает место, где нашлось слово. */
export function noteExcerpt(note: Pick<Note, 'title' | 'body'>, query: string): string {
  const word = query.trim().toLowerCase().split(/\s+/)[0]
  const text = plainText(word ? note.body : note.body.slice(0, 600)).replace(/\s+/g, ' ').trim()
  const at = word ? text.toLowerCase().indexOf(word) : -1
  if (at > 30) return `…${text.slice(at - 20, at + 140)}`
  if (at >= 0 || note.title.trim()) return text.slice(0, 160)
  // Первая строка уже стоит заголовком, повторять её незачем.
  return text.slice(noteTitle(note).length).trim().slice(0, 160)
}

const TASK_LINE = /^((?:\s*>)*\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s)/

/** Переключает n-й пункт чек-листа. Похожие строки внутри блоков кода не считаются. */
export function toggleCheckbox(markdown: string, index: number): string {
  let fence = ''
  let seen = 0
  return markdown
    .split('\n')
    .map((line) => {
      const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
      if (mark && (!fence || (mark[0] === fence[0] && mark.length >= fence.length))) {
        fence = fence ? '' : mark
        return line
      }
      if (fence || !TASK_LINE.test(line) || seen++ !== index) return line
      return line.replace(TASK_LINE, (_, before, state, after) => before + (state === ' ' ? 'x' : ' ') + after)
    })
    .join('\n')
}
