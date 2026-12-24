<script setup lang="ts">
import { X } from '@lucide/vue'
import { prefs } from '@/lib/prefs'
import { scopeProject } from '@/lib/scope'
import ProjectMark from './ProjectMark.vue'
</script>

<template>
  <button v-if="scopeProject" class="scope" type="button" title="Показать записи всех проектов" @click="prefs.scope = null">
    <ProjectMark :project="scopeProject" /><span>{{ scopeProject.name }}</span><X class="clear" />
  </button>
</template>

<style scoped>
.scope {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 6px;
  max-width: 200px;
  height: 26px;
  padding: 0 6px 0 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  font-size: var(--text-sm);
}

.scope:hover {
  background: var(--active);
}

span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.clear {
  flex: none;
  width: 13px;
  height: 13px;
  color: var(--text-2);
}
</style>
