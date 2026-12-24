import { computed } from 'vue'
import { notes } from './notes'
import { tasks } from './tasks'

/** Теги общие для всех разделов: их не приходится заводить в каждом заново. */
export const allTags = computed(() => {
  const tags = new Set([...(tasks.value ?? []), ...(notes.value ?? [])].flatMap((item) => item.tags))
  return [...tags].sort((a, b) => a.localeCompare(b, 'ru'))
})
