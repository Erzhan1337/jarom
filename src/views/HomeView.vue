<script setup lang="ts">
import { computed } from 'vue'
import { Search, SquarePen } from '@lucide/vue'
import type { Note, Task } from '@/db/types'
import { notes } from '@/db/notes'
import { projects } from '@/db/projects'
import { tasks } from '@/db/tasks'
import { backupDue, snoozeBackup } from '@/lib/backup/reminder'
import { addDays, formatDayLong, formatMoment, today } from '@/lib/dates'
import { noteEntry, projectEntry, recentEntries } from '@/lib/palette'
import { prefs } from '@/lib/prefs'
import { useSelectedTask } from '@/lib/selected-task'
import { sortTasks, type TaskGroup } from '@/lib/task-query'
import { link } from '@/lib/sync/engine'
import { ui } from '@/lib/ui'
import HomeList from '@/components/HomeList.vue'
import KeyCombo from '@/components/KeyCombo.vue'
import PageHeader from '@/components/PageHeader.vue'
import ScopeChip from '@/components/ScopeChip.vue'
import TaskList from '@/components/TaskList.vue'
import TaskPanel from '@/components/TaskPanel.vue'

const { selected, close } = useSelectedTask()

const inScope = (item: Task | Note) => !prefs.scope || item.projectId === prefs.scope
const open = computed(() => (tasks.value ?? []).filter((t) => !t.archivedAt && t.status !== 'done' && inScope(t)))

/** Каждая задача показывается один раз, в самой срочной из подходящих групп. */
const groups = computed<TaskGroup[]>(() => {
  const now = today.value
  const week = addDays(now, 7)
  const result: Record<'overdue' | 'today' | 'important' | 'week', TaskGroup> = {
    overdue: { key: 'overdue', label: 'Просроченные', tasks: [], danger: true },
    today: { key: 'today', label: 'Сегодня', tasks: [] },
    important: { key: 'important', label: 'Важные', tasks: [] },
    week: { key: 'week', label: 'Ближайшая неделя', tasks: [] },
  }
  for (const task of sortTasks(open.value, 'list', 'due')) {
    if (task.due && task.due < now) result.overdue.tasks.push(task)
    else if (task.due === now) result.today.tasks.push(task)
    else if (task.priority === 'urgent' || task.priority === 'high') result.important.tasks.push(task)
    else if (task.due && task.due <= week) result.week.tasks.push(task)
  }
  return Object.values(result).filter((group) => group.tasks.length)
})

const live = computed(() =>
  (notes.value ?? []).filter((n) => !n.deletedAt && !n.archivedAt && inScope(n)).sort((a, b) => b.updatedAt - a.updatedAt),
)
const pinned = computed(() => live.value.filter((n) => n.pinned).slice(0, 8).map((n) => noteEntry(n)))
const favorites = computed(() => live.value.filter((n) => n.favorite && !n.pinned).slice(0, 8).map((n) => noteEntry(n)))
const recent = computed(() => recentEntries())
const projectList = computed(() => {
  const counts = new Map<string, number>()
  for (const task of tasks.value ?? []) {
    if (task.projectId && !task.archivedAt && task.status !== 'done') counts.set(task.projectId, (counts.get(task.projectId) ?? 0) + 1)
  }
  return (projects.value ?? []).map((p) => ({ ...projectEntry(p), note: counts.has(p.id) ? `Открытых: ${counts.get(p.id)}` : '' }))
})
const hasSide = computed(() => pinned.value.length + favorites.value.length + recent.value.length + projectList.value.length > 0)
</script>

