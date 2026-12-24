<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { Plus } from '@lucide/vue'

export interface PickerItem {
  id: string
  label: string
  hint?: string
}

const props = defineProps<{ items: PickerItem[]; placeholder: string; createLabel: string; empty: string }>()
const emit = defineEmits<{ pick: [id: string]; create: [text: string] }>()

const open = ref(false)
const query = ref('')
const active = ref(0)
const list = ref<HTMLElement>()

const found = computed(() => {
  const words = query.value.toLowerCase().split(/\s+/).filter(Boolean)
  return props.items.filter((item) => words.every((w) => `${item.hint ?? ''} ${item.label}`.toLowerCase().includes(w))).slice(0, 30)
})
const canCreate = computed(() => !!query.value.trim())
const total = computed(() => found.value.length + (canCreate.value ? 1 : 0))

watch(query, () => (active.value = 0))
watch(open, (now) => now && (query.value = ''))

function choose(index: number) {
  const item = found.value[index]
  if (item) emit('pick', item.id)
  else if (canCreate.value) emit('create', query.value.trim())
  else return
  open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!total.value) return
    active.value = (active.value + (event.key === 'ArrowDown' ? 1 : -1) + total.value) % total.value
    list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' })
  } else if (event.key === 'Enter') choose(active.value)
  else return
  event.preventDefault()
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger as-child><slot /></PopoverTrigger>
    <PopoverPortal>
      <PopoverContent class="popup picker" align="start" :side-offset="4" :collision-padding="8" :aria-label="placeholder">
        <input
          v-model="query"
          class="input"
          :placeholder="placeholder"
          :aria-label="placeholder"
          role="combobox"
          aria-expanded="true"
          aria-controls="entity-options"
          :aria-activedescendant="total ? `entity-${active}` : undefined"
          @keydown="onKeydown"
        >
        <ul id="entity-options" ref="list" role="listbox">
          <li
            v-for="(item, i) in found"
            :id="`entity-${i}`"
            :key="item.id"
            class="popup-item"
            role="option"
            :aria-selected="i === active"
            :data-highlighted="i === active ? '' : undefined"
            @pointermove="active = i"
            @click="choose(i)"
          >
            <span v-if="item.hint" class="hint">{{ item.hint }}</span><span class="label">{{ item.label }}</span>
          </li>
          <li
            v-if="canCreate"
            :id="`entity-${found.length}`"
            class="popup-item"
            role="option"
            :aria-selected="active === found.length"
            :data-highlighted="active === found.length ? '' : undefined"
            @pointermove="active = found.length"
            @click="choose(found.length)"
          >
            <Plus class="icon" /><span class="label">{{ createLabel }} «{{ query.trim() }}»</span>
          </li>
        </ul>
        <p v-if="!total" class="nothing">{{ empty }}</p>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style scoped>
.picker {
  width: 320px;
}

ul {
  max-height: 260px;
  margin-top: 4px;
  overflow-y: auto;
}

.hint {
  flex: none;
  color: var(--text-2);
  font-size: var(--text-xs);
}

.label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nothing {
  padding: 6px 9px;
  color: var(--text-2);
  font-size: var(--text-sm);
}
</style>
