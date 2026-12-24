import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { HighlightStyle, bracketMatching, indentUnit, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { EditorSelection, EditorState, type ChangeSpec, type Extension, type Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, drawSelection, keymap, placeholder, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { classHighlighter, tags } from '@lezer/highlight'

class Checkbox extends WidgetType {
  constructor(readonly checked: boolean) {
    super()
  }

  override eq(other: Checkbox) {
    return other.checked === this.checked
  }

  toDOM() {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.checked = this.checked
    box.className = 'cm-checkbox'
    box.tabIndex = -1
    box.setAttribute('aria-label', this.checked ? 'Выполнено' : 'Не выполнено')
    return box
  }

  override ignoreEvent() {
    return false
  }
}

function toggleAt(view: EditorView, pos: number) {
  const mark = view.state.sliceDoc(pos + 1, pos + 2)
  view.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: mark === ' ' ? 'x' : ' ' }, userEvent: 'input' })
}

const codeLine = Decoration.line({ class: 'cm-code-line' })
const quoteLine = Decoration.line({ class: 'cm-quote-line' })
const doneText = Decoration.mark({ class: 'cm-done' })

function decorate(view: EditorView): { all: DecorationSet; boxes: DecorationSet } {
  const all: Range<Decoration>[] = []
  const boxes: Range<Decoration>[] = []
  const lined = new Set<number>()
  const { doc } = view.state

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(node) {
        if (node.name === 'TaskMarker') {
          const checked = doc.sliceString(node.from + 1, node.from + 2) !== ' '
          const box = Decoration.replace({ widget: new Checkbox(checked) }).range(node.from, node.to)
          all.push(box)
          boxes.push(box)
          const end = doc.lineAt(node.to).to
          if (checked && end > node.to) all.push(doneText.range(node.to, end))
        } else if (node.name === 'FencedCode' || node.name === 'Blockquote') {
          const last = doc.lineAt(Math.min(node.to, to)).number
          for (let n = doc.lineAt(Math.max(node.from, from)).number; n <= last; n++) {
            const start = doc.line(n).from
            if (lined.has(start)) continue
            lined.add(start)
            all.push((node.name === 'FencedCode' ? codeLine : quoteLine).range(start))
          }
        }
      },
    })
  }
  return { all: Decoration.set(all, true), boxes: Decoration.set(boxes, true) }
}

const livePreview = ViewPlugin.fromClass(
  class {
    all: DecorationSet
    boxes: DecorationSet

    constructor(view: EditorView) {
      ;({ all: this.all, boxes: this.boxes } = decorate(view))
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
        ;({ all: this.all, boxes: this.boxes } = decorate(update.view))
      }
    }
  },
  {
    decorations: (plugin) => plugin.all,
    provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.boxes ?? Decoration.none),
    eventHandlers: {
      mousedown(event, view) {
        const target = event.target as HTMLElement
        if (!target.classList.contains('cm-checkbox')) return false
        event.preventDefault()
        if (!view.state.readOnly) toggleAt(view, view.posAtDOM(target))
        return true
      },
      // Состояние галочки задаёт текст, сам флажок переключаться не должен.
      click(event) {
        if ((event.target as HTMLElement).classList.contains('cm-checkbox')) event.preventDefault()
        return false
      },
    },
  },
)

/** Оборачивает выделение в знаки вроде ** или снимает их. */
function wrap(mark: string) {
  return (view: EditorView) => {
    if (view.state.readOnly) return false
    view.dispatch(
      view.state.changeByRange((range) => {
        const size = mark.length
        const { doc } = view.state
        const wrapped = doc.sliceString(range.from - size, range.from) === mark && doc.sliceString(range.to, range.to + size) === mark
        if (wrapped) {
          return {
            changes: [{ from: range.from - size, to: range.from }, { from: range.to, to: range.to + size }],
            range: EditorSelection.range(range.from - size, range.to - size),
          }
        }
        return {
          changes: [{ from: range.from, insert: mark }, { from: range.to, insert: mark }],
          range: EditorSelection.range(range.from + size, range.to + size),
        }
      }),
      { userEvent: 'input' },
    )
    return true
  }
}

/** Делает выделенные строки пунктами чек-листа, а готовые пункты отмечает. */
export function toggleChecklist(view: EditorView) {
  if (view.state.readOnly) return false
  const { state } = view
  const changes: ChangeSpec[] = []
  const seen = new Set<number>()
  for (const range of state.selection.ranges) {
    for (let n = state.doc.lineAt(range.from).number; n <= state.doc.lineAt(range.to).number; n++) {
      if (seen.has(n)) continue
      seen.add(n)
      const line = state.doc.line(n)
      const task = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])\]/.exec(line.text)
      const item = /^(\s*)(?:[-*+]|\d+[.)])\s+/.exec(line.text)
      if (task) {
        const at = line.from + task[1]!.length
        changes.push({ from: at, to: at + 1, insert: task[2] === ' ' ? 'x' : ' ' })
      } else if (item) {
        changes.push({ from: line.from + item[0].length, insert: '[ ] ' })
      } else {
        changes.push({ from: line.from + /^\s*/.exec(line.text)![0].length, insert: '- [ ] ' })
      }
    }
  }
  const set = state.changes(changes)
  view.dispatch({ changes: set, selection: state.selection.map(set, 1), userEvent: 'input' })
  view.focus()
  return true
}

