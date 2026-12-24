import { computed, watch } from 'vue'
import { projectById, projects } from '@/db/projects'
import { prefs } from './prefs'

export const scopeProject = computed(() => (prefs.scope ? projectById.value.get(prefs.scope) : undefined))

// Проект удалили: показываем всё, а не пустой раздел.
watch(projects, () => {
  if (projects.value && prefs.scope && !scopeProject.value) prefs.scope = null
})
