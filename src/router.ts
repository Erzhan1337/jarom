import { createRouter, createWebHashHistory } from 'vue-router'
import ProjectsView from './views/ProjectsView.vue'

// Адреса после # не требуют настройки сервера: GitHub Pages отдаёт только index.html.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/projects', component: ProjectsView, meta: { title: 'Проекты' } },
    { path: '/projects/:id', component: () => import('./views/ProjectView.vue'), props: true },
    { path: '/settings', component: () => import('./views/SettingsView.vue'), meta: { title: 'Настройки' } },
    { path: '/:rest(.*)*', redirect: '/projects' },
  ],
})

router.afterEach((to) => {
  if (to.meta.title) document.title = `${to.meta.title} – Jarom`
})
