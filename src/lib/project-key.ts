const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}

const MAX = 6

export const KEY_PATTERN = /^[A-Z][A-Z0-9]{1,5}$/

/** «Интернет магазин» → IM, «Backend» → BAC. */
export function suggestKey(name: string): string {
  const latin = Array.from(name.toLowerCase(), (ch) => TRANSLIT[ch] ?? ch).join('')
  const words = latin.match(/[a-z0-9]+/g) ?? []
  // Ключ начинается с буквы, иначе его не отличить от номера.
  while (words.length && !/^[a-z]/.test(words[0]!)) words.shift()
  if (!words.length) return 'PRJ'
  const raw = words.length > 1 ? words.map((w) => w[0]).join('') : words[0]!.slice(0, 3)
  const key = raw.slice(0, 4).toUpperCase()
  return key.length < 2 ? `${key}P` : key
}

export function uniqueKey(base: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  if (!used.has(base)) return base
  for (let n = 2; ; n++) {
    const suffix = String(n)
    const candidate = base.slice(0, MAX - suffix.length) + suffix
    if (!used.has(candidate)) return candidate
  }
}
