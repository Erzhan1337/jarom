<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ExternalLink, Ellipsis, FileText, Plus, X } from '@lucide/vue'
import { PRIORITIES, STATUSES, type ChecklistItem, type Task } from '@/db/types'
import { projectById } from '@/db/projects'
import { createTask, subtasksOf, taskById, taskKey, updateTask } from '@/db/tasks'
import { allLinkable, notesOfTask } from '@/db/notes'
import { formatMoment } from '@/lib/dates'
import { changeNote, newNote, openNote } from '@/lib/note-actions'
import { noteTitle } from '@/lib/note-text'
import { changeTask, openTask, pickPriority, pickProject, pickStatus, taskMenu } from '@/lib/task-actions'
import { attempt, copyText } from '@/lib/toast'
import { ui } from '@/lib/ui'
import { normalizeUrl, shortUrl } from '@/lib/url'
import ActionMenu from './ActionMenu.vue'
import EntityPicker from './EntityPicker.vue'
import DueLabel from './DueLabel.vue'
import PriorityIcon from './PriorityIcon.vue'
import ProjectMark from './ProjectMark.vue'
import StatusIcon from './StatusIcon.vue'
import TagInput from './TagInput.vue'
import Tip from './Tip.vue'

// Разбор Markdown тяжёлый и нужен не каждой задаче, поэтому загружается отдельно.
const MarkdownView = defineAsyncComponent(() => import('./MarkdownView.vue'))

// Родитель пересоздаёт панель для каждой задачи, поэтому черновики не смешиваются.
const props = defineProps<{ task: Task }>()
defineEmits<{ close: [] }>()

const project = computed(() => (props.task.projectId ? projectById.value.get(props.task.projectId) : undefined))
const parent = computed(() => (props.task.parentId ? taskById.value.get(props.task.parentId) : undefined))
const children = computed(() => subtasksOf.value.get(props.task.id) ?? [])
const el = (event: Event) => event.currentTarget as HTMLElement

// Текст сохраняется сам: через паузу в наборе, при уходе с поля, вкладки и при закрытии панели.
const titleInput = ref<HTMLTextAreaElement>()
const title = ref(props.task.title)
const description = ref(props.task.description)
let dirty = false
// Отправляем в базу только то, что правили здесь: другое поле могло измениться на другом устройстве.
let known = { title: props.task.title, description: props.task.description }
let timer: ReturnType<typeof setTimeout> | undefined

watch(() => props.task, (task) => {
  if (dirty) return
  title.value = task.title
  description.value = task.description
  known = { title: task.title, description: task.description }
})

function edited() {
  dirty = true
  clearTimeout(timer)
  timer = setTimeout(flush, 400)
}

async function flush() {
  clearTimeout(timer)
  if (!dirty) return
  dirty = false
  const text = { title: title.value.replace(/\s*\n\s*/g, ' ').trim() || props.task.title, description: description.value }
  const patch = {
    ...(text.title !== known.title && { title: text.title }),
    ...(text.description !== known.description && { description: text.description }),
  }
  if (!Object.keys(patch).length) return
  const saved = await attempt(async () => {
    await updateTask(props.task.id, patch)
    return true
  }, 'Не удалось сохранить задачу. Текст остался в полях')
  if (saved) known = text
  else dirty = true
}

function finishTitle() {
  if (!title.value.trim()) title.value = props.task.title
  void flush()
}

const describing = ref(false)
const descriptionInput = ref<HTMLTextAreaElement>()

async function describe(event: MouseEvent) {
  // Ссылки, галочки и выделение текста работают без перехода к правке.
  if ((event.target as HTMLElement).closest('a, button, input') || getSelection()?.toString()) return
  describing.value = true
  await nextTick()
  descriptionInput.value?.focus()
}

function finishDescription() {
  describing.value = false
  void flush()
}

function changeDescription(text: string) {
  description.value = text
  edited()
}

const linkedNotes = computed(() => notesOfTask.value.get(props.task.id) ?? [])
const noteItems = computed(() => allLinkable.value.filter((n) => !n.taskIds.includes(props.task.id)).map((n) => ({ id: n.id, label: noteTitle(n) })))

function linkNote(id: string) {
  const note = allLinkable.value.find((n) => n.id === id)
  if (note) void changeNote(id, { taskIds: [...note.taskIds, props.task.id] })
}

