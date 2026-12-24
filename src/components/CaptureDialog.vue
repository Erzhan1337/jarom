<script setup lang="ts">
import { computed, nextTick, ref, watch, type Component } from 'vue'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { CalendarDays, CircleCheckBig, Hash, NotebookPen, X } from '@lucide/vue'
import { PRIORITIES, type Priority } from '@/db/types'
import { projectById, projects } from '@/db/projects'
import { allTags } from '@/db/tags'
import { captureDraft, clearCapture, isEmpty, parse, saveCapture } from '@/lib/capture'
import { projectMention, type CaptureKind, type Mark } from '@/lib/capture-parse'
import { formatDay, today } from '@/lib/dates'
import { useDialogFocus } from '@/lib/dialog-focus'
import { prefs } from '@/lib/prefs'
import { scopeProject } from '@/lib/scope'
import { priorityNames } from '@/lib/task-query'
import { ui } from '@/lib/ui'
import KeyCombo from './KeyCombo.vue'
import PriorityIcon from './PriorityIcon.vue'
import ProjectMark from './ProjectMark.vue'

const kinds: { value: CaptureKind; label: string; combo: string; icon: Component }[] = [
  { value: 'task', label: 'Задача', combo: 'Alt+KeyT', icon: CircleCheckBig },
  { value: 'note', label: 'Заметка', combo: 'Alt+KeyN', icon: NotebookPen },
]

const field = ref<HTMLTextAreaElement>()
const caret = ref(0)
const saving = ref(false)
const { after, onClose } = useDialogFocus(() => ui.captureOpen)

const captured = computed(() => parse(captureDraft.text, prefs.capture, captureDraft.ignored))
const project = computed(() => {
  const id = captured.value.marks.find((m) => m.kind === 'project')?.value
  return id ? projectById.value.get(id) : captureDraft.useScope ? scopeProject.value : undefined
})
const others = computed(() => captured.value.marks.filter((m) => m.kind !== 'project'))

function dropProject() {
  const mark = captured.value.marks.find((m) => m.kind === 'project')
  if (mark) captureDraft.ignored.add(mark.raw)
  else captureDraft.useScope = false
  field.value?.focus()
}

function drop(mark: Mark) {
  captureDraft.ignored.add(mark.raw)
  field.value?.focus()
}

const label = (mark: Mark) =>
  mark.kind === 'due' ? formatDay(mark.value, today.value) : mark.kind === 'priority' ? PRIORITIES[mark.value as Priority] : mark.value

// Подсказки после @, # и !
interface Suggestion {
  insert: string
  label: string
  icon: Component
  iconProps?: Record<string, unknown>
}

