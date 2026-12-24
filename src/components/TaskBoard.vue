<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Archive, ListChecks, Plus } from '@lucide/vue'
import { PRIORITIES, STATUSES, type Status, type Task } from '@/db/types'
import { projectById } from '@/db/projects'
import { subtasksOf, taskById, taskKey, updateTask } from '@/db/tasks'
import { archiveTasks, pickPriority } from '@/lib/task-actions'
import { statusNames } from '@/lib/task-query'
import { attempt } from '@/lib/toast'
import { ui } from '@/lib/ui'
import DueLabel from './DueLabel.vue'
import PriorityIcon from './PriorityIcon.vue'
import StatusIcon from './StatusIcon.vue'
import TaskMenuArea from './TaskMenuArea.vue'
import Tip from './Tip.vue'

const props = defineProps<{ tasks: Task[]; selectedId?: string; create: (title: string, status: Status) => Promise<unknown> }>()

const columns = computed(() => statusNames.map((status) => ({ status, tasks: props.tasks.filter((t) => t.status === status) })))
const projectOf = (task: Task) => (task.projectId ? projectById.value.get(task.projectId) : undefined)

function progress(task: Task): string {
  const children = subtasksOf.value.get(task.id) ?? []
  const total = children.length + task.checklist.length
  return total ? `${children.filter((t) => t.status === 'done').length + task.checklist.filter((c) => c.done).length}/${total}` : ''
}

// Кого тащим, известно сразу; dragged отстаёт на кадр и нужен только для вида.
let draggedId: string | undefined
const dragged = ref<string>()
/** Куда встанет карточка: перед beforeId, а без него в конец колонки. */
const target = ref<{ status: Status; beforeId?: string }>()

function start(event: DragEvent, task: Task) {
  event.dataTransfer!.effectAllowed = 'move'
  event.dataTransfer!.setData('text/plain', `${taskKey(task)} ${task.title}`)
  draggedId = task.id
  // Браузер снимает картинку карточки сразу после события, прозрачность включаем позже.
  requestAnimationFrame(() => (dragged.value = draggedId))
}

function over(event: DragEvent, status: Status) {
  if (!draggedId) return
  event.preventDefault()
  event.dataTransfer!.dropEffect = 'move'
  const cards = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-task]')]
  const next = cards.find((card) => {
    if (card.dataset.task === draggedId) return false
    const box = card.getBoundingClientRect()
    return event.clientY < box.top + box.height / 2
  })
  const beforeId = next?.dataset.task
  if (target.value?.status !== status || target.value.beforeId !== beforeId) target.value = { status, beforeId }
}

function leave(event: DragEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) target.value = undefined
}

function drop(event: DragEvent, status: Status) {
  const id = draggedId
  const place = target.value
  finish()
  if (!id || !place) return
  event.preventDefault()
  const visible = props.tasks.filter((t) => t.status === status && t.id !== id)
  const anchor = place.beforeId ? { before: place.beforeId } : { after: visible.at(-1)?.id }
  void attempt(() => updateTask(id, { status }, anchor), 'Не удалось переместить задачу')
}

function finish() {
  draggedId = undefined
  dragged.value = undefined
  target.value = undefined
}

const adding = ref<Status>()
const draft = ref('')

async function startAdding(status: Status) {
  adding.value = status
  draft.value = ''
  await nextTick()
  document.querySelector<HTMLInputElement>('.board .new-card')?.focus()
}

async function add(status: Status) {
  const title = draft.value.trim()
  if (!title) return
  draft.value = ''
  await props.create(title, status)
}
</script>

