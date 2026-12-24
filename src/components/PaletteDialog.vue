<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { ArrowLeft, CircleCheckBig, Copy, Ellipsis, NotebookPen, Search } from '@lucide/vue'
import { parse, saveCapture } from '@/lib/capture'
import { useDialogFocus } from '@/lib/dialog-focus'
import { ENTRY_KINDS, buildIndex, commands, entryById, recentEntries, type Entry, type EntryKind } from '@/lib/palette'
import { prefs } from '@/lib/prefs'
import { queryWords, search, splitMatches } from '@/lib/search'
import { copyText } from '@/lib/toast'
import { ui } from '@/lib/ui'
import KeyCombo from './KeyCombo.vue'

type Row = Omit<Entry, 'kind'> & { danger?: boolean }

interface Group {
  label: string
  /** Сколько нашлось всего, если показаны не все. */
  total?: number
  rows: Row[]
}

const PER_GROUP = 6

const query = ref('')
const active = ref(0)
const acting = shallowRef<Entry>()
const input = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const { after, onClose } = useDialogFocus(() => ui.paletteOpen)

watch(() => ui.paletteOpen, (open) => {
  if (!open) return
  query.value = ''
  acting.value = undefined
  active.value = 0
}, { flush: 'sync' })

const index = computed(() => (ui.paletteOpen ? buildIndex() : []))
const found = computed(() => search(index.value, acting.value ? '' : query.value))

const createRows = computed<Row[]>(() => {
  const text = query.value.trim()
  const create = (kind: 'task' | 'note') => () => void saveCapture(kind, parse(text, kind), prefs.scope)
  return [
    { id: 'create:task', title: `Создать задачу «${text}»`, icon: CircleCheckBig, run: create('task') },
    { id: 'create:note', title: `Создать заметку «${text}»`, icon: NotebookPen, run: create('note') },
  ]
})

const groups = computed<Group[]>(() => {
  if (acting.value) {
    const words = queryWords(query.value)
    const rows = (acting.value.actions?.() ?? [])
      .flatMap((entry, i) => (entry === 'separator' ? [] : [{ ...entry, id: `action:${i}`, title: entry.label }]))
      .filter((row) => words.every((word) => row.title.toLowerCase().includes(word)))
    return rows.length ? [{ label: 'Действия', rows }] : []
  }
  if (!query.value.trim()) {
    const recent = recentEntries()
    return [...(recent.length ? [{ label: 'Недавние', rows: recent }] : []), { label: 'Команды', rows: commands.value }]
  }
  const byKind = new Map<EntryKind, string[]>()
  // Совпадения уже отсортированы, поэтому первой идёт группа с лучшим из них.
  for (const { value } of found.value.hits) {
    const kind = value.slice(0, value.indexOf(':')) as EntryKind
    byKind.set(kind, [...(byKind.get(kind) ?? []), value])
  }
  return [
    ...[...byKind].map(([kind, ids]) => ({
      label: ENTRY_KINDS[kind],
      total: ids.length > PER_GROUP ? ids.length : undefined,
      rows: ids.slice(0, PER_GROUP).flatMap((id) => entryById(id, query.value) ?? []),
    })),
    { label: 'Создать', rows: createRows.value },
  ]
})

const rows = computed(() => groups.value.flatMap((group) => group.rows))
const starts = computed(() => {
  let at = 0
  return groups.value.map((group) => (at += group.rows.length) - group.rows.length)
})
const current = computed<Row | undefined>(() => rows.value[active.value])

watch(query, () => (active.value = 0))
watch(rows, (now) => {
  if (active.value >= now.length) active.value = Math.max(0, now.length - 1)
})

async function move(to: number) {
  if (!rows.value.length) return
  active.value = (to + rows.value.length) % rows.value.length
  await nextTick()
  const row = list.value?.querySelector('[aria-selected="true"]')
  // У первой строки показываем и заголовок группы над ней.
  if (active.value === 0) list.value?.scrollTo(0, 0)
  else row?.scrollIntoView({ block: 'nearest' })
}

