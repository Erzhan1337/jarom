<script setup lang="ts">
import { computed, watch, watchEffect } from 'vue'
import { CircleCheckBig, Copy, Ellipsis, GitBranch, KeyRound, NotebookPen, Pencil } from '@lucide/vue'
import { ENVIRONMENTS, type Environment } from '@/db/types'
import { projectById, projects } from '@/db/projects'
import { notes } from '@/db/notes'
import { tasks } from '@/db/tasks'
import { secrets } from '@/db/vault'
import { prefs } from '@/lib/prefs'
import { projectMenu } from '@/lib/project-actions'
import { copyText } from '@/lib/toast'
import { editProject } from '@/lib/ui'
import { shortUrl } from '@/lib/url'
import ActionMenu from '@/components/ActionMenu.vue'
import EnvTag from '@/components/EnvTag.vue'
import PageHeader from '@/components/PageHeader.vue'
import ProjectMark from '@/components/ProjectMark.vue'
import Tip from '@/components/Tip.vue'

const props = defineProps<{ id: string }>()
const project = computed(() => projectById.value.get(props.id))

// Открытая страница проекта заодно выбирает его: в «Задачах» сразу будут его записи.
watch(() => project.value?.id, (id) => id && (prefs.scope = id), { immediate: true })

const openTasks = computed(() => (tasks.value ?? []).filter((t) => t.projectId === props.id && !t.archivedAt && t.status !== 'done').length)

const projectNotes = computed(() => (notes.value ?? []).filter((n) => n.projectId === props.id && !n.archivedAt && !n.deletedAt).length)

const projectSecrets = computed(() => (secrets.value ?? []).filter((s) => s.projectId === props.id).length)

const links = computed(() => {
  const p = project.value
  if (!p) return []
  const envs = (Object.keys(ENVIRONMENTS) as Environment[])
    .filter((env) => p.envs[env])
    .map((env) => ({ id: env, env, label: ENVIRONMENTS[env], url: p.envs[env]! }))
  return p.repoUrl ? [{ id: 'repo', env: null, label: 'Репозиторий', url: p.repoUrl }, ...envs] : envs
})

watchEffect(() => {
  if (project.value) document.title = `${project.value.name} – Jarom`
})
</script>

<template>
  <template v-if="project">
    <PageHeader :title="project.name">
      <template #before><ProjectMark :project="project" /></template>
      <button class="btn" type="button" @click="editProject(project.id)"><Pencil class="icon" />Изменить</button>
      <ActionMenu kind="dropdown" :entries="projectMenu(project)">
        <button class="icon-btn" type="button" aria-label="Действия с проектом"><Ellipsis class="icon" /></button>
      </ActionMenu>
    </PageHeader>

    <div class="content" :style="{ '--spine': `var(--c-${project.color})` }">
      <div class="records">
        <RouterLink class="btn" to="/tasks"><CircleCheckBig class="icon" />{{ openTasks ? `Открытые задачи: ${openTasks}` : 'Задачи проекта' }}</RouterLink>
        <RouterLink class="btn" to="/notes/all"><NotebookPen class="icon" />{{ projectNotes ? `Заметки: ${projectNotes}` : 'Заметки проекта' }}</RouterLink>
        <RouterLink class="btn" to="/vault"><KeyRound class="icon" />{{ projectSecrets ? `Доступы: ${projectSecrets}` : 'Доступы проекта' }}</RouterLink>
      </div>

      <p v-if="project.description" class="description">{{ project.description }}</p>

      <ul v-if="links.length" class="links">
        <li v-for="link in links" :key="link.id">
          <span class="kind">
            <EnvTag v-if="link.env" :env="link.env" />
            <span v-else class="repo"><GitBranch class="icon" />{{ link.label }}</span>
          </span>
          <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ shortUrl(link.url) }}</a>
          <Tip text="Скопировать адрес">
            <button class="icon-btn" type="button" :aria-label="`Скопировать адрес: ${link.label}`" @click="copyText(link.url)">
              <Copy class="icon" />
            </button>
          </Tip>
        </li>
      </ul>
      <p v-else class="hint">
        Добавьте репозиторий и адреса окружений, чтобы открывать их отсюда одним нажатием.
        <button class="text-btn" type="button" @click="editProject(project.id)">Добавить адреса</button>
      </p>
    </div>
  </template>

  <template v-else-if="projects">
    <PageHeader title="Проект не найден" />
    <p class="content hint">Он удалён или создан в другом браузере. <RouterLink to="/projects">Все проекты</RouterLink></p>
  </template>
</template>

<style scoped>
.content {
  display: grid;
  gap: var(--s4);
  max-width: 760px;
  padding: var(--s5);
}

.description {
  padding-left: var(--s3);
  border-left: 3px solid var(--spine);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.records {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s2);
}

.hint {
  color: var(--text-2);
}

.links li {
  display: grid;
  grid-template-columns: 124px minmax(0, 1fr) auto;
  align-items: center;
  min-height: var(--row);
  border-bottom: 1px solid var(--line);
}

.links a {
  overflow: hidden;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.links a:hover {
  text-decoration: underline;
}

.repo {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  font-size: var(--text-sm);
}

.text-btn {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
}

.text-btn:hover {
  text-decoration: underline;
}

@media (max-width: 760px) {
  .content {
    padding: var(--s4);
  }
}
</style>
