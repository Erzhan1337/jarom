<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { Eye, EyeOff } from '@lucide/vue'
import { notes } from '@/db/notes'
import { projects } from '@/db/projects'
import { tasks } from '@/db/tasks'
import { secrets } from '@/db/vault'
import { SyncError, readInfo, type Problem, type ServerInfo } from '@/lib/sync/api'
import { SERVER, link, signIn, signUp } from '@/lib/sync/engine'

const MIN_PASSWORD = 12

const server = shallowRef<ServerInfo>()
const password = ref('')
const repeat = ref('')
const visible = ref(false)
const busy = ref(false)
const error = ref('')
const input = ref<HTMLInputElement>()

/** Пароля ещё нет: первый вход его задаёт. */
const isNew = computed(() => server.value?.salt === null)
const hasRecords = computed(() => !!(projects.value?.length || tasks.value?.length || notes.value?.length || secrets.value?.length))

const messages: Record<Problem, string> = {
  offline: 'Сервер не отвечает. Проверьте интернет и повторите.',
  auth: 'Пароль не подошёл.',
  busy: 'Слишком много попыток. Подождите минуту и повторите.',
  server: 'Сервер ответил ошибкой. Повторите чуть позже.',
  key: 'Не удалось расшифровать записи.',
}

async function run(action: () => Promise<void>) {
  error.value = ''
  busy.value = true
  try {
    await action()
  } catch (failure) {
    error.value = messages[failure instanceof SyncError ? failure.problem : 'server']
  }
  busy.value = false
}

const load = () =>
  run(async () => {
    const info = await readInfo(SERVER)
    if (!info) throw new SyncError('server')
    server.value = info
    await nextTick()
    input.value?.focus()
  })
onMounted(load)

async function submit() {
  await run(async () => {
    if (!isNew.value) return signIn(password.value, server.value!.salt!)
    if (password.value.length < MIN_PASSWORD) error.value = `Нужно не меньше ${MIN_PASSWORD} символов.`
    else if (!visible.value && password.value !== repeat.value) error.value = 'Пароли не совпадают.'
    if (error.value || (await signUp(password.value))) return
    server.value = await readInfo(SERVER)
    error.value = 'Пароль только что задали на другом устройстве. Введите его.'
  })
  if (error.value) {
    await nextTick()
    input.value?.select()
  }
}
</script>

<template>
  <main class="login">
    <form @submit.prevent="submit">
      <svg class="mark" viewBox="0 0 20 18" aria-hidden="true"><rect width="3" height="18" fill="var(--accent)" /><rect x="6" width="14" height="4" fill="var(--text)" /><rect x="6" y="7" width="10" height="4" fill="var(--text-2)" /><rect x="6" y="14" width="12" height="4" fill="var(--text-2)" /></svg>
      <h1>{{ isNew ? 'Придумайте пароль' : 'Вход в Jarom' }}</h1>

      <template v-if="server">
        <p v-if="link">Прежний пароль больше не действует. Войдите заново, записи на этом устройстве сохранились.</p>
        <p v-if="isNew">Он откроет ваши записи на любом устройстве. Им же они шифруются, поэтому забытый пароль восстановить нельзя: запишите его.</p>

        <!-- Без имени менеджер паролей браузера сохраняет пароль безымянным. -->
        <input class="sr-only" type="text" name="username" value="jarom" autocomplete="username" tabindex="-1" aria-hidden="true" readonly>
        <div class="password">
          <input ref="input" v-model="password" class="input" name="password" :type="visible ? 'text' : 'password'" placeholder="Пароль" aria-label="Пароль" :autocomplete="isNew ? 'new-password' : 'current-password'" :aria-invalid="!!error" aria-describedby="login-error">
          <button class="icon-btn" type="button" :aria-label="visible ? 'Скрыть пароль' : 'Показать пароль'" @click="visible = !visible"><component :is="visible ? EyeOff : Eye" class="icon" /></button>
        </div>
        <input v-if="isNew && !visible" v-model="repeat" class="input" type="password" placeholder="Ещё раз" aria-label="Повторите пароль" autocomplete="new-password">
      </template>
      <p v-else-if="busy" class="wait" role="status">Связываюсь с сервером…</p>

      <p id="login-error" class="error" role="alert">{{ error }}</p>
      <button v-if="server" class="btn btn-primary" type="submit" :disabled="busy || !password">{{ busy ? 'Проверяю…' : isNew ? 'Задать пароль и войти' : 'Войти' }}</button>
      <button v-else-if="error" class="btn btn-primary" type="button" @click="load">Повторить</button>
      <p v-if="server && hasRecords" class="hint">Записи, которые уже есть в этом браузере, добавятся к вашим.</p>
    </form>
  </main>
</template>

<style scoped>
.login {
  display: grid;
  align-items: center;
  justify-items: center;
  height: 100%;
  padding: var(--s5) var(--s4);
  overflow-y: auto;
}

form {
  display: grid;
  gap: var(--s3);
  width: min(320px, 100%);
  /* Чуть выше середины: так форма выглядит стоящей по центру. */
  margin-bottom: 12vh;
}

.mark {
  width: 40px;
  margin-bottom: var(--s2);
}

h1 {
  font-size: 21px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

p {
  color: var(--text-2);
}

.password {
  position: relative;
}

.input {
  height: 38px;
}

.password .input {
  padding-right: 40px;
}

.password .icon-btn {
  position: absolute;
  top: 5px;
  right: 5px;
}

.btn {
  height: 38px;
}

.btn:disabled {
  opacity: 0.5;
  pointer-events: none;
}

.error {
  color: var(--danger);
  font-size: var(--text-sm);
}

.error:empty {
  display: none;
}

.hint {
  font-size: var(--text-sm);
}

.wait {
  animation: fade 0.2s 0.4s backwards;
}
</style>
