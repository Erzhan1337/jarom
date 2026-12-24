<script setup lang="ts">
import { nextTick, ref, shallowRef } from 'vue'
import { RefreshCw } from '@lucide/vue'
import { formatMoment } from '@/lib/dates'
import { SyncError, readInfo, type Problem, type ServerInfo } from '@/lib/sync/api'
import { connectExisting, connectNew, disconnect, link, problem, syncNow, syncing } from '@/lib/sync/engine'
import { toast } from '@/lib/toast'
import { normalizeUrl, shortUrl } from '@/lib/url'

const MIN_PASSWORD = 12

const address = ref('')
const url = ref('')
const server = shallowRef<ServerInfo>()
const password = ref('')
const repeat = ref('')
const error = ref('')
const busy = ref(false)
const passwordInput = ref<HTMLInputElement>()

const problems: Record<Problem, string> = {
  offline: 'Нет связи с сервером. Изменения сохраняются в этом браузере и отправятся, когда связь появится.',
  auth: 'Сервер не принял пароль: возможно, базу очистили. Отключите синхронизацию и подключите заново, записи останутся.',
  server: 'Сервер ответил ошибкой. Изменения сохранены в этом браузере, повторим попытку сами.',
  key: 'Не удалось расшифровать запись с сервера. Записи в этом браузере не изменились.',
}

const isLocal = (address: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(address)

async function run(action: () => Promise<void>, explain: Partial<Record<Problem, string>> = {}) {
  error.value = ''
  busy.value = true
  try {
    await action()
  } catch (failure) {
    const kind = failure instanceof SyncError ? failure.problem : 'server'
    error.value = explain[kind] ?? problems[kind]
  }
  busy.value = false
}

const findServer = () =>
  run(async () => {
    const full = normalizeUrl(address.value)
    if (!full || (!full.startsWith('https://') && !isLocal(full))) {
      error.value = 'Введите адрес сервера, например https://jarom-sync.имя.workers.dev'
      return
    }
    const base = new URL(full).origin
    const info = await readInfo(base)
    if (!info) {
      error.value = 'По этому адресу отвечает не сервер Jarom. Проверьте адрес.'
      return
    }
    url.value = base
    server.value = info
    await nextTick()
    passwordInput.value?.focus()
  }, {
    offline: 'Сервер не отвечает. Проверьте адрес, интернет и разрешённый адрес сайта (ALLOWED_ORIGINS).',
    server: 'Сервер найден, но база не готова. Проверьте DATABASE_URL и выполните schema.sql.',
  })

const connect = () =>
  run(async () => {
    const salt = server.value!.salt
    if (salt === null) {
      if (password.value.length < MIN_PASSWORD) error.value = `Нужно не меньше ${MIN_PASSWORD} символов.`
      else if (password.value !== repeat.value) error.value = 'Пароли не совпадают.'
      if (error.value) return
      if (!(await connectNew(url.value, password.value))) {
        server.value = await readInfo(url.value)
        error.value = 'Сервер только что подключили с другого устройства. Введите пароль, который задали там.'
        return
      }
    } else await connectExisting(url.value, password.value, salt)
    back()
    toast('Синхронизация подключена')
  }, { auth: 'Пароль не подошёл.', offline: 'Сервер не отвечает. Проверьте интернет и повторите.', server: 'Сервер ответил ошибкой. Повторите позже.' })

function back() {
  server.value = undefined
  password.value = repeat.value = error.value = ''
}

async function stop() {
  await disconnect()
  toast('Синхронизация отключена, записи остались')
}
</script>

<template>
  <section>
    <h2>Синхронизация</h2>

    <template v-if="link">
      <p role="status">
        {{ problem ? problems[problem] : link.syncedAt ? `Записи совпадают с сервером. Последний обмен: ${formatMoment(link.syncedAt)}.` : 'Идёт первый обмен…' }}
      </p>
      <p class="hint">Сервер: {{ shortUrl(link.url) }}. Записи хранятся на нём зашифрованными, прочитать их можно только с паролем.</p>
      <div class="actions">
        <button class="btn" type="button" :disabled="syncing" @click="syncNow()"><RefreshCw class="icon" :class="{ spin: syncing }" />Синхронизировать сейчас</button>
        <button class="btn" type="button" @click="stop">Отключить</button>
      </div>
    </template>

    <form v-else-if="!server" class="form" @submit.prevent="findServer">
      <p>Одни и те же записи на всех ваших устройствах. Нужен свой бесплатный сервер:
        <a href="https://github.com/Erzhan1337/jarom/blob/main/server/README.md" target="_blank" rel="noopener noreferrer">инструкция</a>.</p>
      <input v-model="address" class="input" inputmode="url" placeholder="Адрес сервера" aria-label="Адрес сервера" autocomplete="off" spellcheck="false" :aria-invalid="!!error">
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn" type="submit" :disabled="busy || !address.trim()">{{ busy ? 'Проверяю…' : 'Продолжить' }}</button>
    </form>

    <form v-else class="form" @submit.prevent="connect">
      <p>
        {{ server.salt === null ? 'Сервер новый. Придумайте пароль: он понадобится на каждом устройстве.' : 'Введите пароль, который задали при первом подключении.' }}
        Записи из этого браузера и с сервера объединятся.
      </p>
      <input ref="passwordInput" v-model="password" class="input" type="password" placeholder="Пароль синхронизации" aria-label="Пароль синхронизации" :autocomplete="server.salt === null ? 'new-password' : 'current-password'" :aria-invalid="!!error">
      <template v-if="server.salt === null">
        <input v-model="repeat" class="input" type="password" placeholder="Ещё раз" aria-label="Повторите пароль синхронизации" autocomplete="new-password">
        <p class="hint">Запишите пароль. Им шифруются записи, и восстановить его нельзя.</p>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button class="btn btn-primary" type="submit" :disabled="busy || !password">{{ busy ? 'Подключаю…' : 'Подключить' }}</button>
        <button class="btn" type="button" :disabled="busy" @click="back">Другой сервер</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
section,
.form {
  display: grid;
  justify-items: start;
  gap: var(--s2);
}

.form .input {
  width: min(340px, 100%);
}

h2 {
  font-size: var(--text-md);
  font-weight: 600;
}

p {
  color: var(--text-2);
}

.hint,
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

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    rotate: 360deg;
  }
}
</style>
