<script setup lang="ts">
import { Archive, Check, ChevronRight, ListChecks } from '@lucide/vue'
import { PRIORITIES, STATUSES, type Task } from '@/db/types'
import { projectById } from '@/db/projects'
import { subtasksOf, taskById, taskKey } from '@/db/tasks'
import { prefs } from '@/lib/prefs'
import { archiveTasks, pickDue, pickPriority, pickStatus, toggleDone } from '@/lib/task-actions'
import type { TaskGroup } from '@/lib/task-query'
import { ui } from '@/lib/ui'
import DueLabel from './DueLabel.vue'
import PriorityIcon from './PriorityIcon.vue'
import ProjectMark from './ProjectMark.vue'
import StatusIcon from './StatusIcon.vue'
import TaskMenuArea from './TaskMenuArea.vue'
import Tip from './Tip.vue'

const props = defineProps<{ groups: TaskGroup[]; collapsePrefix: string; selectedId?: string; showProject: boolean; expandAll: boolean }>()

const collapseKey = (group: TaskGroup) => `${props.collapsePrefix}:${group.key}`
// При поиске и отборе свёрнутая группа прятала бы найденное.
const isCollapsed = (group: TaskGroup) => !!group.label && !props.expandAll && prefs.tasks.collapsed.includes(collapseKey(group))

function toggle(group: TaskGroup) {
  const key = collapseKey(group)
  const list = prefs.tasks.collapsed
  prefs.tasks.collapsed = list.includes(key) ? list.filter((k) => k !== key) : [...list, key]
}

const projectOf = (task: Task) => (task.projectId ? projectById.value.get(task.projectId) : undefined)

function progress(task: Task): string {
  const children = subtasksOf.value.get(task.id) ?? []
  const total = children.length + task.checklist.length
  if (!total) return ''
  return `${children.filter((t) => t.status === 'done').length + task.checklist.filter((c) => c.done).length}/${total}`
}

const el = (event: Event) => event.currentTarget as HTMLElement
</script>

<template>
  <TaskMenuArea>
    <section v-for="group in groups" :key="group.key">
      <header v-if="group.label" class="group">
        <button type="button" class="toggle" :aria-expanded="!isCollapsed(group)" @click="toggle(group)">
          <ChevronRight class="icon chevron" :class="{ open: !isCollapsed(group) }" />
          <StatusIcon v-if="group.status" :status="group.status" />
          <PriorityIcon v-else-if="group.priority" :priority="group.priority" />
          <ProjectMark v-else-if="group.project" :project="group.project" />
          <span class="group-label" :class="{ danger: group.danger }">{{ group.label }}</span>
          <span class="count">{{ group.tasks.length }}</span>
        </button>
        <Tip v-if="group.status === 'done'" text="Завершённые – в архив">
          <button class="icon-btn" type="button" aria-label="Отправить завершённые в архив" @click="archiveTasks(group.tasks)">
            <Archive class="icon" />
          </button>
        </Tip>
      </header>

      <ul v-if="!isCollapsed(group)">
        <li
          v-for="task in group.tasks"
          :key="task.id"
          class="row"
          :class="{ selected: task.id === selectedId, done: task.status === 'done' }"
          :data-task="task.id"
          :style="{ '--spine': projectOf(task) ? `var(--c-${projectOf(task)!.color})` : 'transparent' }"
        >
          <button
            class="icon-btn"
            type="button"
            :title="PRIORITIES[task.priority]"
            :aria-label="`Приоритет: ${PRIORITIES[task.priority]}. Изменить`"
            @click="pickPriority(el($event), task)"
          ><PriorityIcon :priority="task.priority" /></button>
          <span class="key">{{ taskKey(task) }}</span>
          <button
            class="icon-btn"
            type="button"
            :title="STATUSES[task.status]"
            :aria-label="`Статус: ${STATUSES[task.status]}. Изменить`"
            @click="pickStatus(el($event), task)"
          ><StatusIcon :status="task.status" /></button>
          <RouterLink
            class="title"
            data-row
            :to="{ query: { task: task.id } }"
            @click="ui.focusPanel = $event.detail === 0"
          >{{ task.title }}</RouterLink>
          <span v-if="task.parentId && taskById.get(task.parentId)" class="parent">{{ taskById.get(task.parentId)!.title }}</span>

          <span class="meta">
            <span v-for="tag in task.tags.slice(0, 3)" :key="tag" class="tag">#{{ tag }}</span>
            <span v-if="progress(task)" class="progress"><ListChecks class="small" aria-hidden="true" />{{ progress(task) }}</span>
            <button v-if="task.due" class="due-btn" type="button" aria-label="Изменить срок" @click="pickDue(el($event), task)">
              <DueLabel :task="task" />
            </button>
            <span v-if="showProject && projectOf(task)" class="project"><ProjectMark :project="projectOf(task)!" />{{ projectOf(task)!.name }}</span>
          </span>
          <Tip :text="task.status === 'done' ? 'Вернуть в работу' : 'Завершить'">
            <button class="icon-btn finish" type="button" :aria-label="task.status === 'done' ? 'Вернуть в работу' : 'Завершить'" @click="toggleDone(task)">
              <Check class="icon" />
            </button>
          </Tip>
        </li>
      </ul>
    </section>
  </TaskMenuArea>
