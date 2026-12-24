<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TooltipProvider } from 'reka-ui'
import { connectProjects, dbError, projects } from '@/db/projects'
import { useHotkeys } from '@/lib/hotkeys'
import { prefs } from '@/lib/prefs'
import { editProject, ui } from '@/lib/ui'
import { sections } from '@/sections'
import AppSidebar from '@/components/AppSidebar.vue'
import HotkeysDialog from '@/components/HotkeysDialog.vue'
import ProjectEditor from '@/components/ProjectEditor.vue'
import ToastHost from '@/components/ToastHost.vue'

const route = useRoute()
const router = useRouter()
const main = ref<HTMLElement>()

useHotkeys([
  ...sections.map((section, i) => ({
    combo: `Alt+Digit${i + 1}`,
    label: section.label,
    group: 'Переходы',
    run: () => void router.push(section.path),
  })),
  { combo: 'Alt+KeyP', label: 'Новый проект', group: 'Создать', run: () => editProject(null) },
  {
    combo: 'Ctrl+KeyB',
    label: 'Свернуть или развернуть панель',
    group: 'Вид',
    run: () => (prefs.sidebarCollapsed = !prefs.sidebarCollapsed),
  },
  { combo: '?', label: 'Список клавиш', group: 'Вид', run: () => (ui.hotkeysOpen = true) },
])

watch(
  () => route.fullPath,
  () => {
    ui.mobileNavOpen = false
    main.value?.scrollTo(0, 0)
  },
)

function closeMobileNav() {
  ui.mobileNavOpen = false
}
</script>

<template>
  <TooltipProvider :delay-duration="450" :skip-delay-duration="200">
    <div class="app" @keydown.esc="closeMobileNav">
      <AppSidebar />
      <main ref="main">
        <div v-if="dbError" class="failure" role="alert">
          <h1>Не удалось открыть локальную базу</h1>
          <p>
            Браузер не дал доступ к хранилищу сайта. Так бывает в приватном окне, при запрете данных сайтов
            или когда закончилось место на диске.
          </p>
          <button class="btn btn-primary" type="button" @click="connectProjects">Повторить</button>
        </div>
        <p v-else-if="!projects" class="loading" role="status">Открываю базу…</p>
        <RouterView v-else />
      </main>
    </div>
    <ProjectEditor />
    <HotkeysDialog />
    <ToastHost />
  </TooltipProvider>
</template>

<style scoped>
.app {
  display: flex;
  height: 100%;
}

main {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
}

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

/* Появляется с задержкой: обычно база открывается быстрее, чем успеваешь заметить. */
.loading {
  padding: var(--s5);
  animation: fade 0.2s 0.4s backwards;
}
</style>
