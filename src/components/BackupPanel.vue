<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue'
import { Download, Eye, EyeOff, Upload } from '@lucide/vue'
import { readAll, restoreAll, undoRestore, type RestoreMode } from '@/db/backup'
import { notes } from '@/db/notes'
import { projects } from '@/db/projects'
import { tasks } from '@/db/tasks'
import { secrets } from '@/db/vault'
import { BackupError, type BackupData } from '@/lib/backup/data'
import type { BackupFile } from '@/lib/backup/file'
import { confirmAction } from '@/lib/confirm'
import { formatMoment, today } from '@/lib/dates'
import { prefs } from '@/lib/prefs'
import { attempt, toast } from '@/lib/toast'

const MIN_PASSWORD = 8
// Шифрование тянет за собой WebAssembly и нужно редко, поэтому загружается по требованию.
const loadCrypto = () => import('@/lib/backup/file')

const protect = ref(true)
const password = ref('')
const repeat = ref('')
const visible = ref(false)
const busy = ref(false)
const saveError = ref('')

const isEmpty = computed(() => !projects.value?.length && !tasks.value?.length && !notes.value?.length && !secrets.value?.length)

async function save() {
  saveError.value = ''
  if (protect.value) {
    if (password.value.length < MIN_PASSWORD) saveError.value = `Нужно не меньше ${MIN_PASSWORD} символов.`
    else if (!visible.value && password.value !== repeat.value) saveError.value = 'Пароли не совпадают.'
    if (saveError.value) return
  }
  busy.value = true
  const createdAt = Date.now()
  const text = await attempt(async () => (await loadCrypto()).writeBackup(await readAll(), createdAt, protect.value ? password.value : undefined), 'Не удалось сделать копию')
  busy.value = false
  if (!text) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  link.download = `jarom-${today.value}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  prefs.backupAt = createdAt
  password.value = repeat.value = ''
  toast('Копия сохранена в загрузки')
}

const fileInput = ref<HTMLInputElement>()
const passwordInput = ref<HTMLInputElement>()
const file = shallowRef<BackupFile>()
const fileName = ref('')
const opened = shallowRef<BackupData>()
const openPassword = ref('')
const openError = ref('')

function reset() {
  file.value = opened.value = undefined
  openPassword.value = openError.value = fileName.value = ''
}

const explain = (error: unknown) => (error instanceof BackupError ? error.message : 'Не удалось прочитать файл.')

async function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  // Иначе повторный выбор того же файла не вызовет событие.
  input.value = ''
  if (!picked) return
  reset()
  fileName.value = picked.name
  try {
    const { parseBackup } = await loadCrypto()
    file.value = parseBackup(await picked.text())
    if (file.value.encryption) {
      await nextTick()
      passwordInput.value?.focus()
    } else await open()
  } catch (error) {
    openError.value = explain(error)
  }
}

async function open() {
  if (!file.value) return
  openError.value = ''
  busy.value = true
  try {
    opened.value = await (await loadCrypto()).openBackup(file.value, openPassword.value)
    openPassword.value = ''
  } catch (error) {
    openError.value = explain(error)
    passwordInput.value?.select()
  }
  busy.value = false
}

async function restore(mode: RestoreMode) {
  const data = opened.value
  if (!data) return
  if (mode === 'replace' && !isEmpty.value) {
    const yes = await confirmAction({
      title: 'Заменить все записи?',
      text: 'Всё, что сейчас есть на сайте, удалится, на других устройствах тоже. Останется только содержимое копии.',
      action: 'Заменить',
    })
    if (!yes) return
  }
  busy.value = true
  const before = await attempt(() => restoreAll(data, mode), 'Не удалось восстановить. Записи на сайте не изменились')
  busy.value = false
  if (!before) return
  reset()
  toast('Данные восстановлены', {
    action: { label: 'Отменить', run: () => void attempt(() => undoRestore(before), 'Не удалось отменить восстановление') },
  })
}
</script>

<template>
  <section>
    <h2>Резервная копия</h2>
    <p>
      Файл со всеми задачами, заметками, проектами и доступами.
      {{ prefs.backupAt ? `Последняя копия: ${formatMoment(prefs.backupAt)}.` : 'Копий ещё не было.' }}
    </p>
    <form class="form" @submit.prevent="save">
      <label class="check"><input v-model="protect" type="checkbox">Защитить паролем</label>
      <template v-if="protect">
        <div class="field">
          <input v-model="password" class="input" :type="visible ? 'text' : 'password'" placeholder="Пароль для копии" aria-label="Пароль для копии" autocomplete="new-password" :aria-invalid="!!saveError" aria-describedby="backup-hint">
          <button class="icon-btn" type="button" :aria-label="visible ? 'Скрыть пароль' : 'Показать пароль'" @click="visible = !visible"><component :is="visible ? EyeOff : Eye" class="icon" /></button>
        </div>
        <input v-if="!visible" v-model="repeat" class="input" type="password" placeholder="Ещё раз" aria-label="Повторите пароль" autocomplete="new-password">
        <p id="backup-hint" class="hint">Запишите пароль: без него копию не открыть, и восстановить его нельзя.</p>
      </template>
      <p v-else class="hint">Файл сможет прочитать любой, у кого он окажется. Доступы в нём останутся закрыты мастер-паролем.</p>
      <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
      <button class="btn btn-primary" type="submit" :disabled="busy || isEmpty"><Download class="icon" />Скачать копию</button>
      <p v-if="isEmpty" class="hint">Пока сохранять нечего: записей нет.</p>
    </form>
  </section>

  <section>
    <h2>Восстановление</h2>
    <input ref="fileInput" class="sr-only" type="file" accept=".json,application/json" tabindex="-1" aria-hidden="true" @change="choose">
    <button class="btn" type="button" :disabled="busy" @click="fileInput?.click()"><Upload class="icon" />Выбрать файл копии</button>
    <p v-if="fileName" class="file">{{ fileName }}<template v-if="file?.createdAt">, сделана {{ formatMoment(file.createdAt) }}</template></p>

    <form v-if="file?.encryption && !opened" class="form" @submit.prevent="open">
      <input ref="passwordInput" v-model="openPassword" class="input" type="password" placeholder="Пароль копии" aria-label="Пароль копии" autocomplete="off" :aria-invalid="!!openError">
      <button class="btn" type="submit" :disabled="busy || !openPassword">{{ busy ? 'Открываю…' : 'Открыть' }}</button>
    </form>
    <p v-if="openError" class="error" role="alert">{{ openError }}</p>

    <template v-if="opened">
      <p>В копии задач: {{ opened.tasks.length }}, заметок: {{ opened.notes.length }}, проектов: {{ opened.projects.length }}, доступов: {{ opened.secrets.length }}.</p>
      <p v-if="opened.secrets.length" class="hint">Доступы из копии откроет мастер-пароль, который действовал, когда её делали.</p>
      <div v-if="isEmpty" class="actions">
        <button class="btn btn-primary" type="button" :disabled="busy" @click="restore('replace')">Восстановить</button>
        <button class="btn" type="button" @click="reset">Отмена</button>
      </div>
      <template v-else>
        <div class="actions">
          <button class="btn btn-primary" type="button" :disabled="busy" @click="restore('merge')">Добавить к текущим</button>
          <button class="btn" type="button" :disabled="busy" @click="restore('replace')">Заменить всё</button>
          <button class="btn" type="button" @click="reset">Отмена</button>
        </div>
        <p class="hint">При добавлении текущие записи остаются. Если запись есть и там, и там, сохранится изменённая позже.</p>
      </template>
    </template>
  </section>
</template>

<style scoped>
section,
.form {
  display: grid;
  justify-items: start;
  gap: var(--s2);
}

.form {
  width: min(340px, 100%);
}

h2 {
  font-size: var(--text-md);
  font-weight: 600;
}

p {
  color: var(--text-2);
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.check input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--accent-solid);
}

.field {
  display: flex;
  gap: 4px;
  width: 100%;
}

.hint,
.file,
.error {
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.error {
  color: var(--danger);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s2);
}

.btn:disabled {
  opacity: 0.5;
  pointer-events: none;
}
</style>
