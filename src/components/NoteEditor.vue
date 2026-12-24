<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowLeft, CodeXml, Copy, Ellipsis, Eye, ListChecks, Pencil, Pin, Plus, Star, X } from '@lucide/vue'
import { STATUSES, type Note, type NotePatch } from '@/db/types'
import { projectById, projects } from '@/db/projects'
import { allCategories, writeNote } from '@/db/notes'
import { createTask, taskById, taskKey, tasks } from '@/db/tasks'
import { formatMoment } from '@/lib/dates'
import { changeNote, drafts, eraseNotes, noteMenu, restoreNote } from '@/lib/note-actions'
import { openPicker } from '@/lib/picker'
import { prefs } from '@/lib/prefs'
import { keepUnsaved } from '@/lib/rescue'
import { openTask } from '@/lib/task-actions'
import { attempt, copyText } from '@/lib/toast'
import { ui } from '@/lib/ui'
import ActionMenu from './ActionMenu.vue'
import EntityPicker from './EntityPicker.vue'
import MarkdownEditor from './MarkdownEditor.vue'
import MarkdownView from './MarkdownView.vue'
import ProjectMark from './ProjectMark.vue'
import StatusIcon from './StatusIcon.vue'
import TagInput from './TagInput.vue'
import Tip from './Tip.vue'

// note нет, пока в новую заметку ничего не ввели. Родитель пересоздаёт редактор для каждой заметки.
const props = defineProps<{ id: string; note?: Note; narrow: boolean }>()
defineEmits<{ back: [] }>()

const draft = drafts.get(props.id)
const meta = computed(() => ({
  projectId: null, category: '', tags: [] as string[], taskIds: [] as string[], pinned: false, favorite: false, ...draft, ...props.note,
}))
const trashed = computed(() => !!props.note?.deletedAt)

const title = ref(props.note?.title ?? draft?.title ?? '')
const body = ref(props.note?.body ?? draft?.body ?? '')
const editor = ref<InstanceType<typeof MarkdownEditor>>()
const reading = ref<HTMLElement>()
// Новую заметку всегда открываем для письма, даже если обычно включён просмотр.
const preview = ref(prefs.notes.preview && !!props.note)

const state = ref<'saved' | 'dirty' | 'failed'>('saved')
let timer: ReturnType<typeof setTimeout> | undefined
let savedAt = 0
/** Текст, который в последний раз был одинаков здесь и в базе. */
let known = { title: title.value, body: body.value }

/** Показывает правку из другой вкладки или с другого устройства. */
function adopt() {
  const note = props.note
  clearTimeout(adoptTimer)
  if (!note || state.value !== 'saved') return
  if (note.title !== title.value || note.body !== body.value) {
    // Ответ базы на прошлую запись мог опоздать, новое он затирать не должен.
    const wait = savedAt + 1000 - Date.now()
    if (wait > 0) {
      adoptTimer = setTimeout(adopt, wait)
      return
    }
    title.value = note.title
    body.value = note.body
  }
  known = { title: note.title, body: note.body }
}
let adoptTimer: ReturnType<typeof setTimeout> | undefined
watch(() => props.note, adopt)

function edited() {
  state.value = 'dirty'
  clearTimeout(timer)
  timer = setTimeout(flush, 300)
}

function setBody(text: string) {
  body.value = text
  edited()
}

async function flush() {
  clearTimeout(timer)
  if (state.value === 'saved') return
  const text = { title: title.value, body: body.value }
  if (!props.note && !text.title.trim() && !text.body.trim()) return
  // Только изменённое: иначе вместе с текстом вернулся бы старый заголовок.
  const changes: NotePatch = { ...(text.title !== known.title && { title: text.title }), ...(text.body !== known.body && { body: text.body }) }
  const seen = known.body
  savedAt = Date.now()
  const saved = await attempt(() => writeNote(props.id, changes, draft, seen), 'Не удалось сохранить заметку. Скопируйте текст, чтобы не потерять')
  if (saved === undefined) {
    state.value = 'failed'
    return
  }
  known = text
  // Пока шла запись, могли напечатать ещё.
  if (text.title === title.value && text.body === body.value) state.value = 'saved'
}

const patch = (changes: NotePatch) => changeNote(props.id, changes)

function onHide() {
  if (state.value === 'saved') return
  if (title.value.trim() || body.value.trim() || props.note) keepUnsaved({ id: props.id, title: title.value, body: body.value, create: draft })
  void flush()
}

const onVisibility = () => document.visibilityState === 'hidden' && onHide()

onMounted(async () => {
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', onHide)
  if (!ui.focusEditor) return
  ui.focusEditor = false
  await nextTick()
  editor.value?.focus()
})
onBeforeUnmount(() => {
  clearTimeout(adoptTimer)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('pagehide', onHide)
  void flush()
})

async function togglePreview() {
  preview.value = !preview.value
  prefs.notes.preview = preview.value
  await nextTick()
  focus()
}

