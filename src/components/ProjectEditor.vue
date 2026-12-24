<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle,
  RadioGroupItem, RadioGroupRoot,
} from 'reka-ui'
import { X } from '@lucide/vue'
import { ENVIRONMENTS, PROJECT_COLORS, type Environment, type ProjectColor, type ProjectInput } from '@/db/types'
import { createProject, projectById, projects, updateProject } from '@/db/projects'
import { PROJECT_ICONS } from '@/lib/project-icons'
import { KEY_PATTERN, suggestKey, uniqueKey } from '@/lib/project-key'
import { toast } from '@/lib/toast'
import { editProject, ui } from '@/lib/ui'
import { normalizeUrl } from '@/lib/url'
import { router } from '@/router'
import EnvTag from './EnvTag.vue'
import KeyCombo from './KeyCombo.vue'

const envNames = Object.keys(ENVIRONMENTS) as Environment[]
const colorNames = Object.keys(PROJECT_COLORS) as ProjectColor[]

const form = reactive<ProjectInput>(blank())
const errors = reactive<Record<string, string>>({})
const keyTouched = ref(false)
const saving = ref(false)
const nameInput = ref<HTMLInputElement>()
let initial = ''

const editingId = computed(() => ui.projectEditor?.id ?? null)
const takenKeys = computed(() => (projects.value ?? []).filter((p) => p.id !== editingId.value).map((p) => p.key))

function blank(): ProjectInput {
  // Берём наименее занятый цвет, чтобы соседние проекты отличались сразу.
  const uses = (color: ProjectColor) => (projects.value ?? []).filter((p) => p.color === color).length
  const color = [...colorNames].sort((a, b) => uses(a) - uses(b))[0]!
  return { name: '', key: '', description: '', color, icon: 'folder', repoUrl: '', envs: {} }
}

watch(
  () => ui.projectEditor,
  (target) => {
    if (!target) return
    const existing = target.id ? projectById.value.get(target.id) : undefined
    const { name, key, description, color, icon, repoUrl, envs } = existing ?? blank()
    const original = { name, key, description, color, icon, repoUrl, envs: { ...envs } }
    initial = JSON.stringify(original)
    Object.assign(form, target.draft ? target.draft.values : original)
    keyTouched.value = target.draft?.keyTouched ?? !!existing
    for (const field in errors) delete errors[field]
  },
)

watch(
  () => form.name,
  (name) => {
    if (!keyTouched.value) form.key = name.trim() ? uniqueKey(suggestKey(name), takenKeys.value) : ''
  },
)

function validate() {
  for (const field in errors) delete errors[field]
  if (!form.name.trim()) errors.name = 'Введите название'
  const key = form.key.trim().toUpperCase()
  if (form.name.trim() || key) {
    if (!KEY_PATTERN.test(key)) errors.key = 'От 2 до 6 латинских букв и цифр, первая – буква'
    else if (takenKeys.value.includes(key)) errors.key = 'Такой префикс уже есть у другого проекта'
  }
  const repoUrl = normalizeUrl(form.repoUrl)
  if (repoUrl === null) errors.repoUrl = 'Введите адрес сайта, например github.com/user/repo'
  const envs: ProjectInput['envs'] = {}
  for (const env of envNames) {
    const url = normalizeUrl(form.envs[env] ?? '')
    if (url === null) errors[env] = 'Введите адрес сайта, например localhost:3000'
    else if (url) envs[env] = url
  }
  if (Object.keys(errors).length) return null
  return { ...form, name: form.name.trim(), key, description: form.description.trim(), repoUrl: repoUrl!, envs }
}

async function save() {
  if (saving.value) return
  const values = validate()
  if (!values) {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.sheet [aria-invalid="true"]')?.focus())
    return
  }
  saving.value = true
  const id = editingId.value
  try {
    if (id) {
      await updateProject(id, values)
      toast('Проект сохранён')
    } else {
      void router.push(`/projects/${await createProject(values)}`)
      toast('Проект создан')
    }
    ui.projectEditor = null
  } catch {
    toast('Не удалось сохранить проект. Введённое осталось в форме', { kind: 'error' })
  } finally {
    saving.value = false
  }
}

function close() {
  const values: ProjectInput = JSON.parse(JSON.stringify(form))
  const id = editingId.value
  const touched = keyTouched.value
  const { name, key, description, color, icon, repoUrl, envs } = values
  const changed = JSON.stringify({ name, key, description, color, icon, repoUrl, envs }) !== initial
  ui.projectEditor = null
  if (changed) {
    toast('Изменения не сохранены', {
      kind: 'info',
      action: { label: 'Продолжить', run: () => editProject(id, { id, values, keyTouched: touched }) },
    })
  }
}
</script>