</template>

<style scoped>
.group {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  height: 34px;
  padding: 0 var(--s4) 0 var(--s2);
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.toggle {
  display: flex;
  align-items: center;
  gap: var(--s2);
  flex: 1;
  height: 100%;
  padding: 0;
  border: 0;
  background: none;
  font-size: var(--text-sm);
  font-weight: 600;
}

.chevron {
  width: 14px;
  height: 14px;
  color: var(--text-2);
  transition: rotate 0.12s;
}

.chevron.open {
  rotate: 90deg;
}

.count {
  color: var(--text-2);
  font-weight: 400;
}

.danger {
  color: var(--danger);
}

.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
  height: var(--row);
  padding: 0 var(--s4) 0 14px;
  border-bottom: 1px solid var(--line);
  content-visibility: auto;
  contain-intrinsic-height: var(--row);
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

.row.selected {
  background: var(--active);
}

.row > .icon-btn,
.due-btn {
  position: relative;
  z-index: 1;
}

.key {
  min-width: 56px;
  color: var(--text-2);
  font-size: var(--text-xs);
  white-space: nowrap;
}

.title {
  flex: 0 1 auto;
  min-width: 80px;
  margin-left: 4px;
  overflow: hidden;
  color: var(--text);
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  outline-offset: -2px;
}

.done .title {
  color: var(--text-2);
}

.parent {
  flex: 0 10 auto;
  min-width: 0;
  overflow: hidden;
  padding-left: var(--s2);
  color: var(--text-2);
  font-size: var(--text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--s3);
  margin-left: auto;
  padding-left: var(--s3);
  color: var(--text-2);
  font-size: var(--text-xs);
}

.progress,
.project {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.project {
  max-width: 150px;
  overflow: hidden;
  white-space: nowrap;
}

.small,
.project .icon {
  width: 13px;
  height: 13px;
}

.due-btn {
  padding: 3px 4px;
  border: 0;
  border-radius: var(--r-sm);
  background: none;
}

.due-btn:hover {
  background: var(--active);
}

.finish {
  opacity: 0;
}

.row:hover .finish,
.row:focus-within .finish {
  opacity: 1;
}

@container tasks (max-width: 720px) {
  .tag,
  .project,
  .parent,
  .progress {
    display: none;
  }
}

@media (hover: none) {
  .finish {
    opacity: 1;
  }
}

@media (max-width: 480px) {
  .key {
    display: none;
  }
}
</style>