<template>
  <div class="layout">
    <div class="home">
      <PageHeader :title="formatDayLong(today)">
        <template #after><ScopeChip /></template>
      </PageHeader>

      <div class="scroll">
        <div v-if="backupDue" class="reminder" role="status">
          <p>
            {{ prefs.backupAt ? `Последняя копия сделана ${formatMoment(prefs.backupAt)}.` : 'Копии данных ещё нет.' }}
            {{ link ? 'Копия поможет, если записи случайно удалятся на всех устройствах.' : 'Записи хранятся только в этом браузере.' }}
          </p>
          <RouterLink class="btn" to="/settings">Сделать копию</RouterLink>
          <button class="btn" type="button" @click="snoozeBackup">Напомнить завтра</button>
        </div>

        <div class="quick">
          <button type="button" @click="ui.captureOpen = true"><SquarePen class="icon" /><span>Записать задачу или мысль</span><KeyCombo combo="Ctrl+Shift+Space" /></button>
          <button type="button" @click="ui.paletteOpen = true"><Search class="icon" /><span>Найти</span><KeyCombo combo="Ctrl+KeyK" /></button>
        </div>

        <div class="columns" :class="{ single: !hasSide }">
          <div class="tasks">
            <TaskList v-if="groups.length" :groups="groups" collapse-prefix="home" :selected-id="selected?.id" :show-project="!prefs.scope" :expand-all="false" />
            <div v-else-if="tasks" class="empty">
              <h2>{{ open.length ? 'Срочного нет' : 'Открытых задач нет' }}</h2>
              <p>Здесь собираются просроченные и важные задачи, а ещё всё, что нужно сделать сегодня и в ближайшую неделю.</p>
              <RouterLink v-if="open.length" class="btn" to="/tasks/list">Все открытые задачи: {{ open.length }}</RouterLink>
            </div>
          </div>

          <aside v-if="hasSide" class="side" aria-label="Заметки, недавнее и проекты">
            <HomeList v-if="pinned.length" title="Закреплённые заметки" :entries="pinned" />
            <HomeList v-if="favorites.length" title="Избранные заметки" :entries="favorites" />
            <HomeList v-if="recent.length" title="Недавние" :entries="recent" />
            <HomeList v-if="projectList.length && !prefs.scope" title="Проекты" :entries="projectList" />
          </aside>
        </div>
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

.home {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  container: home / inline-size;
}

.scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
}

.reminder {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s2);
  padding: var(--s2) var(--s4) var(--s2) var(--s5);
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  font-size: var(--text-sm);
}

.reminder p {
  flex: 1 1 280px;
}

.quick {
  display: flex;
  flex: none;
  border-bottom: 1px solid var(--line);
}

.quick button {
  display: flex;
  align-items: center;
  flex: 1;
  gap: 10px;
  min-width: 0;
  height: 44px;
  padding: 0 var(--s4) 0 var(--s5);
  border: 0;
  background: none;
  color: var(--text-2);
  text-align: left;
}

.quick button + button {
  flex: 0 0 300px;
  padding-left: var(--s4);
  border-left: 1px solid var(--line);
}

.quick button:hover {
  background: var(--hover);
  color: var(--text);
}

.quick button:focus-visible {
  outline-offset: -2px;
}

.quick span:not(.combo) {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quick .combo {
  flex: none;
}

.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  flex: 1 0 auto;
}

.columns.single {
  grid-template-columns: minmax(0, 1fr);
}

.tasks {
  min-width: 0;
  container: tasks / inline-size;
}

.side {
  display: grid;
  align-content: start;
  gap: var(--s5);
  min-width: 0;
  padding: var(--s3) 0 var(--s5);
  border-left: 1px solid var(--line);
}

.empty {
  display: grid;
  justify-items: start;
  gap: var(--s2);
  max-width: 460px;
  padding: var(--s5);
}

.empty h2 {
  font-size: var(--text-md);
  font-weight: 600;
}

.empty p {
  color: var(--text-2);
}

@container home (max-width: 760px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
  }

  .side {
    border-left: 0;
  }

  .quick button {
    padding-left: var(--s4);
  }

  .quick button + button {
    flex: 0 0 auto;
  }

  .quick .combo {
    display: none;
  }
}
</style>
