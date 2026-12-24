<script setup lang="ts">
import { computed } from 'vue'
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { X } from '@lucide/vue'
import { hotkeys } from '@/lib/hotkeys'
import { ui } from '@/lib/ui'
import KeyCombo from './KeyCombo.vue'

// Эти клавиши обрабатывают сами окна и списки, поэтому в реестре их нет.
const builtin = [
  { combo: 'Tab', label: 'Действия с найденным', group: 'Быстрый доступ' },
  { combo: 'Ctrl+KeyC', label: 'Скопировать найденное', group: 'Быстрый доступ' },
  { combo: 'Ctrl+KeyE', label: 'Просмотр или правка', group: 'Заметка' },
  { combo: 'Ctrl+Enter', label: 'Пункт чек-листа или галочка', group: 'Заметка' },
  { combo: 'Ctrl+KeyB', label: 'Жирный', group: 'Заметка' },
  { combo: 'Ctrl+KeyF', label: 'Найти в тексте', group: 'Заметка' },
  { combo: 'KeyP', label: 'Закрепить', group: 'Заметка под фокусом' },
  { combo: 'KeyF', label: 'В избранное', group: 'Заметка под фокусом' },
  { combo: 'Delete', label: 'В корзину', group: 'Заметка под фокусом' },
  { combo: 'KeyS', label: 'Статус', group: 'Задача под фокусом' },
  { combo: 'KeyP', label: 'Приоритет', group: 'Задача под фокусом' },
  { combo: 'KeyD', label: 'Срок', group: 'Задача под фокусом' },
  { combo: 'Space', label: 'Завершить', group: 'Задача под фокусом' },
  { combo: 'Delete', label: 'Удалить', group: 'Задача под фокусом' },
  { combo: 'ArrowUp', keys: '↑ ↓', label: 'Перейти по списку', group: 'В списках и окнах' },
  { combo: 'Enter', label: 'Открыть выбранное', group: 'В списках и окнах' },
  { combo: 'Ctrl+Enter', label: 'Сохранить', group: 'В списках и окнах' },
  { combo: 'Escape', label: 'Закрыть', group: 'В списках и окнах' },
]

const groups = computed(() => {
  const result = new Map<string, { combo: string; keys?: string; label: string }[]>()
  for (const item of [...hotkeys, ...builtin]) {
    if (!result.has(item.group)) result.set(item.group, [])
    result.get(item.group)!.push(item)
  }
  return result
})
</script>

<template>
  <DialogRoot v-model:open="ui.hotkeysOpen">
    <DialogPortal>
      <DialogOverlay class="scrim" />
      <DialogContent class="dialog" :aria-describedby="undefined">
        <div class="head">
          <DialogTitle class="title">Горячие клавиши</DialogTitle>
          <DialogClose class="icon-btn" aria-label="Закрыть"><X class="icon" /></DialogClose>
        </div>
        <section v-for="[group, items] in groups" :key="group">
          <h2>{{ group }}</h2>
          <ul>
            <li v-for="item in items" :key="item.combo">
              {{ item.label }}
              <kbd v-if="item.keys">{{ item.keys }}</kbd>
              <KeyCombo v-else :combo="item.combo" />
            </li>
          </ul>
        </section>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.dialog {
  position: fixed;
  top: 14vh;
  left: 50%;
  z-index: 50;
  display: grid;
  gap: var(--s4);
  width: min(420px, calc(100vw - 32px));
  max-height: 72vh;
  padding: var(--s3) var(--s4) var(--s4);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--raised);
  box-shadow: var(--shadow);
  overflow-y: auto;
  translate: -50% 0;
  animation: pop 0.14s var(--ease);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.title {
  margin: 0;
  font-size: var(--text-md);
  font-weight: 600;
}

section h2 {
  margin-bottom: var(--s1);
  color: var(--text-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 30px;
  font-size: var(--text-sm);
}
</style>
