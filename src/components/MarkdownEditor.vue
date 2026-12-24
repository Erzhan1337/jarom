<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { insertCodeBlock, markdownExtensions, toggleChecklist } from '@/lib/markdown-editor'

const props = defineProps<{ text: string; readonly: boolean }>()
const emit = defineEmits<{ change: [text: string] }>()

const host = ref<HTMLElement>()
let view: EditorView | undefined
let applying = false

onMounted(() => {
  view = new EditorView({
    parent: host.value,
    state: EditorState.create({
      doc: props.text,
      extensions: markdownExtensions({
        placeholder: 'Пишите. Поддерживается Markdown: # заголовок, - [ ] пункт, ```код',
        readOnly: props.readonly,
        onChange: (text) => !applying && emit('change', text),
      }),
    }),
  })
})
onBeforeUnmount(() => view?.destroy())

// Текст поменяли снаружи, например в другой вкладке: обновляем, не теряя историю правок.
watch(() => props.text, (text) => {
  const old = view?.state.doc.toString()
  if (!view || old === undefined || old === text) return
  // Меняем только отличающуюся середину, чтобы курсор остался на месте.
  let from = 0
  while (from < old.length && old[from] === text[from]) from++
  let tail = 0
  while (tail < Math.min(old.length, text.length) - from && old.at(-1 - tail) === text.at(-1 - tail)) tail++
  applying = true
  view.dispatch({ changes: { from, to: old.length - tail, insert: text.slice(from, text.length - tail) } })
  applying = false
})

defineExpose({
  focus: () => view?.focus(),
  checklist: () => view && toggleChecklist(view),
  codeBlock: () => view && insertCodeBlock(view),
})
</script>

<template>
  <div ref="host" class="host" />
</template>

<style scoped>
.host {
  height: 100%;
  min-height: 0;
}
</style>