const focus = () => (preview.value ? reading.value : editor.value)?.focus()

async function onTitleEnter() {
  if (preview.value) await togglePreview()
  editor.value?.focus()
}

const project = computed(() => (meta.value.projectId ? projectById.value.get(meta.value.projectId) : undefined))

function pickProject(event: Event) {
  const options = [
    { value: null as string | null, label: 'Без проекта' },
    ...(projects.value ?? []).map((p) => ({ value: p.id as string | null, label: p.name, icon: ProjectMark, iconProps: { project: p } })),
  ]
  openPicker<string | null>(event.currentTarget as HTMLElement, options, meta.value.projectId, (projectId) => void patch({ projectId }))
}

const linked = computed(() => meta.value.taskIds.flatMap((id) => taskById.value.get(id) ?? []))
const candidates = computed(() =>
  (tasks.value ?? [])
    .filter((t) => !t.archivedAt && !meta.value.taskIds.includes(t.id))
    // Сначала задачи того же проекта, затем свежие.
    .sort((a, b) => Number(b.projectId === meta.value.projectId) - Number(a.projectId === meta.value.projectId) || b.updatedAt - a.updatedAt)
    .map((t) => ({ id: t.id, label: t.title, hint: taskKey(t) })),
)
const link = (id: string) => patch({ taskIds: [...meta.value.taskIds, id] })

async function createLinked(text: string) {
  const id = await attempt(() => createTask({ title: text, projectId: meta.value.projectId }), 'Не удалось создать задачу')
  if (id) await link(id)
}

defineExpose({ focus, togglePreview })
</script>

<template>
  <article class="note" aria-label="Заметка">
    <header>
      <button v-if="narrow" class="icon-btn" type="button" aria-label="К списку заметок" @click="$emit('back')"><ArrowLeft class="icon" /></button>
      <span class="state" :class="{ failed: state === 'failed' }" role="status">
        {{ state === 'failed' ? 'Не сохранено' : state === 'dirty' ? 'Сохраняется…' : note && !trashed ? 'Сохранено' : '' }}
      </span>
      <template v-if="!trashed">
        <template v-if="!preview">
          <Tip text="Пункт чек-листа" combo="Ctrl+Enter"><button class="icon-btn" type="button" aria-label="Пункт чек-листа" @click="editor?.checklist()"><ListChecks class="icon" /></button></Tip>
          <Tip text="Блок кода"><button class="icon-btn" type="button" aria-label="Блок кода" @click="editor?.codeBlock()"><CodeXml class="icon" /></button></Tip>
          <span class="divider" />
        </template>
        <Tip :text="preview ? 'Править' : 'Просмотр'" combo="Ctrl+KeyE">
          <button class="icon-btn" type="button" :aria-label="preview ? 'Править' : 'Просмотр'" @click="togglePreview"><component :is="preview ? Pencil : Eye" class="icon" /></button>
        </Tip>
      </template>
      <Tip text="Скопировать текст"><button class="icon-btn" type="button" aria-label="Скопировать текст" :disabled="!body" @click="copyText(body)"><Copy class="icon" /></button></Tip>
      <template v-if="note && !trashed">
        <Tip :text="note.pinned ? 'Открепить' : 'Закрепить'"><button class="icon-btn" :class="{ on: note.pinned }" type="button" :aria-pressed="note.pinned" aria-label="Закрепить" @click="patch({ pinned: !note.pinned })"><Pin class="icon" /></button></Tip>
        <Tip :text="note.favorite ? 'Убрать из избранного' : 'В избранное'"><button class="icon-btn" :class="{ on: note.favorite }" type="button" :aria-pressed="note.favorite" aria-label="В избранное" @click="patch({ favorite: !note.favorite })"><Star class="icon" /></button></Tip>
      </template>
      <ActionMenu v-if="note" kind="dropdown" :entries="noteMenu(note)">
        <button class="icon-btn" type="button" aria-label="Действия с заметкой"><Ellipsis class="icon" /></button>
      </ActionMenu>
    </header>

    <div v-if="trashed" class="banner">
      Заметка в корзине
      <button class="btn" type="button" @click="restoreNote(note!)">Вернуть</button>
      <button class="btn" type="button" @click="eraseNotes([note!])">Удалить навсегда</button>
    </div>

    <input
      v-model="title"
      class="title"
      placeholder="Без заголовка"
      aria-label="Заголовок"
      maxlength="200"
      :readonly="trashed"
      @input="edited"
      @blur="flush"
      @keydown.enter.prevent="onTitleEnter"
    >

    <div v-if="!trashed" class="meta">
      <button class="chip" type="button" @click="pickProject">
        <ProjectMark v-if="project" :project="project" />{{ project?.name ?? 'Без проекта' }}
      </button>
      <input
        class="category"
        list="note-categories"
        :value="meta.category"
        placeholder="Категория"
        aria-label="Категория"
        maxlength="60"
        @change="patch({ category: ($event.target as HTMLInputElement).value.trim() })"
        @keydown.enter.prevent="($event.target as HTMLElement).blur()"
      >
      <datalist id="note-categories"><option v-for="name in allCategories" :key="name" :value="name" /></datalist>
      <TagInput :tags="meta.tags" placeholder="Тег" @change="(tags) => patch({ tags })" />
      <span v-for="task in linked" :key="task.id" class="chip linked">
        <button type="button" :title="`${STATUSES[task.status]}. ${task.title}`" @click="openTask(task.id)"><StatusIcon :status="task.status" /><span>{{ taskKey(task) }} {{ task.title }}</span></button>
        <button class="unlink" type="button" :aria-label="`Отвязать ${taskKey(task)}`" @click="patch({ taskIds: meta.taskIds.filter((t) => t !== task.id) })"><X /></button>
      </span>
      <EntityPicker :items="candidates" placeholder="Найти или создать задачу" create-label="Новая задача" empty="Введите название, чтобы создать задачу" @pick="link" @create="createLinked">
        <button class="chip add" type="button"><Plus class="icon" />Задача</button>
      </EntityPicker>
    </div>

    <div class="content">
      <div v-if="preview || trashed" ref="reading" class="reading" tabindex="0" role="region" aria-label="Текст заметки">
        <MarkdownView v-if="body.trim()" :source="body" :readonly="trashed" @change="setBody" />
        <p v-else class="blank">Пустая заметка</p>
      </div>
      <MarkdownEditor v-else ref="editor" :text="body" :readonly="false" @change="setBody" />
    </div>

    <footer v-if="note">Создана {{ formatMoment(note.createdAt) }}, изменена {{ formatMoment(note.updatedAt) }}</footer>
  </article>
