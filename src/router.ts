import { createRouter, createWebHashHistory } from 'vue-router'
import { NOTE_VIEWS } from './lib/note-query'
import { prefs } from './lib/prefs'
import { TASK_VIEWS } from './lib/task-query'
import HomeView from './views/HomeView.vue'
import TasksView from './views/TasksView.vue'
import ProjectsView from './views/ProjectsView.vue'

// Адреса после # не требуют настройки сервера: GitHub Pages отдаёт только index.html.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: HomeView, meta: { title: 'Главная' } },
    { path: '/tasks', redirect: () => `/tasks/${prefs.tasks.view}` },
    {
      path: `/tasks/:view(${Object.keys(TASK_VIEWS).join('|')})`,
      component: TasksView,
      props: (to) => ({ view: to.params.view }),
      meta: { title: 'Задачи' },
    },
    { path: '/notes', redirect: () => `/notes/${prefs.notes.view}` },
    {
      path: `/notes/:view(${Object.keys(NOTE_VIEWS).join('|')})`,
      component: () => import('./views/NotesView.vue'),
      props: (to) => ({ view: to.params.view }),
      meta: { title: 'Заметки' },
    },
    { path: '/vault', component: () => import('./views/VaultView.vue'), meta: { title: 'Доступы' } },
    { path: '/projects', component: ProjectsView, meta: { title: 'Проекты' } },
    { path: '/projects/:id', component: () => import('./views/ProjectView.vue'), props: true },
    { path: '/settings', component: () => import('./views/SettingsView.vue'), meta: { title: 'Настройки' } },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})

router.afterEach((to) => {
  if (to.meta.title) document.title = `${to.meta.title} – Jarom`
})
