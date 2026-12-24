<script setup lang="ts">
import type { Priority } from '@/db/types'

defineProps<{ priority: Priority }>()

const bars = { urgent: 3, high: 3, medium: 2, low: 1, none: 0 }
</script>

<template>
  <!-- Срочный выглядит как знак «!», остальные различаются числом столбиков. -->
  <svg class="icon" :class="`priority-${priority}`" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <template v-if="priority === 'urgent'">
      <rect x="1.5" y="1.5" width="13" height="13" rx="3" />
      <path d="M7.1 4h1.8l-.3 5H7.4zM7.1 10.3h1.8V12H7.1z" fill="var(--bg)" />
    </template>
    <template v-else-if="priority === 'none'">
      <rect x="2" y="7.2" width="3" height="1.6" rx=".6" /><rect x="6.5" y="7.2" width="3" height="1.6" rx=".6" /><rect x="11" y="7.2" width="3" height="1.6" rx=".6" />
    </template>
    <template v-else>
      <rect x="2" y="9" width="3" height="5" rx=".8" />
      <rect x="6.5" y="5.8" width="3" height="8.2" rx=".8" :opacity="bars[priority] > 1 ? 1 : 0.28" />
      <rect x="11" y="2.4" width="3" height="11.6" rx=".8" :opacity="bars[priority] > 2 ? 1 : 0.28" />
    </template>
  </svg>
</template>

<style scoped>
/* Префикс нужен: корень компонента получает и стили родителя с тем же классом. */
.icon {
  color: var(--text-2);
}

.priority-urgent {
  color: var(--danger);
}

.priority-high {
  color: var(--text);
}

.priority-none {
  opacity: 0.6;
}
</style>
