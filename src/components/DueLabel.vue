<script setup lang="ts">
import { computed } from 'vue'
import { CalendarClock, CalendarDays } from '@lucide/vue'
import type { Task } from '@/db/types'
import { formatDay, today } from '@/lib/dates'
import { isOverdue } from '@/lib/task-query'

const props = defineProps<{ task: Task }>()
const overdue = computed(() => isOverdue(props.task, today.value))
</script>

<template>
  <span class="due" :class="{ overdue, today: task.due === today && task.status !== 'done' }">
    <component :is="overdue ? CalendarClock : CalendarDays" class="due-icon" aria-hidden="true" />
    <span v-if="overdue" class="sr-only">Просрочено:</span>{{ formatDay(task.due!, today) }}
  </span>
</template>

<style scoped>
.due {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text-2);
  font-size: var(--text-xs);
  white-space: nowrap;
}

.due-icon {
  width: 13px;
  height: 13px;
}

.today {
  color: var(--text);
}

.overdue {
  color: var(--danger);
}
</style>