function finish(run: () => void) {
  after(run)
  ui.paletteOpen = false
}

function showActions(row = current.value) {
  if (!row?.actions || acting.value) return
  acting.value = row as Entry
  query.value = ''
  active.value = 0
  input.value?.focus()
}

function back() {
  const entry = acting.value
  acting.value = undefined
  query.value = lastQuery
  void nextTick(() => move(Math.max(0, rows.value.findIndex((row) => row.id === entry?.id))))
}

let lastQuery = ''
watch(query, (now) => {
  if (!acting.value) lastQuery = now
}, { flush: 'sync' })

function copy(row = current.value) {
  if (row?.copy) finish(() => void copyText(row.copy!))
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  const ctrl = event.ctrlKey || event.metaKey
  const field = event.target as HTMLInputElement
  if (event.key === 'ArrowDown') void move(active.value + 1)
  else if (event.key === 'ArrowUp') void move(active.value - 1)
  else if (event.key === 'Enter') current.value && finish(current.value.run)
  else if (event.key === 'Tab') {
    if (event.shiftKey && acting.value) back()
    else showActions()
  } else if (event.key === 'Backspace' && acting.value && !query.value) back()
  else if (ctrl && event.code === 'KeyK') ui.paletteOpen = false
  // Выделенный в поле текст копируется как обычно.
  else if (ctrl && event.code === 'KeyC' && !event.shiftKey && field.selectionStart === field.selectionEnd && current.value?.copy) copy()
  else return
  event.preventDefault()
}

function onEscape(event: Event) {
  if (!acting.value) return
  event.preventDefault()
  back()
}
</script>

<template>
  <DialogRoot v-model:open="ui.paletteOpen">
    <DialogPortal>
      <DialogOverlay class="scrim" />
      <DialogContent class="palette" :aria-describedby="undefined" @close-auto-focus="onClose" @escape-key-down="onEscape">
        <DialogTitle class="sr-only">Поиск и команды</DialogTitle>
        <div class="field">
          <button v-if="acting" class="icon-btn" type="button" tabindex="-1" aria-label="Назад к результатам" @click="back"><ArrowLeft class="icon" /></button>
          <Search v-else class="icon lens" />
          <span v-if="acting" class="subject">{{ acting.hint }} {{ acting.title }}</span>
          <input
            ref="input"
            v-model="query"
            :placeholder="acting ? 'Что сделать' : 'Задачи, заметки, проекты и команды'"
            :aria-label="acting ? `Действие: ${acting.title}` : 'Найти'"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            :aria-activedescendant="current ? `palette-${active}` : undefined"
            autocomplete="off"
            spellcheck="false"
            @keydown="onKeydown"
          >
        </div>

        <div id="palette-list" ref="list" class="list" role="listbox" aria-label="Результаты">
          <div v-for="(group, g) in groups" :key="group.label" role="group" :aria-label="group.label">
            <div class="group">{{ group.label }}<span v-if="group.total">{{ group.rows.length }} из {{ group.total }}</span></div>
            <div
              v-for="(row, i) in group.rows"
              :id="`palette-${starts[g]! + i}`"
              :key="row.id"
              class="row"
              :class="{ danger: row.danger }"
              role="option"
              :aria-selected="starts[g]! + i === active"
              :style="{ '--spine': row.color ? `var(--c-${row.color})` : 'transparent' }"
              @pointermove="active = starts[g]! + i"
              @click="finish(row.run)"
            >
              <component :is="row.icon" v-bind="row.iconProps" class="icon" />
              <span v-if="row.hint" class="hint">{{ row.hint }}</span>
              <span class="title"><template v-for="(part, p) in splitMatches(row.title, acting || row.id.startsWith('create:') ? [] : found.words)" :key="p"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></span>
              <span v-if="row.note" class="note">{{ row.note }}</span>
              <KeyCombo v-if="row.combo" :combo="row.combo" />
              <span v-if="starts[g]! + i === active && row.actions" class="buttons">
                <button v-if="row.copy" type="button" tabindex="-1" title="Скопировать" aria-label="Скопировать" @click.stop="copy(row)"><Copy class="icon" /></button>
                <button type="button" tabindex="-1" title="Действия" aria-label="Действия" @click.stop="showActions(row)"><Ellipsis class="icon" /></button>
              </span>
            </div>
          </div>
          <p v-if="!rows.length" class="empty">Такого действия нет</p>
        </div>

        <div class="footer" aria-hidden="true">
          <span><kbd>Enter</kbd> {{ acting ? 'выполнить' : 'открыть' }}</span>
          <span v-if="current?.actions"><kbd>Tab</kbd> действия</span>
          <span v-if="current?.copy"><KeyCombo combo="Ctrl+KeyC" /> скопировать</span>
          <span class="last"><kbd>Esc</kbd> {{ acting ? 'назад' : 'закрыть' }}</span>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.palette {
  position: fixed;
  top: 12vh;
  left: 50%;
  z-index: 50;
  display: flex;
  flex-direction: column;
  width: min(620px, calc(100vw - 24px));
  max-height: min(520px, 76vh);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--raised);
  box-shadow: var(--shadow);
  overflow: hidden;
  translate: -50% 0;
  animation: pop 0.12s var(--ease);
}

