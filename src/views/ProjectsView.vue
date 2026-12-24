<script setup lang="ts">
import { Ellipsis, GitBranch, Plus } from '@lucide/vue'
import { ENVIRONMENTS, type Environment, type Project } from '@/db/types'
import { projects } from '@/db/projects'
import { projectMenu } from '@/lib/project-actions'
import { editProject } from '@/lib/ui'
import { shortUrl } from '@/lib/url'
import ActionMenu from '@/components/ActionMenu.vue'
import EnvTag from '@/components/EnvTag.vue'
import PageHeader from '@/components/PageHeader.vue'
import ProjectMark from '@/components/ProjectMark.vue'
import Tip from '@/components/Tip.vue'

const envNames = Object.keys(ENVIRONMENTS) as Environment[]
const envsOf = (project: Project) => envNames.filter((env) => project.envs[env])

function moveFocus(event: KeyboardEvent) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!step) return
  const links = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-row]')]
  const row = (event.target as HTMLElement).closest('li')
  const index = links.findIndex((link) => row?.contains(link))
  links[Math.min(Math.max(index + step, 0), links.length - 1)]?.focus()
  event.preventDefault()
}
</script>

<template>
  <PageHeader title="Проекты">
    <Tip text="Новый проект" combo="Alt+KeyP">
      <button class="btn" type="button" @click="editProject(null)"><Plus class="icon" />Новый проект</button>
    </Tip>
  </PageHeader>

  <div v-if="projects && !projects.length" class="empty">
    <h2>Заведите первый проект</h2>
    <p>В нём соберутся репозиторий и адреса окружений. Достаточно одного названия, остальное можно добавить позже.</p>
    <button class="btn btn-primary" type="button" @click="editProject(null)"><Plus class="icon" />Создать проект</button>
  </div>

  <ul v-else-if="projects" class="list" @keydown="moveFocus">
    <ActionMenu v-for="project in projects" :key="project.id" kind="context" :entries="projectMenu(project)">
      <li class="row" :style="{ '--spine': `var(--c-${project.color})` }">
        <ProjectMark :project="project" />
        <RouterLink class="name" data-row :to="`/projects/${project.id}`">{{ project.name }}</RouterLink>
        <span class="key">{{ project.key }}</span>
        <span class="description">{{ project.description }}</span>
        <span class="links">
          <a
            v-for="env in envsOf(project)"
            :key="env"
            class="env-link"
            :href="project.envs[env]"
            target="_blank"
            rel="noopener noreferrer"
            :title="shortUrl(project.envs[env]!)"
            :aria-label="`Открыть ${ENVIRONMENTS[env]} проекта ${project.name}`"
          ><EnvTag :env="env" /></a>
        </span>
        <Tip v-if="project.repoUrl" :text="shortUrl(project.repoUrl)">
          <a class="icon-btn" :href="project.repoUrl" target="_blank" rel="noopener noreferrer" :aria-label="`Репозиторий проекта ${project.name}`">
            <GitBranch class="icon" />
          </a>
        </Tip>
        <ActionMenu kind="dropdown" :entries="projectMenu(project)">
          <button class="icon-btn" type="button" :aria-label="`Действия с проектом ${project.name}`"><Ellipsis class="icon" /></button>
        </ActionMenu>
      </li>
    </ActionMenu>
  </ul>
</template>

<style scoped>
.empty {
  display: grid;
  justify-items: start;
  gap: var(--s2);
  max-width: 460px;
  padding: var(--s6) var(--s5);
}

.empty h2 {
  font-size: var(--text-lg);
  font-weight: 600;
}

.empty p {
  margin-bottom: var(--s2);
  color: var(--text-2);
}

.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 0 var(--s4) 0 var(--s5);
  border-bottom: 1px solid var(--line);
}

/* Корешок: цвет проекта слева у каждой записи. */
.row::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--spine);
}

.row:hover,
.row[data-state='open'] {
  background: var(--hover);
}

.name {
  flex: none;
  max-width: 40%;
  overflow: hidden;
  color: var(--text);
  font-weight: 500;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Ссылка с названием растянута на всю строку. */
.name::after {
  content: '';
  position: absolute;
  inset: 0;
}

.name:focus-visible {
  outline: none;
}

.name:focus-visible::after {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.key {
  flex: none;
  color: var(--text-2);
  font-size: var(--text-xs);
}

.description {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--text-2);
  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.links {
  display: flex;
  gap: var(--s1);
}

.env-link,
.row .icon-btn {
  position: relative;
  z-index: 1;
}

.env-link {
  border-radius: var(--r-sm);
  text-decoration: none;
}

.env-link:hover {
  filter: brightness(1.2);
}

[data-theme='light'] .env-link:hover {
  filter: brightness(0.92);
}

@media (max-width: 760px) {
  .row {
    padding: 0 var(--s2) 0 var(--s4);
  }

  .links,
  .description {
    display: none;
  }

  .name {
    max-width: none;
    flex: 0 1 auto;
  }

  .key {
    margin-right: auto;
  }
}
</style>
