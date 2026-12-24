<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Cloud, CloudOff, Keyboard, Layers, PanelLeft, Plus, Search, SquarePen } from '@lucide/vue'
import { sections } from '@/sections'
import { projects } from '@/db/projects'
import { prefs } from '@/lib/prefs'
import { projectMenu } from '@/lib/project-actions'
import { link, problem } from '@/lib/sync/engine'
import { editProject, ui } from '@/lib/ui'
import ActionMenu from './ActionMenu.vue'
import ProjectMark from './ProjectMark.vue'
import Tip from './Tip.vue'

const route = useRoute()
const router = useRouter()
const isCurrent = (path: string) => route.path === path || (path !== '/projects' && route.path.startsWith(`${path}/`))

/** Переключает проект. В разделе с записями остаёмся в нём, иначе открываем страницу проекта. */
function select(id: string | null) {
  prefs.scope = id
  ui.mobileNavOpen = false
  if (/^\/$|^\/(tasks|notes)\//.test(route.path)) return
  void router.push(id ? `/projects/${id}` : '/projects')
}

function openQuick(name: 'paletteOpen' | 'captureOpen') {
  ui.mobileNavOpen = false
  ui[name] = true
}

// Без связи всё сохраняется и отправится само, а с этими ошибками нужно разбираться.
const stopped = computed(() => problem.value === 'auth' || problem.value === 'key')
const syncText = computed(() => (stopped.value ? 'Синхронизация стоит' : problem.value ? 'Нет связи с сервером' : 'Синхронизировано'))

// На узком экране панель выезжает поверх и всегда показывает подписи.
const collapsed = computed(() => prefs.sidebarCollapsed && !ui.mobileNavOpen)
</script>

<template>
  <div v-if="ui.mobileNavOpen" class="scrim mobile-scrim" @click="ui.mobileNavOpen = false" />
  <aside class="sidebar" :class="{ collapsed, open: ui.mobileNavOpen }">
    <div class="top">
      <span class="brand">Jarom</span>
      <Tip :text="collapsed ? 'Развернуть панель' : 'Свернуть панель'" combo="Ctrl+KeyB" side="right">
        <button
          class="icon-btn toggle"
          type="button"
          :aria-label="collapsed ? 'Развернуть панель' : 'Свернуть панель'"
          :aria-expanded="!collapsed"
          @click="prefs.sidebarCollapsed = !prefs.sidebarCollapsed"
        >
          <PanelLeft class="icon" />
        </button>
      </Tip>
    </div>

    <div class="quick">
      <Tip text="Поиск и команды" combo="Ctrl+KeyK" side="right">
        <button class="item" type="button" aria-label="Поиск" @click="openQuick('paletteOpen')">
          <Search class="icon" /><span class="label">Поиск</span>
        </button>
      </Tip>
      <Tip text="Быстрое добавление" combo="Ctrl+Shift+Space" side="right">
        <button class="item" type="button" aria-label="Добавить" @click="openQuick('captureOpen')">
          <SquarePen class="icon" /><span class="label">Добавить</span>
        </button>
      </Tip>
    </div>

    <nav aria-label="Разделы">
      <Tip
        v-for="section in sections"
        :key="section.path"
        :text="section.label"
        :combo="`Alt+Digit${section.digit}`"
        side="right"
      >
        <RouterLink
          class="item"
          :to="section.path"
          :class="{ current: isCurrent(section.path) }"
          :aria-current="isCurrent(section.path) ? 'page' : undefined"
          :aria-label="section.label"
        >
          <component :is="section.icon" class="icon" /><span class="label">{{ section.label }}</span>
        </RouterLink>
      </Tip>
    </nav>

    <nav class="projects" aria-label="Мои проекты">
      <div class="group">
        <h2 class="label">Мои проекты</h2>
        <Tip text="Новый проект" combo="Alt+KeyP" side="right">
          <button class="icon-btn" type="button" aria-label="Новый проект" @click="editProject(null)">
            <Plus class="icon" />
          </button>
        </Tip>
      </div>
      <Tip v-if="projects?.length" text="Записи всех проектов" combo="Alt+Digit0" side="right">
        <button class="item project" type="button" :class="{ current: !prefs.scope }" :aria-pressed="!prefs.scope" aria-label="Все проекты" @click="select(null)">
          <Layers class="icon" /><span class="label">Все проекты</span>
        </button>
      </Tip>
      <ActionMenu v-for="project in projects" :key="project.id" kind="context" :entries="projectMenu(project)">
        <button
          class="item project"
          type="button"
          :title="project.name"
          :style="{ '--spine': `var(--c-${project.color})` }"
          :class="{ current: prefs.scope === project.id }"
          :aria-pressed="prefs.scope === project.id"
          :aria-label="project.name"
          @click="select(project.id)"
        >
          <ProjectMark :project="project" /><span class="label">{{ project.name }}</span>
        </button>
      </ActionMenu>
    </nav>

    <div class="bottom">
      <Tip v-if="link" :text="syncText" side="right">
        <RouterLink class="item" :class="{ problem: stopped }" to="/settings" :aria-label="syncText">
          <component :is="problem ? CloudOff : Cloud" class="icon" /><span class="label">{{ syncText }}</span>
        </RouterLink>
      </Tip>
      <Tip text="Горячие клавиши" combo="?" side="right">
        <button class="item" type="button" aria-label="Горячие клавиши" @click="ui.hotkeysOpen = true">
          <Keyboard class="icon" /><span class="label">Горячие клавиши</span>
        </button>
      </Tip>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  gap: var(--s4);
  width: 228px;
  flex: none;
  padding: 0 var(--s2) var(--s2);
  border-right: 1px solid var(--line);
  background: var(--bg-side);
  overflow: hidden;
  transition: width 0.18s var(--ease);
}

.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  height: var(--topbar);
  padding-left: 9px;
}

.brand {
  font-weight: 700;
  letter-spacing: -0.01em;
}

nav,
.quick {
  display: grid;
  gap: 1px;
}

.projects {
  flex: 1;
  align-content: start;
  min-height: 0;
  overflow-y: auto;
}

.group {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 9px;
}

h2 {
  color: var(--text-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

.item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 30px;
  padding: 0 9px;
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--text-2);
  font-size: var(--text-sm);
  font-weight: 500;
  text-align: left;
  text-decoration: none;
}

.item:focus-visible {
  outline-offset: -2px;
}

.item:hover {
  background: var(--hover);
  color: var(--text);
}

.item.current {
  background: var(--active);
  color: var(--text);
}

.item.problem {
  color: var(--danger);
}

.project.current::before {
  content: '';
  position: absolute;
  inset: 5px auto 5px 0;
  width: 3px;
  background: var(--spine, var(--line-strong));
}

.item .label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.collapsed {
  width: 51px;
}

.collapsed .label,
.collapsed .brand {
  display: none;
}

.collapsed .top,
.collapsed .group {
  justify-content: center;
  padding-left: 0;
}

.mobile-scrim {
  display: none;
}

@media (max-width: 760px) {
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 45;
    width: 260px;
    visibility: hidden;
    transform: translateX(-100%);
    transition: transform 0.18s var(--ease), visibility 0.18s;
  }

  .sidebar.open {
    visibility: visible;
    transform: none;
  }

  .mobile-scrim {
    display: block;
  }

  .toggle {
    display: none;
  }

  .item {
    height: 38px;
  }
}
</style>
