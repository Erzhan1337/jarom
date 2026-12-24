<script setup lang="ts">
import { onMounted, ref, type Component } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { Monitor, Moon, Sun } from '@lucide/vue'
import { prefs, type Theme } from '@/lib/prefs'
import { toast } from '@/lib/toast'
import { applyUpdate, install, installPrompt, installed, offlineReady, updateReady } from '@/lib/pwa'
import BackupPanel from '@/components/BackupPanel.vue'
import SyncPanel from '@/components/SyncPanel.vue'
import { link } from '@/lib/sync/engine'
import PageHeader from '@/components/PageHeader.vue'

const themes: { value: Theme; label: string; icon: Component }[] = [
  { value: 'dark', label: 'Тёмная', icon: Moon },
  { value: 'light', label: 'Светлая', icon: Sun },
  { value: 'system', label: 'Как в системе', icon: Monitor },
]

const persisted = ref<boolean>()

onMounted(async () => {
  persisted.value = (await navigator.storage?.persisted?.()) ?? false
})

async function requestPersistence() {
  persisted.value = (await navigator.storage?.persist?.()) ?? false
  if (persisted.value) toast('Данные защищены от автоочистки')
  else toast('Браузер пока не разрешил. Добавьте сайт в закладки и повторите', { kind: 'error' })
}
</script>

<template>
  <PageHeader title="Настройки" />
  <div class="content">
    <section>
      <h2 id="theme-label">Тема</h2>
      <RadioGroupRoot v-model="prefs.theme" class="themes" orientation="horizontal" aria-labelledby="theme-label">
        <RadioGroupItem v-for="theme in themes" :key="theme.value" :value="theme.value" class="theme">
          <component :is="theme.icon" class="icon" />{{ theme.label }}
        </RadioGroupItem>
      </RadioGroupRoot>
    </section>

    <SyncPanel />

    <BackupPanel />

    <section>
      <h2>Без интернета</h2>
      <template v-if="updateReady">
        <p>Вышла новая версия сайта. Обновление перезагрузит страницу, записи останутся.</p>
        <button class="btn" type="button" @click="applyUpdate">Обновить</button>
      </template>
      <p>{{ offlineReady ? 'Сайт сохранён в браузере и открывается без интернета.' : 'Сайт ещё не сохранён в браузере, без интернета он не откроется.' }}</p>
      <p v-if="installed">Сайт установлен как отдельное окно.</p>
      <button v-else-if="installPrompt" class="btn" type="button" @click="install">Установить как приложение</button>
      <p v-else>Чтобы открывать его отдельным окном, выберите в меню браузера «Установить» или «Добавить на главный экран».</p>
    </section>

    <section>
      <h2>Хранение</h2>
      <p v-if="link">Записи лежат в этом браузере и на вашем сервере. После очистки данных сайта подключите синхронизацию снова, и они вернутся.</p>
      <p v-else>Всё хранится только в этом браузере. На другом устройстве записей не будет, а очистка данных сайта их удалит.</p>
      <p v-if="persisted">Браузер не удалит данные сам, даже если закончится место на диске.</p>
      <template v-else-if="persisted === false">
        <p>Сейчас браузер может удалить данные, если на диске закончится место.</p>
        <button class="btn" type="button" @click="requestPersistence">Защитить от автоочистки</button>
      </template>
    </section>
  </div>
</template>

<style scoped>
.content {
  display: grid;
  gap: var(--s6);
  max-width: 640px;
  padding: var(--s5);
}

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

.themes {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
}

.theme {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--text-2);
  font-size: var(--text-sm);
  font-weight: 500;
}

.theme:hover {
  color: var(--text);
}

.theme[data-state='checked'] {
  background: var(--active);
  color: var(--text);
}

@media (max-width: 760px) {
  .content {
    padding: var(--s4);
  }
}
</style>
