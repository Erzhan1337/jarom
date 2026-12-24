<script setup lang="ts">
import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { Plus, RefreshCw, X } from '@lucide/vue'
import { ENVIRONMENTS, type Environment } from '@/db/types'
import { projects } from '@/db/projects'
import { prefs } from '@/lib/prefs'
import { attempt, toast } from '@/lib/toast'
import { ui } from '@/lib/ui'
import { normalizeUrl } from '@/lib/url'
import { generatePassword } from '@/lib/vault/generate'
import { cards, onLock, readSecret, saveSecret, sealDraft, unlocked, type SecretContent } from '@/lib/vault/vault'
import PasswordInput from './PasswordInput.vue'
import SheetDialog from './SheetDialog.vue'

interface Form extends SecretContent {
  projectId: string | null
  env: Environment | null
}
interface Draft {
  id: string | null
  before: string
  initial: string
  form: Form
}

const blank = (): Form => ({ title: '', url: '', login: '', email: '', password: '', fields: [], comment: '', projectId: prefs.scope, env: null })

const editing = ref<Omit<Draft, 'form'>>()
const form = reactive<Form>(blank())
const errors = reactive<{ title?: string; url?: string }>({})
const saving = ref(false)
const visible = ref(false)
const generating = ref(false)
const rules = reactive({ length: 20, digits: true, symbols: true, readable: false })
const titleInput = ref<HTMLInputElement>()

const logins = computed(() => [...new Set((cards.value ?? []).flatMap((c) => [c.login, c.email]).filter(Boolean))])

function start(draft: Draft) {
  const { form: values, ...rest } = draft
  Object.assign(form, values)
  delete errors.title
  delete errors.url
  visible.value = generating.value = false
  editing.value = rest
}

function clear() {
  // Введённые пароли не должны оставаться в памяти закрытой формы.
  Object.assign(form, blank())
  editing.value = undefined
  visible.value = generating.value = false
}

async function open(id: string | null) {
  if (!id) {
    const values = blank()
    return start({ id, before: '', initial: JSON.stringify(values), form: values })
  }
  const opened = await attempt(() => readSecret(id), 'Не удалось открыть запись')
  if (!opened) return void (ui.secretEditor = null)
  const { content, row } = opened
  const values: Form = { ...content, projectId: row.projectId, env: row.env }
  start({ id, before: row.data, initial: JSON.stringify(values), form: values })
}

async function resume(restore: () => Promise<unknown>) {
  const draft = await attempt(restore, 'Чтобы продолжить правку, сначала откройте хранилище')
  if (!draft) return
  ui.secretEditor = { id: (draft as Draft).id }
  start(draft as Draft)
}

watch([() => ui.secretEditor, unlocked], async ([target, now]) => {
  if (!now) return
  if (kept) {
    const restore = kept
    kept = undefined
    await resume(restore)
    toast('Вернули незаконченную правку', { kind: 'info' })
  } else if (target && !editing.value) await open(target.id)
}, { immediate: true })

const changed = () => !!editing.value && JSON.stringify(form) !== editing.value.initial
const snapshot = (): Draft => JSON.parse(JSON.stringify({ ...editing.value, form }))

function keep() {
  if (changed()) {
    const sealed = sealDraft(snapshot())
    kept = async () => (await sealed)()
  }
  clear()
  ui.secretEditor = null
}
onScopeDispose(onLock(keep))
onScopeDispose(keep)

function close() {
  if (changed()) {
    const sealed = sealDraft(snapshot())
    toast('Изменения не сохранены', { kind: 'info', action: { label: 'Продолжить', run: () => void resume(async () => (await sealed)()) } })
  }
  clear()
  ui.secretEditor = null
}

async function save() {
  if (saving.value || !editing.value) return
  const url = normalizeUrl(form.url)
  errors.url = url === null ? 'Введите адрес сайта, например github.com' : undefined
  const title = form.title.trim() || (url ? new URL(url).hostname.replace(/^www\./, '') : '')
  errors.title = title || errors.url ? undefined : 'Введите название сервиса или адрес сайта'
  if (errors.url || errors.title) {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.sheet [aria-invalid="true"]')?.focus())
    return
  }
  const { projectId, env, login, email, password, comment } = form
  const fields = form.fields.filter((f) => f.label.trim() || f.value).map((f) => ({ id: f.id, label: f.label.trim() || 'Поле', value: f.value }))
  const { id, before } = editing.value
  saving.value = true
  const saved = await attempt(
    () => saveSecret({ title, url: url!, login: login.trim(), email: email.trim(), password, fields, comment: comment.trim() }, { projectId, env }, id ? { id, before } : undefined),
    'Не удалось сохранить. Введённое осталось в форме',
  )
  saving.value = false
  if (!saved) return
  toast(id ? 'Доступ сохранён' : 'Доступ добавлен')
  clear()
  ui.secretEditor = null
}

