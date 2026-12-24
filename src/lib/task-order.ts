export interface Placed {
  id: string
  order: number
}

/** Рядом с какой карточкой поставить. Без привязки карточка встаёт наверх. */
export interface Anchor {
  before?: string
  after?: string
}

/**
 * Считает новый порядок для карточки в колонке. Обычно меняется только она сама;
 * если между соседями не осталось места, колонка нумеруется заново.
 */
export function placeAt(column: Placed[], id: string, anchor: Anchor = {}): Placed[] {
  const rest = column.filter((item) => item.id !== id).sort((a, b) => a.order - b.order)
  const before = anchor.before ? rest.findIndex((item) => item.id === anchor.before) : -1
  const after = anchor.after ? rest.findIndex((item) => item.id === anchor.after) : -1
  const index = before >= 0 ? before : after + 1
  const prev = rest[index - 1]?.order
  const next = rest[index]?.order

  if (prev === undefined) return [{ id, order: next === undefined ? 0 : next - 1 }]
  if (next === undefined) return [{ id, order: prev + 1 }]
  const middle = (prev + next) / 2
  if (middle > prev && middle < next) return [{ id, order: middle }]
  rest.splice(index, 0, { id, order: 0 })
  return rest.map((item, i) => ({ id: item.id, order: i }))
}
