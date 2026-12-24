<script setup lang="ts">
import { ref } from 'vue'
import { X } from '@lucide/vue'
import { allTags } from '@/db/tags'

const props = defineProps<{ tags: string[]; placeholder?: string }>()
const emit = defineEmits<{ change: [tags: string[]] }>()
const draft = ref('')

const clean = (text: string) => text.trim().replace(/^#+/, '').replace(/\s+/g, '-')

function commit() {
  const tags = [...props.tags]
  for (const tag of draft.value.split(',').map(clean)) {
    if (tag && !tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag)
  }
  draft.value = ''
  if (tags.length !== props.tags.length) emit('change', tags)
}

function onKeydown(event: KeyboardEvent) {
  if ((event.key === 'Enter' && !event.ctrlKey) || event.key === ',') {
    event.preventDefault()
    commit()
  } else if (event.key === 'Backspace' && !draft.value && props.tags.length) {
    emit('change', props.tags.slice(0, -1))
  }
}
</script>

<template>
  <div class="tags">
    <span v-for="tag in tags" :key="tag" class="tag">
      #{{ tag }}
      <button type="button" :aria-label="`Убрать тег ${tag}`" @click="emit('change', tags.filter((t) => t !== tag))"><X /></button>
    </span>
    <input v-model="draft" list="all-tags" :placeholder="placeholder ?? 'Добавить'" aria-label="Добавить тег" maxlength="40" @keydown="onKeydown" @blur="commit">
    <datalist id="all-tags"><option v-for="tag in allTags.filter((t) => !tags.includes(t))" :key="tag" :value="tag" /></datalist>
  </div>
</template>

<style scoped>
.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 22px;
  padding-left: 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  font-size: var(--text-xs);
}

button {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-2);
}

button:hover {
  color: var(--text);
}

button svg {
  width: 12px;
  height: 12px;
}

input {
  flex: 1;
  min-width: 80px;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-md);
  background: none;
  font-size: var(--text-sm);
}

input:hover {
  background: var(--hover);
}

input::placeholder {
  color: var(--text-2);
}
</style>
