<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus, X } from '@lucide/vue'
import { db } from '@/db'
import type { Status } from '@/db/types'
import { projects } from '@/db/projects'
import { createTask, taskById, taskKey, tasks } from '@/db/tasks'
import { addDays, today } from '@/lib/dates'
import { prefs } from '@/lib/prefs'
import { scopeProject } from '@/lib/scope'
import { openTask } from '@/lib/task-actions'
import { TASK_VIEWS, groupTasks, inView, matchesFilter, sortTasks, type TaskView } from '@/lib/task-query'
import { attempt, toast } from '@/lib/toast'
import KeyCombo from '@/components/KeyCombo.vue'
import PageHeader from '@/components/PageHeader.vue'
import ProjectMark from '@/components/ProjectMark.vue'
import TaskBoard from '@/components/TaskBoard.vue'
import TaskFilters from '@/components/TaskFilters.vue'
import TaskList from '@/components/TaskList.vue'
import TaskPanel from '@/components/TaskPanel.vue'

const props = defineProps<{ view: TaskView }>()
const route = useRoute()
const router = useRouter()

watch(() => props.view, (view) => (prefs.tasks.view = view), { immediate: true })

const scoped = computed(() => (tasks.value ?? []).filter((t) => !prefs.scope || t.projectId === prefs.scope))
// На доске статус задают колонки, отбор по статусу там сделал бы их необъяснимо пустыми.
const filter = computed(() => (props.view === 'board' ? { ...prefs.tasks.filter, statuses: [] } : prefs.tasks.filter))
const inThisView = computed(() => scoped.value.filter((t) => inView(t, props.view, today.value)))
const visible = computed(() =>
  sortTasks(inThisView.value.filter((t) => matchesFilter(t, filter.value, taskKey(t))), props.view, prefs.tasks.sorting),
)
const groups = computed(() => groupTasks(visible.value, props.view, prefs.tasks.grouping, projects.value ?? [], today.value))
const filtering = computed(() => !!(filter.value.text.trim() || filter.value.statuses.length || filter.value.priorities.length || filter.value.tags.length))

const counts = computed(() => {
  const count = (view: TaskView) => scoped.value.filter((t) => inView(t, view, today.value)).length
  return { today: count('today'), overdue: count('overdue') } as Partial<Record<TaskView, number>>
})

const selected = computed(() => (typeof route.query.task === 'string' ? taskById.value.get(route.query.task) : undefined))

function close() {
  const id = selected.value?.id
  void router.replace({ path: route.path }).then(() => {
    if (id) document.querySelector<HTMLElement>(`[data-task="${id}"] [data-row]`)?.focus()
  })
}

function onEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || !selected.value) return
  if (document.querySelector('[role="dialog"], [role="menu"]')) return
  close()
}
onMounted(() => window.addEventListener('keydown', onEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))

const draft = ref('')

/** Новая задача перенимает то, что сейчас на экране: проект, срок представления и отбор. */
async function create(title: string, status?: Status) {
  const { priorities, tags, statuses } = filter.value
  const due = props.view === 'today' ? today.value : props.view === 'upcoming' ? addDays(today.value, 1) : null
  const id = await attempt(
    () =>
      createTask({
        title,
        due,
        projectId: prefs.scope,
        status: status ?? (statuses.length === 1 ? statuses[0] : 'todo'),
        priority: priorities.length === 1 ? priorities[0] : 'none',
        tags: tags.length === 1 ? tags : [],
      }),
    'Не удалось создать задачу',
  )
  if (!id) return false
  const task = await db.tasks.get(id)
  if (task && !(inView(task, props.view, today.value) && matchesFilter(task, filter.value, taskKey(task)))) {
    toast(`${taskKey(task)} создана, но здесь её не видно`, { action: { label: 'Открыть', run: () => openTask(id) } })
  }
  return true
}

async function submit() {
  const title = draft.value.trim()
  if (!title) return
  draft.value = ''
  if (!(await create(title))) draft.value = title
}

const emptyTexts: Record<TaskView, string> = {
  list: 'Задач пока нет. Напишите название в строке выше и нажмите Enter.',
  board: '',
  today: 'На сегодня всё. Новая задача из строки выше получит сегодняшний срок.',
  upcoming: 'Впереди нет задач со сроком. Новая задача из строки выше получит срок на завтра.',
  overdue: 'Просроченных задач нет.',
  archive: 'Архив пуст. Сюда попадают задачи, которые вы убрали из списка.',
}
</script>