<template>
  <DialogRoot :open="!!ui.projectEditor" @update:open="(open) => !open && close()">
    <DialogPortal>
      <DialogOverlay class="scrim" />
      <DialogContent class="sheet" :aria-describedby="undefined" @open-auto-focus.prevent="nameInput?.focus()">
        <form novalidate @submit.prevent="save" @keydown.ctrl.enter.prevent="save" @keydown.meta.enter.prevent="save">
          <div class="head">
            <DialogTitle class="title">{{ editingId ? 'Изменить проект' : 'Новый проект' }}</DialogTitle>
            <DialogClose class="icon-btn" type="button" aria-label="Закрыть"><X class="icon" /></DialogClose>
          </div>

          <div class="body">
            <div class="pair">
              <label class="field">
                <span class="field-label">Название</span>
                <input ref="nameInput" v-model="form.name" class="input" autocomplete="off" maxlength="80" :aria-invalid="!!errors.name">
                <span v-if="errors.name" class="field-error" role="alert">{{ errors.name }}</span>
              </label>
              <label class="field">
                <span class="field-label">Префикс задач</span>
                <input
                  v-model="form.key"
                  class="input key"
                  autocomplete="off"
                  spellcheck="false"
                  maxlength="6"
                  :aria-invalid="!!errors.key"
                  @input="keyTouched = true"
                >
              </label>
              <span v-if="errors.key" class="field-error wide" role="alert">{{ errors.key }}</span>
            </div>

            <label class="field">
              <span class="field-label">Описание</span>
              <textarea v-model="form.description" class="input" rows="3" />
            </label>

            <div class="field">
              <span id="color-label" class="field-label">Цвет</span>
              <RadioGroupRoot v-model="form.color" class="swatches" orientation="horizontal" aria-labelledby="color-label">
                <RadioGroupItem
                  v-for="color in colorNames"
                  :key="color"
                  :value="color"
                  class="swatch"
                  :style="{ '--c': `var(--c-${color})` }"
                  :aria-label="PROJECT_COLORS[color]"
                  :title="PROJECT_COLORS[color]"
                />
              </RadioGroupRoot>
            </div>

            <div class="field">
              <span id="icon-label" class="field-label">Иконка</span>
              <RadioGroupRoot v-model="form.icon" class="icons" aria-labelledby="icon-label">
                <RadioGroupItem
                  v-for="(icon, name) in PROJECT_ICONS"
                  :key="name"
                  :value="name"
                  class="icon-choice"
                  :style="{ '--c': `var(--c-${form.color})` }"
                  :aria-label="icon.label"
                  :title="icon.label"
                >
                  <component :is="icon.component" class="icon" />
                </RadioGroupItem>
              </RadioGroupRoot>
            </div>

            <label class="field">
              <span class="field-label">Репозиторий</span>
              <input
                v-model="form.repoUrl"
                class="input"
                inputmode="url"
                autocomplete="off"
                spellcheck="false"
                placeholder="github.com/user/repo"
                :aria-invalid="!!errors.repoUrl"
              >
              <span v-if="errors.repoUrl" class="field-error" role="alert">{{ errors.repoUrl }}</span>
            </label>

            <fieldset>
              <legend class="field-label">Окружения</legend>
              <div v-for="env in envNames" :key="env" class="env-row">
                <EnvTag :env="env" />
                <input
                  v-model="form.envs[env]"
                  class="input"
                  inputmode="url"
                  autocomplete="off"
                  spellcheck="false"
                  :aria-label="`Адрес ${ENVIRONMENTS[env]}`"
                  :placeholder="env === 'local' ? 'localhost:3000' : ''"
                  :aria-invalid="!!errors[env]"
                >
                <span v-if="errors[env]" class="field-error env-error" role="alert">{{ errors[env] }}</span>
              </div>
            </fieldset>
          </div>

          <div class="foot">
            <button class="btn btn-primary" type="submit" :disabled="saving">
              {{ editingId ? 'Сохранить' : 'Создать проект' }}
            </button>
            <DialogClose class="btn" type="button">Отмена</DialogClose>
            <KeyCombo class="hint" combo="Ctrl+Enter" />
          </div>
        </form>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.sheet {
  position: fixed;
  inset: 0 0 0 auto;
  z-index: 50;
  width: min(440px, 100vw);
  border-left: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow);
  animation: slide 0.18s var(--ease);
}

@keyframes slide {
  from {
    opacity: 0;
    transform: translateX(24px);
  }
}

form {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.head,
.foot {
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--s2);
  padding: 0 var(--s4);
}

.head {
  justify-content: space-between;
  height: var(--topbar);
  border-bottom: 1px solid var(--line);
}

.title {
  margin: 0;
  font-size: var(--text-md);
  font-weight: 600;
}

.body {
  display: grid;
  align-content: start;
  flex: 1;
  gap: var(--s4);
  min-height: 0;
  padding: var(--s4);
  overflow-y: auto;
}

.foot {
  height: 54px;
  border-top: 1px solid var(--line);
}

.hint {
  margin-left: auto;
}

.pair {
  display: grid;
  grid-template-columns: 1fr 112px;
  align-items: start;
  gap: 5px var(--s3);
}

.wide {
  grid-column: 1 / -1;
}

.key {
  text-transform: uppercase;
}

.swatches {
  display: flex;
  gap: var(--s2);
}

.swatch {
  width: 26px;
  height: 26px;
  padding: 0;
  border: 4px solid var(--surface);
  border-radius: var(--r-md);
  background: var(--c);
}

.swatch[data-state='checked'] {
  box-shadow: 0 0 0 2px var(--c);
}

.icons {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 2px;
}

.icon-choice {
  display: grid;
  place-items: center;
  height: 34px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--text-2);
}

.icon-choice:hover {
  background: var(--hover);
}

.icon-choice[data-state='checked'] {
  border-color: var(--c);
  color: var(--c);
}

fieldset {
  display: grid;
  gap: var(--s2);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 5px;
  padding: 0;
}

.env-row {
  display: grid;
  grid-template-columns: 108px 1fr;
  align-items: center;
  gap: 4px 0;
}

.env-row .env {
  justify-self: start;
}

.env-error {
  grid-column: 2;
}
</style>
