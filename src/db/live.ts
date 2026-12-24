import { shallowRef } from 'vue'
import { liveQuery, type Subscription } from 'dexie'

export const dbError = shallowRef<unknown>()
const connectors: (() => void)[] = []

/** Список, который сам обновляется при записи в базу. undefined, пока база не ответила. */
export function liveList<T>(query: () => Promise<T[]>) {
  const data = shallowRef<T[]>()
  let subscription: Subscription | undefined
  connectors.push(() => {
    subscription?.unsubscribe()
    subscription = liveQuery(query).subscribe({
      next: (rows) => (data.value = rows),
      error: (error) => (dbError.value = error),
    })
  })
  return data
}

export function connectDb() {
  dbError.value = undefined
  for (const connect of connectors) connect()
}
