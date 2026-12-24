<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MenuEntry } from '@/lib/menu'
import ActionMenu from './ActionMenu.vue'

/** Одно контекстное меню на весь список. Строка помечена data-task или data-note, её ссылка data-row. */
const props = defineProps<{ kind: 'task' | 'note'; entriesFor: (id: string, anchor: HTMLElement) => MenuEntry[] }>()

const target = ref<{ id: string; anchor: HTMLElement }>()
const entries = computed(() => (target.value ? props.entriesFor(target.value.id, target.value.anchor) : []))

function remember(event: Event) {
  const row = (event.target as HTMLElement).closest<HTMLElement>(`[data-${props.kind}]`)
  target.value = row ? { id: row.dataset[props.kind]!, anchor: row.querySelector<HTMLElement>('[data-row]')! } : undefined
  // Мимо записи оставляем обычное меню браузера.
  if (!row && event.type === 'contextmenu') event.stopPropagation()
}
</script>

<template>
  <ActionMenu kind="context" :entries="entries">
    <div class="area" @contextmenu.capture="remember" @pointerdown.capture="remember"><slot /></div>
  </ActionMenu>
</template>

<style scoped>
.area {
  height: 100%;
}
</style>