<template>
  <div class="layout">
    <div class="tasks">
      <PageHeader title="Задачи">
        <template #after>
          <button v-if="scopeProject" class="scope" type="button" title="Показать задачи всех проектов" @click="prefs.scope = null">
            <ProjectMark :project="scopeProject" /><span>{{ scopeProject.name }}</span><X class="icon" />
          </button>
          <nav class="views" aria-label="Представления">
            <RouterLink v-for="(label, name) in TASK_VIEWS" :key="name" :to="`/tasks/${name}`" :aria-current="name === view ? 'page' : undefined">
              {{ label }}<span v-if="counts[name]" class="count" :class="{ danger: name === 'overdue' }">{{ counts[name] }}</span>
            </RouterLink>
          </nav>
        </template>
      </PageHeader>

      <div class="toolbar">
        <form class="quick" @submit.prevent="submit">
          <Plus class="icon" />
          <input id="quick-task" v-model="draft" placeholder="Новая задача" aria-label="Новая задача" autocomplete="off" maxlength="300" @keydown.esc.stop="($event.target as HTMLElement).blur()">
          <KeyCombo class="hint" combo="Alt+KeyT" />
        </form>
        <TaskFilters :view="view" />
      </div>

      <div class="content" :class="{ fixed: view === 'board' }">
        <TaskBoard v-if="view === 'board'" :tasks="visible" :selected-id="selected?.id" :create="create" />
        <TaskList
          v-else-if="visible.length"
          :groups="groups"
          :collapse-prefix="view === 'list' ? prefs.tasks.grouping : view"
          :selected-id="selected?.id"
          :show-project="!prefs.scope && !(view === 'list' && prefs.tasks.grouping === 'project')"
          :expand-all="filtering"
        />
        <p v-else-if="tasks" class="empty">
          {{ filtering && inThisView.length ? 'Под фильтр ничего не подошло. Сбросьте его крестиком справа вверху.' : emptyTexts[view] }}
        </p>
      </div>
    </div>
    <TaskPanel v-if="selected" :key="selected.id" :task="selected" @close="close" />
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  height: 100%;
}

.tasks {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  container: tasks / inline-size;
}

.scope {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 6px;
  max-width: 200px;
  height: 26px;
  padding: 0 6px 0 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  font-size: var(--text-sm);
}

.scope span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scope > .icon:last-child {
  width: 13px;
  height: 13px;
  color: var(--text-2);
}

.scope:hover {
  background: var(--active);
}

.views {
  display: flex;
  align-self: stretch;
  gap: 2px;
  min-width: 0;
  margin-left: var(--s2);
  overflow-x: auto;
  scrollbar-width: none;
}

.views a {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 9px;
  color: var(--text-2);
  font-size: var(--text-sm);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}

.views a:hover {
  color: var(--text);
}

.views a:focus-visible {
  outline-offset: -3px;
}

.views a[aria-current] {
  color: var(--text);
}

.views a[aria-current]::after {
  content: '';
  position: absolute;
  inset: auto 9px 0;
  height: 2px;
  background: var(--accent);
}

.count {
  font-weight: 400;
}

.count.danger {
  color: var(--danger);
}

.toolbar {
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--s2);
  height: 44px;
  padding: 0 var(--s4) 0 0;
  border-bottom: 1px solid var(--line);
}

.quick {
  display: flex;
  align-items: center;
  flex: 1;
  gap: 10px;
  min-width: 0;
  height: 100%;
  padding: 0 var(--s2) 0 var(--s5);
  color: var(--text-2);
}

.quick:focus-within {
  box-shadow: inset 0 -2px var(--accent);
}

.quick input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  color: var(--text);
}

.quick input::placeholder {
  color: var(--text-2);
}

.content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.content.fixed {
  overflow: hidden;
}

.empty {
  max-width: 460px;
  padding: var(--s5);
  color: var(--text-2);
}

@container tasks (max-width: 640px) {
  .hint {
    display: none;
  }
}

@media (max-width: 760px) {
  .toolbar {
    flex-wrap: wrap;
    gap: 0;
    height: auto;
    padding: 0;
  }

  .quick {
    flex-basis: 100%;
    height: 44px;
    padding: 0 var(--s4);
  }

  .toolbar :deep(.filters) {
    flex: 1;
    padding: 0 var(--s3) var(--s2);
  }

  .toolbar :deep(.search) {
    flex: 1;
  }
}
</style>