.field {
  display: flex;
  align-items: center;
  flex: none;
  gap: 10px;
  height: 48px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line);
}

.lens {
  flex: none;
  color: var(--text-2);
}

.subject {
  flex: 0 1 auto;
  max-width: 55%;
  overflow: hidden;
  padding: 2px 8px;
  border-radius: var(--r-sm);
  background: var(--active);
  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

input {
  flex: 1;
  min-width: 80px;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  font-size: var(--text-md);
}

input::placeholder {
  color: var(--text-2);
}

.list {
  flex: 1;
  min-height: 0;
  padding: 0 6px 6px;
  overflow-y: auto;
}

.group {
  display: flex;
  justify-content: space-between;
  padding: 10px 10px 4px;
  color: var(--text-2);
  font-size: var(--text-xs);
}

.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  padding: 0 10px;
  border-radius: var(--r-md);
  font-size: var(--text-sm);
  cursor: default;
  scroll-margin: 6px;
}

.row::before {
  content: '';
  position: absolute;
  inset: 7px auto 7px 0;
  width: 3px;
  background: var(--spine);
}

.row[aria-selected='true'] {
  background: var(--active);
}

.row > .icon {
  flex: none;
}

.hint {
  flex: none;
  color: var(--text-2);
  font-size: var(--text-xs);
}

.title {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

mark {
  background: none;
  color: var(--accent);
  font-weight: 600;
}

.note {
  flex: 1 1 0;
  min-width: 60px;
  overflow: hidden;
  color: var(--text-2);
  font-size: var(--text-xs);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row :deep(.combo),
.buttons {
  margin-left: auto;
}

.note + .buttons {
  margin-left: 0;
}

.buttons {
  display: flex;
  flex: none;
}

.buttons button {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: var(--r-sm);
  background: none;
  color: var(--text-2);
}

.buttons button:hover {
  background: var(--hover);
  color: var(--text);
}

.danger,
.danger :deep(.icon) {
  color: var(--danger);
}

.empty {
  padding: var(--s4) 10px;
  color: var(--text-2);
  font-size: var(--text-sm);
}

.footer {
  display: flex;
  flex: none;
  gap: var(--s4);
  padding: 7px 14px;
  border-top: 1px solid var(--line);
  color: var(--text-2);
  font-size: var(--text-xs);
}

.last {
  margin-left: auto;
}

@media (hover: none) {
  .footer {
    display: none;
  }
}
</style>
