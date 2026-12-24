export interface Searchable {
  title: string
  /** Номер задачи, теги, категория, проект: важнее текста, но слабее названия. */
  extra: string
  body: string
}

// Длина строки не меняется, поэтому найденные места подходят и для подсветки исходного текста.
const normalize = (text: string) => text.toLowerCase().replace(/ё/g, 'е')

export const queryWords = (query: string) => normalize(query).split(/\s+/).filter(Boolean)

const LATIN = "`qwertyuiop[]asdfghjkl;'zxcvbnm,."
const CYRILLIC = 'ёйцукенгшщзхъфывапролджэячсмитьбю'

/** «ghjtrn» → «проект»: запрос набрали, забыв сменить раскладку. */
export function swapLayout(text: string): string {
  return Array.from(text.toLowerCase(), (ch) => {
    const latin = LATIN.indexOf(ch)
    if (latin >= 0) return CYRILLIC[latin]
    const cyrillic = CYRILLIC.indexOf(ch)
    return cyrillic >= 0 ? LATIN[cyrillic] : ch
  }).join('')
}

const isWordStart = (text: string, at: number) => at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1]!)

/** Сколько правок отделяет слово от начала другого слова. Перестановка соседних букв считается одной. */
function prefixDistance(word: string, target: string): number {
  const rows = [Array.from({ length: target.length + 1 }, (_, j) => j)]
  for (let i = 1; i <= word.length; i++) {
    const row = [i]
    for (let j = 1; j <= target.length; j++) {
      const same = word[i - 1] === target[j - 1]
      let best = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + (same ? 0 : 1))
      if (i > 1 && j > 1 && word[i - 1] === target[j - 2] && word[i - 2] === target[j - 1]) {
        best = Math.min(best, rows[i - 2]![j - 2]! + 1)
      }
      row.push(best)
    }
    rows.push(row)
  }
  return Math.min(...rows[word.length]!)
}

/** Слова в записях повторяются, поэтому каждое сравнивается с запросом один раз. */
type Known = Map<string, boolean>

function isNear(word: string, item: Indexed<unknown>, known: Known): boolean {
  const allowed = word.length < 8 ? 1 : 2
  item.words ??= `${item.title} ${item.extra}`.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return item.words.some((other) => {
    if (other.length < word.length - allowed) return false
    let near = known.get(other)
    if (near === undefined) known.set(other, (near = prefixDistance(word, other) <= allowed))
    return near
  })
}

function wordScore(word: string, item: Indexed<unknown>, known?: Known): number {
  const inTitle = item.title.indexOf(word)
  if (inTitle === 0) return 100
  if (inTitle > 0) return isWordStart(item.title, inTitle) || item.title.includes(` ${word}`) ? 80 : 60
  const inExtra = item.extra.indexOf(word)
  if (inExtra >= 0) return isWordStart(item.extra, inExtra) ? 70 : 40
  if (item.body.includes(word)) return 20
  return known && word.length >= 4 && isNear(word, item, known) ? 10 : 0
}

export interface Indexed<T> extends Searchable {
  value: T
  /** Прибавка к оценке: свежие и записи текущего проекта выше, архив ниже. */
  bonus: number
  /** Слова названия, заполняются при первом поиске с опечаткой. */
  words?: string[]
}

export function indexItem<T>(value: T, item: Searchable, bonus = 0): Indexed<T> {
  return { value, bonus, title: normalize(item.title), extra: normalize(item.extra), body: normalize(item.body) }
}

export interface Hit<T> {
  value: T
  score: number
}

function run<T>(items: Indexed<T>[], words: string[], fuzzy: boolean): Hit<T>[] {
  const hits: Hit<T>[] = []
  const known = words.map((): Known | undefined => (fuzzy ? new Map() : undefined))
  for (const item of items) {
    let score = 0
    for (const [i, word] of words.entries()) {
      const one = wordScore(word, item, known[i])
      if (!one) {
        score = 0
        break
      }
      score += one
    }
    if (score) hits.push({ value: item.value, score: score / words.length + item.bonus })
  }
  return hits.sort((a, b) => b.score - a.score)
}

/** Сначала точные совпадения, затем другая раскладка и только потом опечатки: иначе они засоряют выдачу. */
export function search<T>(items: Indexed<T>[], query: string): { hits: Hit<T>[]; words: string[] } {
  const words = queryWords(query)
  if (!words.length) return { hits: [], words }
  const swapped = queryWords(swapLayout(query))
  for (const [attempt, fuzzy] of [[words, false], [swapped, false], [words, true], [swapped, true]] as const) {
    const hits = attempt.length ? run(items, attempt, fuzzy) : []
    if (hits.length) return { hits, words: attempt }
  }
  return { hits: [], words }
}

/** Делит название на части, чтобы выделить найденное. */
export function splitMatches(title: string, words: string[]): { text: string; hit: boolean }[] {
  const lower = normalize(title)
  const marks = new Array<boolean>(title.length).fill(false)
  for (const word of words) {
    const at = lower.indexOf(word)
    if (at >= 0) marks.fill(true, at, at + word.length)
  }
  const parts: { text: string; hit: boolean }[] = []
  for (let i = 0; i < title.length; i++) {
    const last = parts.at(-1)
    if (last && last.hit === marks[i]) last.text += title[i]
    else parts.push({ text: title[i]!, hit: marks[i]! })
  }
  return parts
}
