<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { LockKeyhole } from '@lucide/vue'
import { clearVault, restoreVault, secrets, vaults } from '@/db/vault'
import { confirmAction } from '@/lib/confirm'
import { attempt, toast } from '@/lib/toast'
import { createVault, unlockVault } from '@/lib/vault/vault'
import PasswordInput from './PasswordInput.vue'

const MIN_PASSWORD = 12

const password = ref('')
const repeat = ref('')
const visible = ref(false)
const busy = ref(false)
const error = ref('')
const input = ref<InstanceType<typeof PasswordInput>>()

const isNew = computed(() => !vaults.value?.length)

onMounted(() => input.value?.focus())

async function submit() {
  if (busy.value) return
  error.value = ''
  if (isNew.value) {
    if (password.value.length < MIN_PASSWORD) error.value = `Нужно не меньше ${MIN_PASSWORD} символов.`
    else if (!visible.value && password.value !== repeat.value) error.value = 'Пароли не совпадают.'
  }
  if (!error.value) {
    busy.value = true
    const done = await attempt(async () => (isNew.value ? (await createVault(password.value), true) : unlockVault(password.value)), 'Не удалось открыть хранилище')
    busy.value = false
    if (done === false) error.value = 'Мастер-пароль не подошёл.'
  }
  if (error.value) {
    await nextTick()
    input.value?.select()
  }
}

async function reset() {
  const count = secrets.value?.length ?? 0
  const yes = await confirmAction({
    title: 'Удалить хранилище?',
    text: `Без мастер-пароля доступы не открыть никак, можно только начать заново. ${count ? `Удалятся все доступы (${count}), на других устройствах тоже.` : 'Сейчас в нём пусто.'}`,
    action: 'Удалить и начать заново',
  })
  if (!yes) return
  const before = await attempt(clearVault, 'Не удалось удалить хранилище')
  if (!before) return
  password.value = error.value = ''
  toast('Хранилище удалено', { action: { label: 'Вернуть', run: () => void attempt(() => restoreVault(before), 'Не удалось вернуть хранилище') } })
}
</script>

<template>
  <form class="gate" novalidate @submit.prevent="submit">
    <LockKeyhole class="mark" aria-hidden="true" />
    <h2>{{ isNew ? 'Придумайте мастер-пароль' : 'Хранилище закрыто' }}</h2>
    <p v-if="isNew">Он нужен отдельно от пароля для входа: если кто-то сядет за открытый сайт, до паролей не доберётся. Восстановить его нельзя, поэтому запишите.</p>
    <PasswordInput ref="input" v-model="password" v-model:visible="visible" label="Мастер-пароль" placeholder="Мастер-пароль" :autocomplete="isNew ? 'new-password' : 'off'" :aria-invalid="!!error" aria-describedby="gate-error" />
    <input v-if="isNew && !visible" v-model="repeat" class="input" type="password" placeholder="Ещё раз" aria-label="Повторите мастер-пароль" autocomplete="new-password">
    <p id="gate-error" class="error" role="alert">{{ error }}</p>
    <button class="btn btn-primary" type="submit" :disabled="busy || !password">{{ busy ? 'Открываю…' : isNew ? 'Создать хранилище' : 'Открыть' }}</button>
    <button v-if="!isNew" class="forgot" type="button" @click="reset">Забыли мастер-пароль?</button>
  </form>
</template>

<style scoped>
.gate {
  display: grid;
  gap: var(--s3);
  width: min(320px, 100% - 32px);
  margin: 14vh auto var(--s5);
}

.mark {
  width: 28px;
  height: 28px;
  color: var(--accent);
}

h2 {
  font-size: var(--text-lg);
  font-weight: 600;
}

p {
  color: var(--text-2);
}

.btn {
  height: 34px;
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

.forgot {
  justify-self: start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-2);
  font-size: var(--text-sm);
}

.forgot:hover {
  color: var(--text);
  text-decoration: underline;
}
</style>