</template>

<style scoped>
.note {
  --editor-pad: max(24px, calc((100cqw - 760px) / 2));
  --editor-bg: var(--bg);

  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  container-type: inline-size;
}

header {
  display: flex;
  align-items: center;
  flex: none;
  gap: 2px;
  height: 44px;
  padding: 0 var(--s4) 0 24px;
}

.state {
  margin-right: auto;
  color: var(--text-2);
  font-size: var(--text-xs);
}

.failed {
  color: var(--danger);
}

.divider {
  width: 1px;
  height: 16px;
  margin: 0 5px;
  background: var(--line);
}

.icon-btn:disabled {
  opacity: 0.4;
  pointer-events: none;
}

.on {
  color: var(--accent);
}

.on :deep(svg) {
  fill: currentColor;
}

.banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s2);
  padding: var(--s2) 24px;
  border-block: 1px solid var(--line);
  background: var(--surface);
  font-size: var(--text-sm);
}

.title {
  flex: none;
  padding: 6px var(--editor-pad) 4px;
  border: 0;
  outline: none;
  background: none;
  font-size: 21px;
  font-weight: 650;
  letter-spacing: -0.01em;
  text-overflow: ellipsis;
}

.title::placeholder {
  color: var(--text-2);
  opacity: 0.6;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  flex: none;
  gap: 4px;
  padding: 0 calc(var(--editor-pad) - 8px) var(--s2);
  color: var(--text-2);
  font-size: var(--text-sm);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 260px;
  height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-md);
  background: none;
}

.chip:hover {
  background: var(--hover);
  color: var(--text);
}

.add .icon {
  width: 13px;
  height: 13px;
}

.category {
  width: 104px;
  height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  field-sizing: content;
  min-width: 84px;
  max-width: 200px;
}

.category::-webkit-calendar-picker-indicator {
  display: none !important;
}

.category:hover {
  background: var(--hover);
}

.category::placeholder {
  color: var(--text-2);
}

.meta :deep(.tags input) {
  flex: none;
  width: auto;
  min-width: 48px;
  max-width: 200px;
  height: 26px;
  field-sizing: content;
}

.linked {
  padding-right: 2px;
  border: 1px solid var(--line);
}

.linked button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
}

.linked span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.linked .unlink {
  flex: none;
  justify-content: center;
  width: 20px;
  height: 20px;
}

.unlink svg {
  width: 12px;
  height: 12px;
}

.content {
  flex: 1;
  min-height: 0;
}

.reading {
  height: 100%;
  padding: 4px var(--editor-pad) var(--s6);
  overflow-y: auto;
  font-size: 15px;
}

.reading:focus-visible {
  outline: none;
}

.blank {
  color: var(--text-2);
}

footer {
  flex: none;
  padding: 6px 24px;
  border-top: 1px solid var(--line);
  color: var(--text-2);
  font-size: var(--text-xs);
}

@media (max-width: 860px) {
  .note {
    --editor-pad: 16px;
  }

  header {
    padding: 0 var(--s2);
  }

  footer {
    padding-inline: 16px;
  }
}
</style>
