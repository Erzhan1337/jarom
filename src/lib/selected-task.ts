import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { taskById } from '@/db/tasks'

/** Задача из адреса (?task=…), открытая в боковой панели. Esc закрывает панель и возвращает фокус на строку. */
export function useSelectedTask() {
  const route = useRoute()
  const router = useRouter()
  const selected = computed(() => (typeof route.query.task === 'string' ? taskById.value.get(route.query.task) : undefined))

  function close() {
    const id = selected.value?.id
    void router.replace({ path: route.path }).then(() => {
      if (id) document.querySelector<HTMLElement>(`[data-task="${id}"] [data-row]`)?.focus()
    })
  }

  function onEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || !selected.value) return
    if (document.querySelector('[role="dialog"], [role="menu"]')) return
    close()
  }
  onMounted(() => window.addEventListener('keydown', onEscape))
  onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))

  return { selected, close }
}