<template>
  <TaskMenuArea><div class="board">
    <section
      v-for="column in columns"
      :key="column.status"
      class="column"
      :class="{ over: target?.status === column.status }"
      :data-column="column.status"
      :aria-label="STATUSES[column.status]"
      @dragover="over($event, column.status)"
      @dragleave="leave"
      @drop="drop($event, column.status)"
    >
      <header>
        <StatusIcon :status="column.status" />
        <h2>{{ STATUSES[column.status] }}</h2>
        <span class="count">{{ column.tasks.length }}</span>
        <Tip v-if="column.status === 'done' && column.tasks.length" text="Завершённые – в архив">
          <button class="icon-btn first" type="button" aria-label="Отправить завершённые в архив" @click="archiveTasks(column.tasks)">
            <Archive class="icon" />
          </button>
        </Tip>
        <Tip :text="`Новая задача в ${STATUSES[column.status]}`">
          <button class="icon-btn add" type="button" :aria-label="`Новая задача в ${STATUSES[column.status]}`" @click="startAdding(column.status)">
            <Plus class="icon" />
          </button>
        </Tip>
      </header>

      <input
        v-if="adding === column.status"
        v-model="draft"
        class="input new-card"
        placeholder="Название, затем Enter"
        aria-label="Название новой задачи"
        maxlength="300"
        @keydown.enter.prevent="add(column.status)"
        @keydown.esc.stop.prevent="adding = undefined"
        @blur="!draft.trim() && (adding = undefined)"
      >

      <ul>
        <li
          v-for="task in column.tasks"
          :key="task.id"
          class="card"
          :class="{ selected: task.id === selectedId, dragged: task.id === dragged, before: target?.status === column.status && target.beforeId === task.id }"
          :data-task="task.id"
          :style="{ '--spine': projectOf(task) ? `var(--c-${projectOf(task)!.color})` : 'var(--line-strong)' }"
          draggable="true"
          @dragstart="start($event, task)"
          @dragend="finish"
        >
          <RouterLink
            class="title"
            data-row
            draggable="false"
            :to="{ query: { task: task.id } }"
            @click="ui.focusPanel = $event.detail === 0"
          >{{ task.title }}</RouterLink>
          <span v-if="task.parentId && taskById.get(task.parentId)" class="parent">{{ taskById.get(task.parentId)!.title }}</span>
          <span class="meta">
            <button
              class="priority"
              type="button"
              :title="PRIORITIES[task.priority]"
              :aria-label="`Приоритет: ${PRIORITIES[task.priority]}. Изменить`"
              @click="pickPriority($event.currentTarget as HTMLElement, task)"
            ><PriorityIcon :priority="task.priority" /></button>
            <span>{{ taskKey(task) }}</span>
            <DueLabel v-if="task.due" :task="task" />
            <span v-if="progress(task)" class="progress"><ListChecks class="small" aria-hidden="true" />{{ progress(task) }}</span>
            <span v-for="tag in task.tags.slice(0, 2)" :key="tag">#{{ tag }}</span>
          </span>
        </li>
        <li v-if="target?.status === column.status && !target.beforeId" class="end" aria-hidden="true" />
      </ul>
    </section>
  </div></TaskMenuArea>
</template>

<style scoped>
.board {
  display: grid;
  grid-template-columns: repeat(5, minmax(200px, 1fr));
  height: 100%;
  overflow: auto hidden;
}

.column {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--line);
}

.column:last-child {
  border-right: 0;
}

.column.over {
  background: var(--hover);
}

header {
  display: flex;
  align-items: center;
  flex: none;
  gap: 7px;
  height: 38px;
  padding: 0 6px 0 12px;
}

h2 {
  font-size: var(--text-sm);
  font-weight: 600;
  white-space: nowrap;
}

.count {
  margin-right: auto;
  color: var(--text-2);
  font-size: var(--text-sm);
}

.new-card {
  flex: none;
  width: auto;
  margin: 0 var(--s2) var(--s2);
}

ul {
  display: grid;
  align-content: start;
  flex: 1;
  gap: 6px;
  min-height: 0;
  padding: 2px var(--s2) var(--s5);
  overflow-y: auto;
}

.card {
  position: relative;
  display: grid;
  gap: 5px;
  padding: 8px 10px 7px 13px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--surface);
}

.card::after {
  content: '';
  position: absolute;
  inset: -1px auto -1px -1px;
  width: 3px;
  border-radius: var(--r-sm) 0 0 var(--r-sm);
  background: var(--spine);
}

.card:hover {
  border-color: var(--line-strong);
}

.card.selected {
  background: var(--active);
}

.card.dragged {
  opacity: 0.35;
}

/* Линия показывает место, куда встанет карточка. */
.card.before::before,
.end::before {
  content: '';
  position: absolute;
  inset: -5px 0 auto;
  height: 2px;
  background: var(--accent);
}

.end {
  position: relative;
  height: 0;
}

.title {
  color: var(--text);
  font-size: var(--text-sm);
  text-decoration: none;
  overflow-wrap: anywhere;
}

.title::after {
  content: '';
  position: absolute;
  inset: 0;
}

.title:focus-visible {
  outline: none;
}

.title:focus-visible::after {
  outline: 2px solid var(--accent);
  outline-offset: 0;
}

.parent {
  overflow: hidden;
  color: var(--text-2);
  font-size: var(--text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px var(--s2);
  color: var(--text-2);
  font-size: var(--text-xs);
}

.priority {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  margin: -1px -3px -1px -4px;
  padding: 0;
  border: 0;
  border-radius: var(--r-sm);
  background: none;
}

.priority:hover {
  background: var(--active);
}

.progress {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.small {
  width: 13px;
  height: 13px;
}
</style>