const onHide = () => void flush()
onMounted(() => {
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', onHide)
  if (ui.focusPanel) titleInput.value?.focus()
  ui.focusPanel = false
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onHide)
  window.removeEventListener('pagehide', onHide)
  void flush()
})

// Чек-лист правится в своей копии: быстрые правки подряд не должны затирать друг друга.
const copy = (items: ChecklistItem[]) => items.map((item) => ({ ...item }))
const checklist = ref(copy(props.task.checklist))
let writes = 0
watch(() => props.task.checklist, (items) => {
  if (!writes) checklist.value = copy(items)
})

async function saveChecklist() {
  writes++
  await changeTask(props.task.id, { checklist: copy(checklist.value) })
  writes--
}

const newItem = ref('')
function addItem() {
  const text = newItem.value.trim()
  if (!text) return
  checklist.value.push({ id: crypto.randomUUID(), text, done: false })
  newItem.value = ''
  void saveChecklist()
}

function renameItem(item: ChecklistItem, event: Event) {
  const text = (event.target as HTMLInputElement).value.trim()
  if (text) item.text = text
  else checklist.value = checklist.value.filter((i) => i.id !== item.id)
  void saveChecklist()
}

function removeItem(id: string) {
  checklist.value = checklist.value.filter((item) => item.id !== id)
  void saveChecklist()
}

const newSubtask = ref('')
async function addSubtask() {
  const text = newSubtask.value.trim()
  if (!text) return
  newSubtask.value = ''
  await attempt(() => createTask({ title: text, parentId: props.task.id, projectId: props.task.projectId }), 'Не удалось создать подзадачу')
}

const newLink = ref('')
const linkError = ref('')
function addLink() {
  const url = normalizeUrl(newLink.value)
  if (url === null) {
    linkError.value = 'Введите адрес сайта, например github.com/user/repo/pull/1'
    return
  }
  linkError.value = ''
  newLink.value = ''
  if (url && !props.task.links.includes(url)) void changeTask(props.task.id, { links: [...props.task.links, url] })
}

function setDue(event: Event) {
  const value = (event.target as HTMLInputElement).value
  // Пока год набирают с клавиатуры, браузер присылает даты вроде 0002-01-01.
  if (value && Number(value.slice(0, 4)) < 2000) return
  void changeTask(props.task.id, { due: value || null })
}
</script>

