<script setup lang="ts">
import { Menu } from '@lucide/vue'
import { ui } from '@/lib/ui'

defineProps<{ title: string }>()
</script>

<template>
  <header class="header">
    <button class="icon-btn menu" type="button" aria-label="Открыть навигацию" @click="ui.mobileNavOpen = true">
      <Menu class="icon" />
    </button>
    <slot name="before" />
    <h1>{{ title }}</h1>
    <slot name="after" />
    <div class="actions"><slot /></div>
  </header>
</template>

<style scoped>
.header {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--s2);
  height: var(--topbar);
  padding: 0 var(--s4) 0 var(--s5);
  border-bottom: 1px solid var(--line);
  background: var(--bg);
}

h1 {
  flex: 0 1 auto;
  min-width: 56px;
  overflow: hidden;
  font-size: var(--text-md);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.actions {
  display: flex;
  align-items: center;
  gap: var(--s1);
  margin-left: auto;
}

.menu {
  display: none;
}

@media (max-width: 760px) {
  .header {
    padding: 0 var(--s3);
  }

  .menu {
    display: inline-grid;
  }
}
</style>
