<script setup lang="ts">
import { computed } from 'vue'
import { TooltipProvider } from 'reka-ui'
import { connectDb, dbError } from '@/db/live'
import { link, problem, signedIn } from '@/lib/sync/engine'
import AppShell from '@/components/AppShell.vue'
import LoginView from '@/views/LoginView.vue'
import ToastHost from '@/components/ToastHost.vue'

// После входа на новом устройстве записи ещё в пути: пустой сайт выглядел бы как потеря данных.
const receiving = computed(() => !link.value?.syncedAt && !problem.value)
</script>

<template>
  <TooltipProvider :delay-duration="450" :skip-delay-duration="200">
    <div v-if="dbError" class="failure" role="alert">
      <h1>Не удалось открыть локальную базу</h1>
      <p>
        Браузер не дал доступ к хранилищу сайта. Так бывает в приватном окне, при запрете данных сайтов
        или когда закончилось место на диске.
      </p>
      <button class="btn btn-primary" type="button" @click="connectDb">Повторить</button>
    </div>
    <LoginView v-else-if="signedIn === false" />
    <p v-else-if="!signedIn || receiving" class="loading" role="status">{{ signedIn ? 'Загружаю записи…' : 'Открываю базу…' }}</p>
    <AppShell v-else />
    <ToastHost />
  </TooltipProvider>
</template>

<style scoped>
.failure {
  display: grid;
  justify-items: start;
  gap: var(--s3);
  max-width: 480px;
  padding: var(--s6) var(--s5);
}

.failure h1 {
  font-size: var(--text-lg);
}

.failure p,
.loading {
  color: var(--text-2);
}

/* Появляется с задержкой: обычно всё открывается быстрее, чем успеваешь заметить. */
.loading {
  padding: var(--s5);
  animation: fade 0.2s 0.4s backwards;
}
</style>
