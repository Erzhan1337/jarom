<script setup lang="ts">
import type { Entry } from '@/lib/palette'
import ActionMenu from './ActionMenu.vue'

defineProps<{ title: string; entries: Entry[] }>()

function moveFocus(event: KeyboardEvent) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!step) return
  const rows = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.row')]
  rows[rows.indexOf(event.target as HTMLElement) + step]?.focus()
  event.preventDefault()
}
</script>

<template>
  <section>
    <h2>{{ title }}</h2>
    <ul @keydown="moveFocus">
      <li v-for="entry in entries" :key="entry.id">
        <ActionMenu kind="context" :entries="entry.actions?.() ?? []">
          <button class="row" type="button" :style="{ '--spine': entry.color ? `var(--c-${entry.color})` : 'transparent' }" @click="entry.run()">
            <component :is="entry.icon" v-bind="entry.iconProps" class="icon" />
            <span class="title">{{ entry.title }}</span>
            <span v-if="entry.note" class="note">{{ entry.note }}</span>
          </button>
        </ActionMenu>
      </li>
    </ul>
  </section>
</template>

<style scoped>
h2 {
  padding: 0 var(--s4) 4px;
  color: var(--text-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding: 0 var(--s4);
  border: 0;
  background: none;
  font-size: var(--text-sm);
  text-align: left;
}

.row::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--spine);
}

.row:hover {
  background: var(--hover);
}

.row:focus-visible {
  outline-offset: -2px;
}

.icon {
  flex: none;
}

.title {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note {
  flex: 0 2 auto;
  min-width: 0;
  margin-left: auto;
  overflow: hidden;
  color: var(--text-2);
  font-size: var(--text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
