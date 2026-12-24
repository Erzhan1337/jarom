<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItemIndicator, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { Check, ListFilter, Pin, Plus, Star } from '@lucide/vue'
import type { Note } from '@/db/types'
import { allCategories, noteById, notes } from '@/db/notes'
import { projectById } from '@/db/projects'
import { allTags } from '@/db/tags'
import { formatDay, toDay, today } from '@/lib/dates'
import { rememberFocus } from '@/lib/keep-focus'
import { wide } from '@/lib/media'
import { changeNote, drafts, eraseNotes, newNote, noteMenu, trashNote } from '@/lib/note-actions'
import { NOTE_VIEWS, noteInView, noteMatches, sortNotes, type NoteFilter, type NoteView } from '@/lib/note-query'
import { noteExcerpt, noteTitle } from '@/lib/note-text'
import { prefs } from '@/lib/prefs'
import { ui } from '@/lib/ui'
import MenuArea from '@/components/MenuArea.vue'
import NoteEditor from '@/components/NoteEditor.vue'
import PageHeader from '@/components/PageHeader.vue'
import ScopeChip from '@/components/ScopeChip.vue'
import Tip from '@/components/Tip.vue'
import ViewTabs from '@/components/ViewTabs.vue'

const props = defineProps<{ view: NoteView }>()
const route = useRoute()
const router = useRouter()

watch(() => props.view, (view) => (prefs.notes.view = view === 'trash' ? 'all' : view), { immediate: true })

const filter = reactive<NoteFilter>({ text: '', category: '', tags: [] })
const filterCount = computed(() => filter.tags.length + (filter.category ? 1 : 0))
const inThisView = computed(() => (notes.value ?? []).filter((n) => noteInView(n, props.view) && (!prefs.scope || n.projectId === prefs.scope)))
const visible = computed(() => sortNotes(inThisView.value.filter((n) => noteMatches(n, filter)), props.view))
const hasPinned = computed(() => props.view !== 'trash' && visible.value.some((n) => n.pinned) && visible.value.some((n) => !n.pinned))

const selectedId = computed(() => (typeof route.query.note === 'string' ? route.query.note : undefined))
const selected = computed(() => (selectedId.value ? noteById.value.get(selectedId.value) : undefined))
const editing = computed(() => !!selected.value || (!!selectedId.value && drafts.has(selectedId.value)))

const open = (id?: string) => router.replace({ path: route.path, query: id ? { note: id } : {} })

// Рядом со списком всегда открыта какая-то заметка: пустая половина экрана бесполезна.
watch(
  () => [props.view, prefs.scope, !!notes.value, wide.value, selectedId.value] as const,
  () => {
    if (!notes.value) return
    const known = selected.value ? noteInView(selected.value, props.view) : editing.value
    if (selectedId.value && known) return
    const next = wide.value ? visible.value[0]?.id : undefined
    if (next !== selectedId.value) void open(next)
  },
  { immediate: true },
)

// Заметку убрали из этого представления: показываем соседнюю, а не её саму.
watch(visible, (now, before) => {
  const id = selectedId.value
  if (!id || now.some((n) => n.id === id) || !before.some((n) => n.id === id)) return
  const note = noteById.value.get(id)
  // Скрыта поиском или отбором, но никуда не делась: пусть остаётся открытой.
  if (note && noteInView(note, props.view)) return
  const index = before.findIndex((n) => n.id === id)
  const rest = before.filter((n) => now.some((m) => m.id === n.id))
  void open(wide.value ? (rest[Math.min(index, rest.length - 1)] ?? now[0])?.id : undefined)
})

const editor = ref<InstanceType<typeof NoteEditor>>()

async function back() {
  const id = selectedId.value
  if (!wide.value) await open()
  await nextTick()
  document.querySelector<HTMLElement>(`[data-note="${id}"] [data-row]`)?.focus()
}

function onEscape(event: KeyboardEvent) {
  if (event.defaultPrevented) return
  void back()
}

function menuFor(id: string) {
  const note = noteById.value.get(id)
  return note ? noteMenu(note) : []
}

function onListKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  const link = event.target as HTMLElement
  if (!link.matches('[data-row]')) return
  const note = noteById.value.get(link.closest<HTMLElement>('[data-note]')!.dataset.note!)
  if (!note) return
  const links = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-row]')]
  const go = (step: number) => {
    const next = links[links.indexOf(link) + step]
    next?.focus()
    const id = next?.closest<HTMLElement>('[data-note]')?.dataset.note
    if (id && wide.value) void open(id)
  }
  const change = (action: () => Promise<unknown>) => {
    const restoreFocus = rememberFocus(note.id, 'note')
    void action().then(restoreFocus)
  }
  const trashed = props.view === 'trash'
  const actions: Record<string, () => void> = {
    ArrowDown: () => go(1),
    ArrowUp: () => go(-1),
    Delete: () => change(() => (trashed ? eraseNotes([note]) : trashNote(note))),
    ...(!trashed && {
      KeyP: () => change(() => changeNote(note.id, { pinned: !note.pinned })),
      KeyF: () => change(() => changeNote(note.id, { favorite: !note.favorite })),
    }),
  }
  const action = actions[event.code]
  if (!action) return
  event.preventDefault()
  action()
}

/** Enter на строке: сразу писать. Клик мышью только открывает. */
async function onRowClick(event: MouseEvent, id: string) {
  if (event.detail !== 0) return
  if (id === selectedId.value) editor.value?.focus()
  else ui.focusEditor = true
}

function onSearchEnter() {
  const first = visible.value[0]
  if (first) void open(first.id)
}

function toggleTag(tag: string) {
  filter.tags = filter.tags.includes(tag) ? filter.tags.filter((t) => t !== tag) : [...filter.tags, tag]
}

function create() {
  newNote({ category: filter.category, tags: [...filter.tags], favorite: props.view === 'favorites' })
}

const spine = (note: Note) => {
  const project = note.projectId ? projectById.value.get(note.projectId) : undefined
  return project ? `var(--c-${project.color})` : 'transparent'
}

const emptyTexts: Record<NoteView, string> = {
  all: 'Заметок пока нет. Нажмите Alt+N и начните писать, заголовок не обязателен.',
  favorites: 'Отмечайте заметки звёздочкой, и они появятся здесь.',
  archive: 'Архив пуст. Сюда попадают заметки, которые не нужны каждый день.',
  trash: 'Корзина пуста.',
}

function togglePreview(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.code !== 'KeyE' || event.shiftKey || event.altKey) return
  event.preventDefault()
  if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
  if (editing.value && !selected.value?.deletedAt) void editor.value?.togglePreview()
}

// На всё окно: после клика по пустому месту фокуса внутри раздела нет.
onMounted(() => window.addEventListener('keydown', togglePreview))
onBeforeUnmount(() => window.removeEventListener('keydown', togglePreview))
</script>