<template>
  <aside class="panel" :aria-label="`Задача ${taskKey(task)}`">
    <header>
      <Tip text="Скопировать номер">
        <button class="key" type="button" @click="copyText(taskKey(task))">{{ taskKey(task) }}</button>
      </Tip>
      <span v-if="task.archivedAt" class="archived">В архиве</span>
      <span class="spacer" />
      <ActionMenu kind="dropdown" :entries="taskMenu(task, titleInput!)">
        <button class="icon-btn" type="button" aria-label="Действия с задачей"><Ellipsis class="icon" /></button>
      </ActionMenu>
      <Tip text="Закрыть" combo="Escape">
        <button class="icon-btn" type="button" aria-label="Закрыть задачу" @click="$emit('close')"><X class="icon" /></button>
      </Tip>
    </header>

    <div class="body">
      <button v-if="parent" class="parent" type="button" @click="openTask(parent.id)">
        <StatusIcon :status="parent.status" />Часть задачи {{ taskKey(parent) }}: {{ parent.title }}
      </button>
      <textarea
        ref="titleInput"
        v-model="title"
        class="title"
        rows="1"
        maxlength="300"
        aria-label="Название"
        @input="edited"
        @blur="finishTitle"
        @keydown.enter.prevent="titleInput?.blur()"
      />

      <dl>
        <dt>Статус</dt>
        <dd><button class="value" type="button" @click="pickStatus(el($event), task)"><StatusIcon :status="task.status" />{{ STATUSES[task.status] }}</button></dd>
        <dt>Приоритет</dt>
        <dd><button class="value" type="button" @click="pickPriority(el($event), task)"><PriorityIcon :priority="task.priority" />{{ PRIORITIES[task.priority] }}</button></dd>
        <dt>Проект</dt>
        <dd>
          <button class="value" type="button" :disabled="!!task.parentId" :title="task.parentId ? 'Подзадача всегда в проекте своей задачи' : undefined" @click="pickProject(el($event), task)">
            <ProjectMark v-if="project" :project="project" />{{ project?.name ?? 'Без проекта' }}
          </button>
        </dd>
        <dt><label for="task-due">Срок</label></dt>
        <dd class="due">
          <input id="task-due" class="value" type="date" :value="task.due ?? ''" @change="setDue">
          <button v-if="task.due" class="icon-btn" type="button" aria-label="Убрать срок" title="Убрать срок" @click="changeTask(task.id, { due: null })"><X class="icon" /></button>
        </dd>
        <dt>Теги</dt>
        <dd><TagInput :tags="task.tags" @change="(tags) => changeTask(task.id, { tags })" /></dd>
      </dl>

      <div v-if="description.trim() && !describing" class="described" role="button" tabindex="0" aria-label="Описание. Нажмите, чтобы изменить" @click="describe" @keydown.enter.self="describe($event as unknown as MouseEvent)">
        <MarkdownView :source="description" @change="changeDescription" />
      </div>
      <textarea
        v-else
        ref="descriptionInput"
        v-model="description"
        class="input description"
        rows="4"
        placeholder="Описание, можно в Markdown"
        aria-label="Описание"
        @focus="describing = true"
        @input="edited"
        @blur="finishDescription"
      />

      <section v-if="!task.parentId">
        <h3>Подзадачи <span v-if="children.length">{{ children.filter((t) => t.status === 'done').length }}/{{ children.length }}</span></h3>
        <div v-for="child in children" :key="child.id" class="line">
          <button class="icon-btn" type="button" :aria-label="`Статус: ${STATUSES[child.status]}. Изменить`" :title="STATUSES[child.status]" @click="pickStatus(el($event), child)"><StatusIcon :status="child.status" /></button>
          <button class="child" :class="{ done: child.status === 'done' }" type="button" @click="openTask(child.id)">{{ child.title }}</button>
          <DueLabel v-if="child.due" :task="child" />
        </div>
        <div class="line">
          <Plus class="icon plus" /><input v-model="newSubtask" class="inline" placeholder="Добавить подзадачу" aria-label="Добавить подзадачу" maxlength="300" @keydown.enter.prevent="addSubtask">
        </div>
      </section>

      <section>
        <h3>Чек-лист <span v-if="checklist.length">{{ checklist.filter((i) => i.done).length }}/{{ checklist.length }}</span></h3>
        <div v-for="item in checklist" :key="item.id" class="line">
          <span class="box"><input v-model="item.done" type="checkbox" :aria-label="item.text" @change="saveChecklist"></span>
          <input class="inline" :class="{ done: item.done }" :value="item.text" aria-label="Пункт чек-листа" maxlength="300" @change="renameItem(item, $event)" @keydown.enter.prevent="($event.target as HTMLElement).blur()">
          <button class="icon-btn remove" type="button" :aria-label="`Удалить пункт ${item.text}`" @click="removeItem(item.id)"><X class="icon" /></button>
        </div>
        <div class="line">
          <Plus class="icon plus" /><input v-model="newItem" class="inline" placeholder="Добавить пункт" aria-label="Добавить пункт" maxlength="300" @keydown.enter.prevent="addItem" @blur="addItem">
        </div>
      </section>

      <section>
        <h3>Заметки</h3>
        <div v-for="note in linkedNotes" :key="note.id" class="line">
          <FileText class="icon plus" />
          <button class="child" type="button" @click="openNote(note.id)">{{ noteTitle(note) }}</button>
          <button class="icon-btn remove" type="button" :aria-label="`Отвязать заметку ${noteTitle(note)}`" @click="changeNote(note.id, { taskIds: note.taskIds.filter((t) => t !== task.id) })"><X class="icon" /></button>
        </div>
        <EntityPicker :items="noteItems" placeholder="Найти или создать заметку" create-label="Новая заметка" empty="Введите название, чтобы создать заметку" @pick="linkNote" @create="(title) => newNote({ title, taskIds: [task.id], projectId: task.projectId })">
          <button class="line add-note" type="button"><Plus class="icon plus" /><span>Добавить заметку</span></button>
        </EntityPicker>
      </section>

      <section>
        <h3>Ссылки</h3>
        <div v-for="url in task.links" :key="url" class="line">
          <ExternalLink class="icon plus" />
          <a :href="url" target="_blank" rel="noopener noreferrer">{{ shortUrl(url) }}</a>
          <button class="icon-btn remove" type="button" :aria-label="`Удалить ссылку ${shortUrl(url)}`" @click="changeTask(task.id, { links: task.links.filter((l) => l !== url) })"><X class="icon" /></button>
        </div>
        <div class="line">
          <Plus class="icon plus" /><input v-model="newLink" class="inline" inputmode="url" spellcheck="false" placeholder="Добавить ссылку" aria-label="Добавить ссылку" :aria-invalid="!!linkError" @input="linkError = ''" @keydown.enter.prevent="addLink" @blur="addLink">
        </div>
        <p v-if="linkError" class="field-error" role="alert">{{ linkError }}</p>
      </section>

      <p class="dates">
        Создана {{ formatMoment(task.createdAt) }}<br>
        Изменена {{ formatMoment(task.updatedAt) }}
        <template v-if="task.completedAt"><br>Завершена {{ formatMoment(task.completedAt) }}</template>
      </p>
    </div>
  </aside>
