import DOMPurify from 'dompurify'
import { Marked } from 'marked'
import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { classHighlighter, highlightCode } from '@lezer/highlight'

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const marked = new Marked({
  gfm: true,
  breaks: true,
  // HTML внутри заметки показываем как текст: вставленный чужой фрагмент не должен менять страницу.
  renderer: { html: ({ text }) => escape(text) },
})

export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(marked.parse(source, { async: false }), { USE_PROFILES: { html: true }, FORBID_ATTR: ['style'] })
}

/** Раскрашивает код теми же правилами, что и редактор. Язык подгружается по требованию. */
export async function highlightInto(code: HTMLElement, language: string) {
  const description = LanguageDescription.matchLanguageName(languages, language, true)
  if (!description) return
  const support = await description.load()
  const text = code.textContent ?? ''
  const result = document.createDocumentFragment()
  highlightCode(
    text,
    support.language.parser.parse(text),
    classHighlighter,
    (part, classes) => {
      if (!classes) return result.append(part)
      const span = document.createElement('span')
      span.className = classes
      span.textContent = part
      result.append(span)
    },
    () => result.append('\n'),
  )
  code.replaceChildren(result)
}
