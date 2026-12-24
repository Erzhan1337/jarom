<script setup lang="ts">
import { taskById } from '@/db/tasks'
import { taskMenu } from '@/lib/task-actions'
import { onTaskKeydown } from '@/lib/task-keys'
import MenuArea from './MenuArea.vue'

function entriesFor(id: string, anchor: HTMLElement) {
  const task = taskById.value.get(id)
  return task ? taskMenu(task, anchor) : []
}
</script>

<template>
  <MenuArea kind="task" :entries-for="entriesFor">
    <div class="keys" @keydown="onTaskKeydown"><slot /></div>
  </MenuArea>
</template>

<style scoped>
.keys {
  height: 100%;
}
</style>
