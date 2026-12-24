<script setup lang="ts">
import { computed, ref } from 'vue'
import { taskById } from '@/db/tasks'
import { taskMenu } from '@/lib/task-actions'
import { onTaskKeydown } from '@/lib/task-keys'
import ActionMenu from './ActionMenu.vue'

/** Одно контекстное меню и один набор клавиш на весь список или доску. */
const target = ref<{ id: string; anchor: HTMLElement }>()
const entries = computed(() => {
  const task = target.value && taskById.value.get(target.value.id)
  return task ? taskMenu(task, target.value!.anchor) : []
})

function remember(event: Event) {
  const row = (event.target as HTMLElement).closest<HTMLElement>('[data-task]')
  target.value = row ? { id: row.dataset.task!, anchor: row.querySelector<HTMLElement>('[data-row]')! } : undefined
  // Мимо задачи оставляем обычное меню браузера.
  if (!row && event.type === 'contextmenu') event.stopPropagation()
}
</script>

<template>
  <ActionMenu kind="context" :entries="entries">
    <div class="area" @contextmenu.capture="remember" @pointerdown.capture="remember" @keydown="onTaskKeydown"><slot /></div>
  </ActionMenu>
</template>

<style scoped>
.area {
  height: 100%;
}
</style>