<template>
  <div class="notes">
    <PageHeader v-if="wide || !editing" title="Заметки">
      <template #after>
        <ScopeChip />
        <ViewTabs :views="NOTE_VIEWS" base="/notes" :current="view" />
      </template>
      <button v-if="view === 'trash' && inThisView.length" class="btn" type="button" @click="eraseNotes(inThisView)">Очистить корзину</button>
    </PageHeader>

    <div class="columns">
      <div v-if="wide || !editing" class="side">
        <div class="tools">
          <input id="note-search" v-model="filter.text" class="input search" type="search" placeholder="Найти в заметках" aria-label="Найти в заметках" @keydown.enter="onSearchEnter" @keydown.esc.stop="filter.text = ''">
          <DropdownMenuRoot v-if="allTags.length || allCategories.length">
            <DropdownMenuTrigger class="icon-btn" :class="{ on: filterCount }" aria-label="Фильтр" title="Фильтр"><ListFilter class="icon" /></DropdownMenuTrigger>
            <DropdownMenuPortal>
              <DropdownMenuContent class="popup" align="end" :side-offset="4" :collision-padding="8">
                <template v-if="allCategories.length">
                  <DropdownMenuLabel class="popup-label">Категория</DropdownMenuLabel>
                  <DropdownMenuCheckboxItem v-for="name in allCategories" :key="name" class="popup-item" :model-value="filter.category === name" @select.prevent="filter.category = filter.category === name ? '' : name">
                    {{ name }}<DropdownMenuItemIndicator class="mark"><Check class="icon" /></DropdownMenuItemIndicator>
                  </DropdownMenuCheckboxItem>
                </template>
                <template v-if="allTags.length">
                  <DropdownMenuLabel class="popup-label">Теги</DropdownMenuLabel>
                  <DropdownMenuCheckboxItem v-for="tag in allTags" :key="tag" class="popup-item" :model-value="filter.tags.includes(tag)" @select.prevent="toggleTag(tag)">
                    #{{ tag }}<DropdownMenuItemIndicator class="mark"><Check class="icon" /></DropdownMenuItemIndicator>
                  </DropdownMenuCheckboxItem>
                </template>
              </DropdownMenuContent>
            </DropdownMenuPortal>
          </DropdownMenuRoot>
          <Tip text="Новая заметка" combo="Alt+KeyN">
            <button class="icon-btn" type="button" aria-label="Новая заметка" @click="create"><Plus class="icon" /></button>
          </Tip>
        </div>
        <p v-if="filterCount" class="active-filter">
          <span>{{ [filter.category, ...filter.tags.map((t) => `#${t}`)].filter(Boolean).join(', ') }}</span>
          <button type="button" @click="Object.assign(filter, { category: '', tags: [] })">Сбросить</button>
        </p>

        <div class="scroll">
          <MenuArea v-if="visible.length" kind="note" :entries-for="menuFor">
            <ul @keydown="onListKeydown">
              <li
                v-for="(note, i) in visible"
                :key="note.id"
                class="row"
                :class="{ selected: note.id === selectedId, split: hasPinned && !note.pinned && visible[i - 1]?.pinned }"
                :data-note="note.id"
                :style="{ '--spine': spine(note) }"
              >
                <RouterLink class="name" data-row replace :to="{ query: { note: note.id } }" @click="onRowClick($event, note.id)">{{ noteTitle(note) }}</RouterLink>
                <span class="when">
                  <Pin v-if="note.pinned" class="small" aria-label="Закреплена" />
                  <Star v-if="note.favorite" class="small" aria-label="В избранном" />
                  {{ formatDay(toDay(new Date(note.updatedAt)), today) }}
                </span>
                <span class="excerpt">{{ noteExcerpt(note, filter.text) || note.tags.map((t) => `#${t}`).join(' ') || (note.body.trim() ? '' : 'Нет текста') }}</span>
              </li>
            </ul>
          </MenuArea>
          <p v-else-if="notes" class="empty">{{ inThisView.length ? 'Ничего не нашлось. Измените запрос или сбросьте фильтр.' : view === 'all' && prefs.scope ? 'В этом проекте заметок пока нет. Нажмите Alt+N, и новая сразу попадёт сюда.' : emptyTexts[view] }}</p>
        </div>
      </div>

      <NoteEditor v-if="editing" ref="editor" :key="selectedId" :id="selectedId!" :note="selected" :narrow="!wide" @back="back" @keydown.esc="onEscape" />
    </div>
  </div>
</template>

<style scoped>
.notes {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.columns {
  display: flex;
  flex: 1;
  min-height: 0;
}

.side {
  display: flex;
  flex-direction: column;
  flex: none;
  width: 300px;
  border-right: 1px solid var(--line);
}

.tools {
  display: flex;
  align-items: center;
  flex: none;
  gap: 2px;
  height: 44px;
  padding: 0 var(--s2) 0 var(--s3);
}

.search {
  height: 30px;
  margin-right: 4px;
  font-size: var(--text-sm);
}

.on {
  color: var(--accent);
}

.mark {
  display: grid;
  margin-left: auto;
}

.active-filter {
  display: flex;
  gap: var(--s2);
  padding: 0 var(--s3) var(--s2);
  color: var(--text-2);
  font-size: var(--text-xs);
}

.active-filter span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.active-filter button {
  margin-left: auto;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
}

.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  border-top: 1px solid var(--line);
}

.row {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1px var(--s2);
  padding: 8px var(--s3) 8px 15px;
  border-bottom: 1px solid var(--line);
  content-visibility: auto;
  contain-intrinsic-height: 58px;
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

/* Закреплённые отделены от остальных заметной линией. */
.row.split {
  border-top: 3px solid var(--line);
}

.name {
  overflow: hidden;
  color: var(--text);
  font-weight: 500;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name::after {
  content: '';
  position: absolute;
  inset: 0;
}

.name:focus-visible {
  outline: none;
}

.name:focus-visible::after {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.when {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-2);
  font-size: var(--text-xs);
}

.small {
  width: 12px;
  height: 12px;
}

.excerpt {
  grid-column: 1 / -1;
  min-height: 1lh;
  overflow: hidden;
  color: var(--text-2);
  font-size: var(--text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty {
  padding: var(--s4);
  color: var(--text-2);
}

@media (max-width: 860px) {
  .side {
    width: 100%;
    border-right: 0;
  }
}
</style>