export function insertCodeBlock(view: EditorView) {
  if (view.state.readOnly) return false
  const { from, to } = view.state.selection.main
  const { doc } = view.state
  const start = doc.lineAt(from)
  const end = doc.lineAt(to)
  const code = from === to ? start.text : doc.sliceString(start.from, end.to)
  view.dispatch({
    changes: { from: start.from, to: end.to, insert: `\`\`\`\n${code}\n\`\`\`` },
    // Курсор сразу после ограждения: туда вписывают язык.
    selection: { anchor: start.from + 3 },
    userEvent: 'input',
  })
  view.focus()
  return true
}

/** Адрес, вставленный поверх выделенного слова, превращает его в ссылку. */
const pasteLink = EditorView.domEventHandlers({
  paste(event, view) {
    const url = event.clipboardData?.getData('text/plain').trim() ?? ''
    const { from, to } = view.state.selection.main
    if (view.state.readOnly || from === to || !/^https?:\/\/\S+$/.test(url)) return false
    const text = view.state.sliceDoc(from, to)
    if (text.includes('\n') || /^https?:/.test(text)) return false
    event.preventDefault()
    const insert = `[${text}](${url})`
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.paste' })
    return true
  },
})

const markdownStyle = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.45em', fontWeight: '650' },
  { tag: tags.heading2, fontSize: '1.25em', fontWeight: '650' },
  { tag: tags.heading3, fontSize: '1.1em', fontWeight: '650' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: '650' },
  { tag: tags.strong, fontWeight: '650' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.monospace, fontFamily: 'var(--font-code)', fontSize: '0.92em' },
  { tag: [tags.link, tags.url], color: 'var(--accent)' },
  { tag: tags.processingInstruction, color: 'var(--code-comment)' },
])

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'transparent', color: 'var(--text)', fontSize: '15px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-ui)', lineHeight: '1.6', overflow: 'auto' },
  '.cm-content': { padding: '4px 0 30vh', caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0 var(--editor-pad)' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
    backgroundColor: 'color-mix(in srgb, var(--accent) 30%, transparent)',
  },
  '.cm-placeholder': { color: 'var(--text-2)' },
  '.cm-code-line': { backgroundColor: 'var(--code-bg)', fontFamily: 'var(--font-code)', fontSize: '13px' },
  '.cm-quote-line': { boxShadow: 'inset calc(var(--editor-pad) - 10px) 0 var(--editor-bg), inset calc(var(--editor-pad) - 7px) 0 var(--line-strong)', color: 'var(--text-2)' },
  '.cm-done': { color: 'var(--text-2)', textDecoration: 'line-through' },
  '.cm-checkbox': { width: '15px', height: '15px', margin: '0 2px 0 0', verticalAlign: '-2px', accentColor: 'var(--accent-solid)', cursor: 'pointer' },
  '.cm-panels': { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--line)' },
  '.cm-panel.cm-search': { padding: '8px 36px 8px 12px', fontFamily: 'var(--font-ui)' },
  '.cm-panel.cm-search label': { fontSize: '12px' },
  '.cm-textfield': { border: '1px solid var(--line)', borderRadius: '6px', backgroundColor: 'var(--bg)', padding: '3px 7px' },
  '.cm-button': { border: '1px solid var(--line)', borderRadius: '6px', backgroundImage: 'none', backgroundColor: 'var(--surface)', padding: '3px 9px' },
  '.cm-panel.cm-search [name=close]': { color: 'var(--text-2)', fontSize: '18px', right: '10px', top: '6px' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--warn) 35%, transparent)' },
  '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb, var(--warn) 60%, transparent)' },
  '.cm-selectionMatch': { backgroundColor: 'color-mix(in srgb, var(--accent) 16%, transparent)' },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--active)' },
})

const phrases = EditorState.phrases.of({
  Find: 'Найти', Replace: 'Заменить на', next: 'Дальше', previous: 'Назад', all: 'Все', 'match case': 'Регистр',
  'by word': 'Слово целиком', regexp: 'Регулярное выражение', replace: 'Заменить', 'replace all': 'Заменить все', close: 'Закрыть',
  'current match': 'текущее совпадение', 'on line': 'в строке', 'replaced match on line $': 'заменено в строке $', 'replaced $ matches': 'заменено: $',
})

export function markdownExtensions(options: { placeholder: string; readOnly: boolean; onChange: (text: string) => void }): Extension {
  return [
    history(),
    drawSelection(),
    bracketMatching(),
    closeBrackets(),
    highlightSelectionMatches(),
    search({ top: true }),
    indentUnit.of('  '),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': 'Текст заметки', spellcheck: 'true' }),
    EditorState.readOnly.of(options.readOnly),
    EditorView.editable.of(!options.readOnly),
    markdown({ base: markdownLanguage, codeLanguages: languages }),
    syntaxHighlighting(markdownStyle),
    syntaxHighlighting(classHighlighter),
    livePreview,
    pasteLink,
    theme,
    phrases,
    placeholder(options.placeholder),
    keymap.of([
      { key: 'Mod-b', run: wrap('**') },
      { key: 'Mod-i', run: wrap('_') },
      { key: 'Mod-Enter', run: toggleChecklist },
      ...closeBracketsKeymap,
      ...searchKeymap,
      ...historyKeymap,
      ...defaultKeymap,
      indentWithTab,
    ]),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) options.onChange(update.state.doc.toString())
    }),
  ]
}
