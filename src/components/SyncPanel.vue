<script setup lang="ts">
import { ref } from 'vue'
import { LogOut, RefreshCw } from '@lucide/vue'
import { formatMoment } from '@/lib/dates'
import type { Problem } from '@/lib/sync/api'
import { link, problem, signOut, syncNow, syncing } from '@/lib/sync/engine'
import { attempt } from '@/lib/toast'

const problems: Record<Problem, string> = {
  offline: 'Нет связи с сервером. Изменения сохраняются в этом браузере и отправятся, когда связь появится.',
  auth: 'Сервер не принял пароль. Войдите заново.',
  busy: 'Запросов слишком много, сервер просит подождать минуту. Изменения сохранены в этом браузере.',
  server: 'Сервер ответил ошибкой. Изменения сохранены в этом браузере, повторим попытку сами.',
  key: 'Не удалось расшифровать запись с сервера. Записи в этом браузере не изменились.',
}

const leaving = ref(false)
async function leave() {
  leaving.value = true
  await attempt(signOut, 'Не удалось выйти')
  leaving.value = false
}
</script>

<template>
  <section>
    <h2>Вход и синхронизация</h2>
    <p role="status">
      {{ problem ? problems[problem] : link?.syncedAt ? `Записи совпадают с сервером. Последний обмен: ${formatMoment(link.syncedAt)}.` : 'Идёт первый обмен…' }}
    </p>
    <div class="actions">
      <button class="btn" type="button" :disabled="syncing" @click="syncNow()"><RefreshCw class="icon" :class="{ spin: syncing }" />Синхронизировать сейчас</button>
      <button class="btn" type="button" :disabled="leaving" @click="leave"><LogOut class="icon" />Выйти</button>
    </div>
    <p class="hint">После выхода записи исчезнут из этого браузера и останутся на сервере. На сервере они зашифрованы вашим паролем.</p>
  </section>
</template>

<style scoped>
section {
  display: grid;
  justify-items: start;
  gap: var(--s2);
}

h2 {
  font-size: var(--text-md);
  font-weight: 600;
}

p {
  color: var(--text-2);
}

.hint {
  font-size: var(--text-sm);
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
