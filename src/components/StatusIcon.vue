<script setup lang="ts">
import type { Status } from '@/db/types'

defineProps<{ status: Status }>()
</script>

<template>
  <!-- Заполнение круга растёт по мере продвижения, поэтому статус читается и без цвета. -->
  <svg class="icon" :class="`status-${status}`" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
    <circle cx="8" cy="8" r="6" :stroke-dasharray="status === 'backlog' ? '2 1.77' : undefined" :fill="status === 'done' ? 'currentColor' : 'none'" />
    <path v-if="status === 'progress'" d="M8 4.6a3.4 3.4 0 0 1 0 6.8z" fill="currentColor" stroke="none" />
    <path v-else-if="status === 'review'" d="M8 4.6A3.4 3.4 0 1 1 4.6 8H8z" fill="currentColor" stroke="none" />
    <path v-else-if="status === 'done'" d="m5.4 8.2 1.8 1.8 3.4-3.7" stroke="var(--bg)" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>

<style scoped>
/* Префикс нужен: корень компонента получает и стили родителя с тем же классом. */
.icon {
  color: var(--text-2);
}

.status-progress {
  color: var(--warn);
}

.status-review {
  color: var(--accent);
}

.status-done {
  color: var(--ok);
}
</style>
