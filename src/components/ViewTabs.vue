<script setup lang="ts">
defineProps<{ views: Record<string, string>; base: string; current: string; counts?: Record<string, number | undefined>; danger?: string }>()
</script>

<template>
  <nav class="views" aria-label="Представления">
    <RouterLink v-for="(label, name) in views" :key="name" :to="`${base}/${name}`" :aria-current="name === current ? 'page' : undefined">
      {{ label }}<span v-if="counts?.[name]" class="count" :class="{ danger: name === danger }">{{ counts[name] }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.views {
  display: flex;
  align-self: stretch;
  /* На узком экране первыми сжимаются вкладки, они прокручиваются. */
  flex: 0 1000 auto;
  gap: 2px;
  min-width: 0;
  margin-left: var(--s2);
  overflow-x: auto;
  scrollbar-width: none;
}

a {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 9px;
  color: var(--text-2);
  font-size: var(--text-sm);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}

a:hover,
a[aria-current] {
  color: var(--text);
}

a:focus-visible {
  outline-offset: -3px;
}

a[aria-current]::after {
  content: '';
  position: absolute;
  inset: auto 9px 0;
  height: 2px;
  background: var(--accent);
}

.count {
  font-weight: 400;
}

.danger {
  color: var(--danger);
}
</style>
