<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { highlightInto, renderMarkdown } from '@/lib/markdown-view'
import { toggleCheckbox } from '@/lib/note-text'
import { copyText } from '@/lib/toast'

const props = defineProps<{ source: string; readonly?: boolean }>()
const emit = defineEmits<{ change: [source: string] }>()
const root = ref<HTMLElement>()

function render() {
  const el = root.value
  if (!el) return
  el.innerHTML = renderMarkdown(props.source)

  for (const link of el.querySelectorAll('a')) {
    if (/^(https?|mailto):/i.test(link.getAttribute('href') ?? '')) {
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    } else {
      // Относительный адрес увёл бы с этой страницы в никуда.
      link.removeAttribute('href')
    }
  }
  el.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((box, i) => {
    box.disabled = !!props.readonly
    box.dataset.index = String(i)
    box.closest('li')?.classList.add('task-item')
  })
  for (const code of el.querySelectorAll<HTMLElement>('pre > code')) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'copy-code'
    button.textContent = 'Копировать'
    code.parentElement!.append(button)
    const language = /language-(\S+)/.exec(code.className)?.[1]
    // Без подсветки код всё равно читается, поэтому сбой загрузки языка не страшен.
    if (language) void highlightInto(code, language).catch(() => {})
  }
}

onMounted(render)
watch(() => props.source, render, { flush: 'post' })

function onClick(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (target.matches('.copy-code')) {
    void copyText(target.parentElement!.querySelector('code')!.textContent!.replace(/\n$/, ''), 'Код скопирован')
  } else if (target instanceof HTMLInputElement && target.dataset.index) {
    emit('change', toggleCheckbox(props.source, Number(target.dataset.index)))
  }
}
</script>

<template>
  <div ref="root" class="markdown" @click="onClick" />
</template>

<!-- Содержимое вставляется готовым HTML, поэтому стили не scoped, а ограничены классом. -->
<style>
.markdown {
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.markdown > * + * {
  margin-top: 0.75em;
}

.markdown :is(h1, h2, h3, h4, h5, h6) {
  margin: 1.2em 0 0;
  font-weight: 650;
  line-height: 1.3;
}

.markdown > :first-child {
  margin-top: 0;
}

.markdown h1 {
  font-size: 1.45em;
}

.markdown h2 {
  font-size: 1.25em;
}

.markdown h3 {
  font-size: 1.1em;
}

.markdown :is(h4, h5, h6) {
  font-size: 1em;
}

.markdown :is(ul, ol) {
  margin: 0.5em 0 0;
  padding-left: 1.5em;
  list-style: revert;
}

.markdown .task-item {
  list-style: none;
}

.markdown .task-item input {
  width: 15px;
  height: 15px;
  margin: 0 6px 0 -21px;
  vertical-align: -2px;
  accent-color: var(--accent-solid);
}

.markdown blockquote {
  margin-inline: 0;
  padding-left: 12px;
  border-left: 3px solid var(--line-strong);
  color: var(--text-2);
}

.markdown code {
  font-family: var(--font-code);
  font-size: 0.9em;
}

.markdown :not(pre) > code {
  padding: 1px 5px;
  border-radius: var(--r-sm);
  background: var(--code-bg);
}

.markdown pre {
  position: relative;
  margin-bottom: 0;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--code-bg);
}

.markdown pre code {
  display: block;
  overflow-x: auto;
  font-size: 13px;
  overflow-wrap: normal;
}

.markdown .copy-code {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 2px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--surface);
  color: var(--text-2);
  font-size: var(--text-xs);
  opacity: 0;
}

.markdown pre:hover .copy-code,
.markdown .copy-code:focus-visible {
  opacity: 1;
}

.markdown .copy-code:hover {
  color: var(--text);
}

.markdown table {
  display: block;
  width: max-content;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
}

.markdown :is(th, td) {
  padding: 5px 10px;
  border: 1px solid var(--line);
  text-align: left;
}

.markdown hr {
  height: 1px;
  border: 0;
  background: var(--line);
}

.markdown a:not([href]) {
  color: inherit;
}

.markdown img {
  max-width: 100%;
}

@media (hover: none) {
  .markdown .copy-code {
    opacity: 1;
  }
}
</style>