function generate() {
  form.password = generatePassword(rules)
  visible.value = true
}
function toggleGenerator() {
  generating.value = !generating.value
  // Уже введённый пароль не затираем: новый появится по кнопке.
  if (generating.value && !form.password) generate()
}
watch(rules, () => generating.value && generate())
</script>

<template>
  <SheetDialog :open="unlocked && !!editing" :title="editing?.id ? 'Изменить доступ' : 'Новый доступ'" :submit="editing?.id ? 'Сохранить' : 'Добавить'" :busy="saving" @close="close" @submit="save" @focus="titleInput?.focus()">
    <label class="field">
      <span class="field-label">Сервис</span>
      <input ref="titleInput" v-model="form.title" class="input" autocomplete="off" maxlength="120" placeholder="GitHub" :aria-invalid="!!errors.title">
      <span v-if="errors.title" class="field-error" role="alert">{{ errors.title }}</span>
    </label>
    <label class="field">
      <span class="field-label">Адрес сайта</span>
      <input v-model="form.url" class="input" inputmode="url" autocomplete="off" spellcheck="false" placeholder="github.com" :aria-invalid="!!errors.url">
      <span v-if="errors.url" class="field-error" role="alert">{{ errors.url }}</span>
    </label>
    <div class="pair">
      <label class="field">
        <span class="field-label">Проект</span>
        <select v-model="form.projectId" class="input">
          <option :value="null">Без проекта</option>
          <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
        </select>
      </label>
      <label class="field">
        <span class="field-label">Окружение</span>
        <select v-model="form.env" class="input">
          <option :value="null">Не указано</option>
          <option v-for="(label, env) in ENVIRONMENTS" :key="env" :value="env">{{ label }}</option>
        </select>
      </label>
    </div>
    <label class="field">
      <span class="field-label">Логин</span>
      <input v-model="form.login" class="input" list="known-logins" autocomplete="off" autocapitalize="off" spellcheck="false">
    </label>
    <label class="field">
      <span class="field-label">Email</span>
      <input v-model="form.email" class="input" list="known-logins" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false">
    </label>
    <datalist id="known-logins"><option v-for="login in logins" :key="login" :value="login" /></datalist>

    <div class="field">
      <span class="field-label">Пароль</span>
      <PasswordInput v-model="form.password" v-model:visible="visible" label="Пароль" autocomplete="new-password" />
      <button class="text-btn" type="button" :aria-expanded="generating" @click="toggleGenerator">{{ generating ? 'Скрыть генератор' : 'Придумать надёжный пароль' }}</button>
      <div v-if="generating" class="generator">
        <label class="length">Длина <input v-model.number="rules.length" type="range" min="12" max="64"><output>{{ rules.length }}</output></label>
        <label class="check"><input v-model="rules.digits" type="checkbox">Цифры</label>
        <label class="check"><input v-model="rules.symbols" type="checkbox">Знаки !@#$</label>
        <label class="check"><input v-model="rules.readable" type="checkbox">Без похожих: l, I, 1, O, 0</label>
        <button class="btn" type="button" @click="generate"><RefreshCw class="icon" />Другой</button>
      </div>
    </div>

    <fieldset>
      <legend class="field-label">Другие секреты</legend>
      <div v-for="(item, i) in form.fields" :key="item.id" class="extra">
        <input v-model="item.label" class="input" aria-label="Название поля" placeholder="API-ключ" autocomplete="off" maxlength="60">
        <PasswordInput v-model="item.value" :label="`Значение: ${item.label || 'поле'}`" autocomplete="off" />
        <button class="icon-btn" type="button" :aria-label="`Убрать поле ${item.label}`" @click="form.fields.splice(i, 1)"><X class="icon" /></button>
      </div>
      <button class="btn add" type="button" @click="form.fields.push({ id: newId(), label: '', value: '' })"><Plus class="icon" />Добавить поле</button>
    </fieldset>

    <label class="field">
      <span class="field-label">Комментарий</span>
      <textarea v-model="form.comment" class="input" rows="3" />
    </label>
  </SheetDialog>
</template>

<script lang="ts">
const newId = () => crypto.randomUUID()

/** Правка, прерванная закрытием хранилища или уходом со страницы. Лежит зашифрованной и ждёт возвращения. */
let kept: (() => Promise<unknown>) | undefined
</script>

<style scoped>
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--s3);
}

.text-btn {
  justify-self: start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font-size: var(--text-sm);
}

.text-btn:hover {
  text-decoration: underline;
}

.generator {
  display: grid;
  justify-items: start;
  gap: var(--s2);
  padding: var(--s3);
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  font-size: var(--text-sm);
}

.length,
.check {
  display: flex;
  align-items: center;
  gap: 8px;
}

.length {
  width: 100%;
}

.length input {
  flex: 1;
  min-width: 0;
}

.generator input {
  margin: 0;
  accent-color: var(--accent-solid);
}

output {
  min-width: 2ch;
  font-variant-numeric: tabular-nums;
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

.extra {
  display: grid;
  grid-template-columns: 2fr 3fr auto;
  align-items: center;
  gap: var(--s1);
}

.add {
  justify-self: start;
}
</style>