const token = computed(() => /(?:^|\s)([@#!][^\s@#!]*)$/.exec(captureDraft.text.slice(0, caret.value))?.[1])
const dismissed = ref<string>()
const active = ref(0)

const suggestions = computed<Suggestion[]>(() => {
  const text = token.value
  if (!text || text === dismissed.value) return []
  const typed = text.slice(1).toLowerCase()
  const list: Suggestion[] =
    text[0] === '@'
      ? (projects.value ?? [])
          .filter((p) => `${p.name} ${p.key}`.toLowerCase().includes(typed.replace(/-/g, ' ')))
          .map((p) => ({ insert: `@${projectMention(p, projects.value!)}`, label: p.name, icon: ProjectMark, iconProps: { project: p } }))
      : text[0] === '#'
        ? allTags.value.filter((tag) => tag.toLowerCase().startsWith(typed)).map((tag) => ({ insert: `#${tag}`, label: tag, icon: Hash }))
        : prefs.capture === 'task'
          ? priorityNames
              .filter((name) => name !== 'none' && name.startsWith(typed))
              .map((name) => ({ insert: `!${name}`, label: PRIORITIES[name], icon: PriorityIcon, iconProps: { priority: name } }))
          : []
  // Уже дописано до конца: подсказывать нечего.
  return list.some((s) => s.insert.toLowerCase() === text.toLowerCase()) ? [] : list.slice(0, 6)
})

// Новый тег может быть началом существующего, поэтому Enter его не подменяет, пока подсказку не выбрали.
watch(suggestions, () => (active.value = token.value?.[0] === '#' ? -1 : 0))

const syncCaret = () => (caret.value = field.value?.selectionStart ?? 0)

async function accept(index: number) {
  const suggestion = suggestions.value[index]
  if (!suggestion || !token.value) return
  const from = caret.value - token.value.length
  const tail = captureDraft.text.slice(caret.value)
  const insert = `${suggestion.insert}${tail.startsWith(' ') ? '' : ' '}`
  captureDraft.text = captureDraft.text.slice(0, from) + insert + tail
  await nextTick()
  const at = from + insert.length
  field.value?.focus()
  field.value?.setSelectionRange(at, at)
  syncCaret()
}

async function submit(open = false) {
  if (saving.value || isEmpty(captured.value)) return
  saving.value = true
  const scope = captureDraft.useScope ? prefs.scope : null
  const kind = prefs.capture
  const record = captured.value
  if (open) {
    // Открывать запись нужно после закрытия окна, иначе она не получит фокус.
    after(() => void saveCapture(kind, record, scope, true).then((ok) => ok && clearCapture()))
    ui.captureOpen = false
  } else if (await saveCapture(kind, record, scope)) {
    clearCapture()
    ui.captureOpen = false
  }
  saving.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  const shown = suggestions.value.length
  if (shown && event.key === 'ArrowDown') active.value = (active.value + 1) % shown
  else if (shown && event.key === 'ArrowUp') active.value = (Math.max(active.value, 0) - 1 + shown) % shown
  else if (shown && event.key === 'Tab' && !event.shiftKey) void accept(Math.max(active.value, 0))
  else if (event.key === 'Enter' && !event.shiftKey) {
    if (event.ctrlKey || event.metaKey) void submit(true)
    else if (shown && active.value >= 0) void accept(active.value)
    else void submit()
  } else return
  event.preventDefault()
}

function onDialogKeydown(event: KeyboardEvent) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const kind = kinds.find((k) => k.combo === `Alt+${event.code}`)
  if (!kind) return
  event.preventDefault()
  prefs.capture = kind.value
  field.value?.focus()
}

function onEscape(event: Event) {
  if (!suggestions.value.length) return
  event.preventDefault()
  dismissed.value = token.value
}

function onOpen(event: Event) {
  event.preventDefault()
  const end = captureDraft.text.length
  field.value?.focus()
  field.value?.setSelectionRange(end, end)
  syncCaret()
}
</script>

<template>
  <DialogRoot v-model:open="ui.captureOpen">
    <DialogPortal>
      <DialogOverlay class="scrim" />
      <DialogContent class="capture" :aria-describedby="undefined" @open-auto-focus="onOpen" @close-auto-focus="onClose" @escape-key-down="onEscape" @keydown="onDialogKeydown">
        <DialogTitle class="sr-only">Быстрое добавление</DialogTitle>
        <RadioGroupRoot v-model="prefs.capture" class="kinds" orientation="horizontal" aria-label="Что создать">
          <RadioGroupItem v-for="kind in kinds" :key="kind.value" :value="kind.value" class="kind">
            <component :is="kind.icon" class="icon" />{{ kind.label }}<KeyCombo class="combo" :combo="kind.combo" />
          </RadioGroupItem>
        </RadioGroupRoot>

        <textarea
          ref="field"
          v-model="captureDraft.text"
          rows="2"
          :placeholder="prefs.capture === 'task' ? 'Починить вход !high #backend @проект завтра' : 'Мысль, команда, кусок кода'"
          :aria-label="prefs.capture === 'task' ? 'Название задачи' : 'Текст заметки'"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="!!suggestions.length"
          aria-controls="capture-suggestions"
          :aria-activedescendant="suggestions.length && active >= 0 ? `capture-${active}` : undefined"
          @keydown="onKeydown"
          @input="syncCaret(); dismissed = undefined"
          @keyup="syncCaret"
          @click="syncCaret"
        />

        <ul v-if="suggestions.length" id="capture-suggestions" class="suggestions" role="listbox" aria-label="Подсказки">
          <li
            v-for="(item, i) in suggestions"
            :id="`capture-${i}`"
            :key="item.insert"
            class="popup-item"
            role="option"
            :aria-selected="i === active"
            :data-highlighted="i === active ? '' : undefined"
            @pointermove="active = i"
            @mousedown.prevent
            @click="accept(i)"
          >
            <component :is="item.icon" v-bind="item.iconProps" class="icon" />{{ item.label }}
          </li>
        </ul>

        <div v-if="project || others.length" class="chips" aria-label="Распознано">
          <span v-if="project" class="chip"><ProjectMark :project="project" />{{ project.name }}<button type="button" aria-label="Без проекта" title="Без проекта" @click="dropProject"><X /></button></span>
          <span v-for="mark in others" :key="mark.raw" class="chip">
            <PriorityIcon v-if="mark.kind === 'priority'" :priority="mark.value as Priority" />
            <component :is="mark.kind === 'due' ? CalendarDays : Hash" v-else class="icon" />
            {{ label(mark) }}
            <button type="button" :aria-label="`Оставить «${mark.raw}» текстом`" :title="`Оставить «${mark.raw}» текстом`" @click="drop(mark)"><X /></button>
          </span>
        </div>

        <div class="footer">
          <span class="keys"><kbd>Shift</kbd> <kbd>Enter</kbd> новая строка</span>
          <span class="keys"><KeyCombo combo="Ctrl+Enter" /> добавить и открыть</span>
          <button class="btn btn-primary" type="button" :disabled="isEmpty(captured)" @click="submit()">Добавить</button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.capture {
  position: fixed;
  top: 16vh;
  left: 50%;
  z-index: 50;
  display: flex;
  flex-direction: column;
  width: min(580px, calc(100vw - 24px));
  max-height: 72vh;
  padding: 10px 12px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--raised);
  box-shadow: var(--shadow);
  translate: -50% 0;
  animation: pop 0.12s var(--ease);
}

.kinds {
  display: flex;
  gap: 2px;
}

.kind {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 9px;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  color: var(--text-2);
  font-size: var(--text-sm);
  font-weight: 500;
}

.kind:hover {
  color: var(--text);
}

.kind[data-state='checked'] {
  background: var(--active);
  color: var(--text);
}

textarea {
  flex: 0 1 auto;
  min-height: 60px;
  max-height: 40vh;
  margin-top: 6px;
  padding: 6px 9px;
  border: 0;
  outline: none;
  background: none;
  font-size: var(--text-md);
  line-height: 1.5;
  resize: none;
  field-sizing: content;
}

textarea::placeholder {
  color: var(--text-2);
  opacity: 0.8;
}

.suggestions {
  flex: none;
  margin-bottom: 6px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  flex: none;
  gap: 5px;
  padding: 4px 9px 10px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding-left: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  font-size: var(--text-sm);
}

.chip button {
  display: grid;
  place-items: center;
  width: 22px;
  height: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-2);
}

.chip button:hover {
  color: var(--text);
}

.chip button svg {
  width: 12px;
  height: 12px;
}

.footer {
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--s4);
  padding: 10px 0 0 9px;
  border-top: 1px solid var(--line);
  color: var(--text-2);
  font-size: var(--text-xs);
}

.footer .btn {
  margin-left: auto;
}

.btn:disabled {
  opacity: 0.5;
  pointer-events: none;
}

@media (hover: none), (max-width: 560px) {
  .keys,
  .combo {
    display: none;
  }
}
</style>
