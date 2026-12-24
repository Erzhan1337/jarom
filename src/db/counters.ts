import { db } from './index'

/** Вызывать внутри транзакции, включающей db.counters. */
export async function nextNumber(projectId: string | null): Promise<number> {
  const id = projectId ?? 'none'
  const last = ((await db.counters.get(id))?.last ?? 0) + 1
  await db.counters.put({ id, last })
  return last
}
