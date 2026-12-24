export type Row = Record<string, unknown> & { id: string }

function sortKeys(_key: string, value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
}

/** Одинаковые записи дают одинаковый текст, в каком бы порядке ни шли поля. */
export const stable = (value: unknown): string => JSON.stringify(value, sortKeys)

const same = (a: unknown, b: unknown) => stable(a) === stable(b)

const idOf = (item: unknown) => (typeof item === 'string' ? item : (item as { id: string }).id)
const byId = (list: unknown[]) => new Map(list.map((item) => [idOf(item), item]))

/** Теги, ссылки, пункты чек-листа: добавленное с обеих сторон остаётся, удалённое с одной уходит. */
function mergeList(base: unknown[], winner: unknown[], other: unknown[]): unknown[] {
  const old = byId(base)
  const others = byId(other)
  const winners = byId(winner)
  // Пункт пропал с другой стороны: удаляем, если здесь его не меняли.
  const survives = (item: unknown) => !old.has(idOf(item)) || !same(old.get(idOf(item)), item)
  const result = winner.flatMap((item) => {
    const id = idOf(item)
    if (!others.has(id)) return survives(item) ? [item] : []
    return [old.has(id) && same(old.get(id), item) ? others.get(id) : item]
  })
  return [...result, ...other.filter((item) => !winners.has(idOf(item)) && survives(item))]
}

const LISTS = new Set(['tags', 'links', 'taskIds', 'checklist'])
const TEXTS = new Set(['body', 'description'])

const time = (row: Row) => (typeof row.updatedAt === 'number' ? row.updatedAt : 0)

/**
 * Объединяет две правки одной записи. base: какой она была, когда обе стороны последний раз совпадали.
 * Поле, изменённое с одной стороны, берётся оттуда. Если изменили обе, побеждает более поздняя правка,
 * а проигравший длинный текст возвращается в lost, чтобы сохранить его отдельно.
 */
export function mergeRow(base: Row | undefined, mine: Row, theirs: Row): { row: Row; lost?: string } {
  const [winner, other] = time(mine) > time(theirs) ? [mine, theirs] : [theirs, mine]
  // Общего прошлого нет, например обе стороны восстановлены из копии: поздняя запись берётся целиком.
  if (!base) return { row: winner }

  const row: Row = { ...winner }
  let lost: string | undefined
  for (const field of Object.keys({ ...mine, ...theirs })) {
    const [old, a, b] = [base[field], winner[field], other[field]]
    if (same(a, b) || same(old, b)) continue
    if (same(old, a)) row[field] = b
    else if (LISTS.has(field)) row[field] = mergeList((old as unknown[]) ?? [], a as unknown[], b as unknown[])
    else if (TEXTS.has(field) && (b as string).trim() && !(a as string).includes(b as string)) lost = b as string
  }
  if ('updatedAt' in row) row.updatedAt = Math.max(time(mine), time(theirs))
  return { row, lost }
}
