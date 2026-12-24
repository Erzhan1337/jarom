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
  if (!view || view.state.doc.toString() === text) return
  applying = true
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } })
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
