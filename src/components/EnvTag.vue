<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { ENVIRONMENTS, type Environment } from '@/db/types'

defineProps<{ env: Environment }>()
</script>

<template>
  <span class="env" :class="env">
    <TriangleAlert v-if="env === 'production'" class="env-icon" aria-hidden="true" />{{ ENVIRONMENTS[env] }}
  </span>
</template>

<style scoped>
.env {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 6px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-sm);
  color: var(--text-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

.local {
  border-style: dashed;
}

.staging {
  border-color: color-mix(in srgb, var(--warn) 55%, transparent);
  color: var(--warn);
}

/* Production выделен заливкой и значком, а не только цветом. */
.production {
  border-color: transparent;
  background: var(--danger-bg);
  color: var(--danger);
}

.env-icon {
  width: 12px;
  height: 12px;
}
</style>
