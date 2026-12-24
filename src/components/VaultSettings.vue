<script setup lang="ts">
import { ref, watch } from 'vue'
import { prefs } from '@/lib/prefs'
import { attempt, toast } from '@/lib/toast'
import { changePassword } from '@/lib/vault/vault'
import PasswordInput from './PasswordInput.vue'
import SheetDialog from './SheetDialog.vue'

const MIN_PASSWORD = 12
const TIMES = { 1: '1 минуту', 5: '5 минут', 15: '15 минут', 30: '30 минут', 60: '1 час' }

const open = defineModel<boolean>({ required: true })

const minutes = ref(prefs.vaultMinutes)
const old = ref('')
const next = ref('')
const repeat = ref('')
const visible = ref(false)
const busy = ref(false)
const error = ref('')
const timeInput = ref<HTMLSelectElement>()

watch(open, () => {
  minutes.value = prefs.vaultMinutes
  old.value = next.value = repeat.value = error.value = ''
  visible.value = false
})

async function save() {
  if (busy.value) return
  error.value = ''
  if (old.value || next.value) {
    if (!old.value) error.value = 'Введите нынешний мастер-пароль.'
    else if (next.value.length < MIN_PASSWORD) error.value = `В новом пароле нужно не меньше ${MIN_PASSWORD} символов.`
    else if (!visible.value && next.value !== repeat.value) error.value = 'Новые пароли не совпадают.'
    if (error.value) return
    busy.value = true
    const done = await attempt(() => changePassword(old.value, next.value), 'Не удалось сменить мастер-пароль')
    busy.value = false
    if (done === false) error.value = 'Нынешний мастер-пароль не подошёл.'
    if (!done) return
    toast('Мастер-пароль изменён')
  }
  prefs.vaultMinutes = minutes.value
  open.value = false
}
</script>

<template>
  <SheetDialog :open="open" title="Настройки хранилища" submit="Сохранить" :busy="busy" @close="open = false" @submit="save" @focus="timeInput?.focus()">
    <label class="field">
      <span class="field-label">Закрывать, если не пользуюсь сайтом</span>
      <select ref="timeInput" v-model="minutes" class="input"><option v-for="(label, value) in TIMES" :key="value" :value="Number(value)">{{ label }}</option></select>
    </label>
    <fieldset>
      <legend>Сменить мастер-пароль</legend>
      <PasswordInput v-model="old" label="Нынешний мастер-пароль" placeholder="Нынешний" />
      <PasswordInput v-model="next" v-model:visible="visible" label="Новый мастер-пароль" placeholder="Новый" autocomplete="new-password" />
      <input v-if="!visible" v-model="repeat" class="input" type="password" placeholder="Новый ещё раз" aria-label="Повторите новый мастер-пароль" autocomplete="new-password">
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <p class="hint">Резервные копии, сделанные раньше, открываются прежним мастер-паролем.</p>
    </fieldset>
  </SheetDialog>
</template>

<style scoped>
fieldset {
  display: grid;
  gap: var(--s2);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: var(--s2);
  padding: 0;
  font-weight: 600;
}

.hint {
  color: var(--text-2);
  font-size: var(--text-sm);
}
</style>