</template>

<style scoped>
.panel {
  display: flex;
  flex: none;
  flex-direction: column;
  width: 400px;
  border-left: 1px solid var(--line);
  background: var(--surface);
}

header {
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--s1);
  height: var(--topbar);
  padding: 0 var(--s3);
  border-bottom: 1px solid var(--line);
}

.key {
  height: 26px;
  padding: 0 6px;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  color: var(--text-2);
  font-size: var(--text-sm);
}

.key:hover {
  background: var(--active);
  color: var(--text);
}

.archived {
  color: var(--text-2);
  font-size: var(--text-xs);
}

.spacer {
  flex: 1;
}

.body {
  display: grid;
  align-content: start;
  flex: 1;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--s4);
  min-height: 0;
  padding: var(--s3) var(--s4) var(--s5);
  overflow-y: auto;
}

.parent {
  display: flex;
  align-items: center;
  gap: 7px;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-2);
  font-size: var(--text-xs);
  white-space: nowrap;
}

.parent:hover {
  color: var(--text);
}

.title {
  field-sizing: content;
  width: calc(100% + 12px);
  margin: 0 -6px calc(-1 * var(--s2));
  padding: 4px 6px;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  font-size: var(--text-lg);
  font-weight: 600;
  line-height: 1.35;
  resize: none;
}

.title:hover {
  background: var(--hover);
}

dl {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr);
  align-items: center;
  row-gap: 2px;
}

dt {
  color: var(--text-2);
  font-size: var(--text-sm);
}

.value {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  font-size: var(--text-sm);
}

.value:hover:not(:disabled) {
  background: var(--active);
}

.value:disabled {
  cursor: default;
  opacity: 0.8;
}

.due {
  display: flex;
  align-items: center;
}

.description {
  field-sizing: content;
  min-height: 88px;
  font-size: var(--text-sm);
}

h3 {
  margin: 0 0 2px;
  font-size: var(--text-sm);
  font-weight: 600;
}

h3 span {
  color: var(--text-2);
  font-weight: 400;
}

.line {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 30px;
}

.line a {
  flex: 1;
  overflow: hidden;
  padding: 0 6px;
  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plus,
.box {
  margin: 0 6px;
  color: var(--text-2);
}

.box {
  display: grid;
  width: 16px;
}

.box input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--accent-solid);
}

.inline,
.child {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 6px;
  overflow: hidden;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  font-size: var(--text-sm);
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inline:hover,
.child:hover {
  background: var(--hover);
}

.inline::placeholder {
  color: var(--text-2);
}

.done {
  color: var(--text-2);
  text-decoration: line-through;
}

.remove {
  opacity: 0;
}

.line:hover .remove,
.remove:focus-visible {
  opacity: 1;
}

.add-note {
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  color: var(--text-2);
  font-size: var(--text-sm);
}

.add-note span {
  padding: 0 6px;
}

.add-note:hover {
  background: var(--hover);
}

.described {
  margin: 0 -8px;
  padding: 6px 8px;
  border-radius: var(--r-md);
  font-size: var(--text-sm);
  cursor: text;
}

.described:hover {
  background: var(--hover);
}

.dates {
  color: var(--text-2);
  font-size: var(--text-xs);
}

@media (hover: none) {
  .remove {
    opacity: 1;
  }
}

@media (max-width: 960px) {
  .panel {
    position: fixed;
    inset: 0 0 0 auto;
    z-index: 30;
    width: min(420px, 100vw);
    box-shadow: var(--shadow);
  }
}
</style>
