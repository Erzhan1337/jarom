<script setup lang="ts">
import { computed } from 'vue'
import {
  DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItemIndicator, DropdownMenuLabel, DropdownMenuPortal,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuRoot, DropdownMenuTrigger,
} from 'reka-ui'
import { ArrowDownUp, Check, ListFilter, X } from '@lucide/vue'
import { PRIORITIES, STATUSES } from '@/db/types'
import { allTags } from '@/db/tags'
import { prefs } from '@/lib/prefs'
import { GROUPINGS, SORTINGS, priorityNames, statusNames, type TaskView } from '@/lib/task-query'
import PriorityIcon from './PriorityIcon.vue'
import StatusIcon from './StatusIcon.vue'

defineProps<{ view: TaskView }>()

const filter = computed(() => prefs.tasks.filter)
// Отобранный тег показываем, даже если его больше нет ни у одной задачи: иначе отбор не снять.
const tags = computed(() => [...new Set([...allTags.value, ...filter.value.tags])])
const count = computed(() => filter.value.statuses.length + filter.value.priorities.length + filter.value.tags.length)

function toggle<T>(list: T[], value: T) {
  const index = list.indexOf(value)
  if (index >= 0) list.splice(index, 1)
  else list.push(value)
}

function reset() {
  prefs.tasks.filter = { text: '', statuses: [], priorities: [], tags: [] }
}
</script>

<template>
  <div class="filters">
    <input id="task-search" v-model="filter.text" class="input search" type="search" placeholder="Найти в задачах" aria-label="Найти в задачах" @keydown.esc.stop="filter.text = ''">

    <DropdownMenuRoot>
      <DropdownMenuTrigger class="btn" :class="{ on: count }" :aria-label="count ? `Фильтр, выбрано: ${count}` : 'Фильтр'">
        <ListFilter class="icon" /><span class="text">Фильтр</span><span v-if="count">{{ count }}</span>
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent class="popup" align="end" :side-offset="4" :collision-padding="8">
          <template v-if="view !== 'board'">
            <DropdownMenuLabel class="popup-label">Статус</DropdownMenuLabel>
            <DropdownMenuCheckboxItem v-for="status in statusNames" :key="status" class="popup-item" :model-value="filter.statuses.includes(status)" @select.prevent="toggle(filter.statuses, status)">
              <StatusIcon :status="status" />{{ STATUSES[status] }}<DropdownMenuItemIndicator class="mark"><Check class="icon" /></DropdownMenuItemIndicator>
            </DropdownMenuCheckboxItem>
          </template>
          <DropdownMenuLabel class="popup-label">Приоритет</DropdownMenuLabel>
          <DropdownMenuCheckboxItem v-for="priority in priorityNames" :key="priority" class="popup-item" :model-value="filter.priorities.includes(priority)" @select.prevent="toggle(filter.priorities, priority)">
            <PriorityIcon :priority="priority" />{{ PRIORITIES[priority] }}<DropdownMenuItemIndicator class="mark"><Check class="icon" /></DropdownMenuItemIndicator>
          </DropdownMenuCheckboxItem>
          <template v-if="tags.length">
            <DropdownMenuLabel class="popup-label">Теги</DropdownMenuLabel>
            <DropdownMenuCheckboxItem v-for="tag in tags" :key="tag" class="popup-item" :model-value="filter.tags.includes(tag)" @select.prevent="toggle(filter.tags, tag)">
              #{{ tag }}<DropdownMenuItemIndicator class="mark"><Check class="icon" /></DropdownMenuItemIndicator>
            </DropdownMenuCheckboxItem>
          </template>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <button v-if="count || filter.text" class="icon-btn" type="button" aria-label="Сбросить фильтр" title="Сбросить фильтр" @click="reset"><X class="icon" /></button>

    <DropdownMenuRoot v-if="view === 'list'">
      <DropdownMenuTrigger class="btn" aria-label="Порядок"><ArrowDownUp class="icon" /><span class="text">Порядок</span></DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent class="popup" align="end" :side-offset="4" :collision-padding="8">
          <DropdownMenuLabel class="popup-label">Группы</DropdownMenuLabel>
          <DropdownMenuRadioGroup v-model="prefs.tasks.grouping">
            <DropdownMenuRadioItem v-for="(label, value) in GROUPINGS" :key="value" :value="value" class="popup-item">
              {{ label }}<DropdownMenuItemIndicator class="mark"><Check class="icon" /></DropdownMenuItemIndicator>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuLabel class="popup-label">Сортировка</DropdownMenuLabel>
          <DropdownMenuRadioGroup v-model="prefs.tasks.sorting">
            <DropdownMenuRadioItem v-for="(label, value) in SORTINGS" :key="value" :value="value" class="popup-item">
              {{ label }}<DropdownMenuItemIndicator class="mark"><Check class="icon" /></DropdownMenuItemIndicator>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  align-items: center;
  gap: var(--s1);
}

.search {
  width: 170px;
  height: 30px;
  font-size: var(--text-sm);
}

.on {
  border-color: var(--accent);
  color: var(--accent);
}

.mark {
  display: grid;
  margin-left: auto;
}

@container tasks (max-width: 640px) {
  .text {
    display: none;
  }

  .search {
    width: 130px;
  }
}
</style>
