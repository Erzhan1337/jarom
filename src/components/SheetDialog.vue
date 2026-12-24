<script setup lang="ts">
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { X } from '@lucide/vue'
import KeyCombo from './KeyCombo.vue'

/** Боковой лист с формой. focus: лист открылся, пора поставить курсор в первое поле. */
defineProps<{ open: boolean; title: string; submit: string; busy?: boolean }>()
const emit = defineEmits<{ close: []; submit: []; focus: [] }>()
</script>

<template>
  <DialogRoot :open="open" @update:open="(now) => !now && emit('close')">
    <DialogPortal>
      <DialogOverlay class="scrim" />
      <DialogContent class="sheet" :aria-describedby="undefined" @open-auto-focus.prevent="emit('focus')">
        <form novalidate autocomplete="off" @submit.prevent="emit('submit')" @keydown.ctrl.enter.prevent="emit('submit')" @keydown.meta.enter.prevent="emit('submit')">
          <div class="head">
            <DialogTitle class="title">{{ title }}</DialogTitle>
            <DialogClose class="icon-btn" type="button" aria-label="Закрыть"><X class="icon" /></DialogClose>
          </div>
          <div class="body"><slot /></div>
          <div class="foot">
            <button class="btn btn-primary" type="submit" :disabled="busy">{{ submit }}</button>
            <DialogClose class="btn" type="button">Отмена</DialogClose>
            <KeyCombo class="hint" combo="Ctrl+Enter" />
          </div>
        </form>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.sheet {
  position: fixed;
  inset: 0 0 0 auto;
  z-index: 50;
  width: min(440px, 100vw);
  border-left: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow);
  animation: slide 0.18s var(--ease);
}

@keyframes slide {
  from {
    opacity: 0;
    transform: translateX(24px);
  }
}

form {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.head,
.foot {
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--s2);
  padding: 0 var(--s4);
}

.head {
  justify-content: space-between;
  height: var(--topbar);
  border-bottom: 1px solid var(--line);
}

.title {
  margin: 0;
  font-size: var(--text-md);
  font-weight: 600;
}

.body {
  display: grid;
  align-content: start;
  flex: 1;
  gap: var(--s4);
  min-height: 0;
  padding: var(--s4);
  overflow-y: auto;
}

.foot {
  height: 54px;
  border-top: 1px solid var(--line);
}

.hint {
  margin-left: auto;
}
</style>
