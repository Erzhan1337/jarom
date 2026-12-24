import { Copy, ExternalLink, GitBranch, Pencil, SquareArrowOutUpRight, Trash2 } from '@lucide/vue'
import { ENVIRONMENTS, type Environment, type Project } from '@/db/types'
import { deleteProject, restoreProject } from '@/db/projects'
import type { MenuEntry } from './menu'
import { attempt, copyText, toast } from './toast'
import { editProject } from './ui'
import { router } from '@/router'

export function openUrl(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function removeProject(project: Project) {
  const deleted = await attempt(() => deleteProject(project), 'Не удалось удалить проект')
  if (!deleted) return
  if (router.currentRoute.value.params.id === project.id) void router.push('/projects')
  toast(`Проект «${project.name}» удалён${deleted.tasks.length || deleted.noteIds.length || deleted.secretIds.length ? ', его записи остались без проекта' : ''}`, {
    action: {
      label: 'Вернуть',
      run: () => void attempt(() => restoreProject(deleted), 'Не удалось вернуть проект'),
    },
  })
}

export function projectMenu(project: Project): MenuEntry[] {
  const envs = (Object.keys(ENVIRONMENTS) as Environment[]).filter((env) => project.envs[env])
  const entries: MenuEntry[] = [
    { label: 'Страница проекта', icon: SquareArrowOutUpRight, run: () => void router.push(`/projects/${project.id}`) },
    { label: 'Изменить', icon: Pencil, run: () => editProject(project.id) },
  ]
  if (project.repoUrl) {
    entries.push(
      'separator',
      { label: 'Открыть репозиторий', icon: GitBranch, run: () => openUrl(project.repoUrl) },
      { label: 'Скопировать адрес репозитория', icon: Copy, run: () => void copyText(project.repoUrl) },
    )
  }
  if (envs.length) {
    entries.push('separator')
    for (const env of envs) {
      entries.push({ label: `Открыть ${ENVIRONMENTS[env]}`, icon: ExternalLink, run: () => openUrl(project.envs[env]!) })
    }
  }
  entries.push('separator', { label: 'Удалить', icon: Trash2, danger: true, run: () => void removeProject(project) })
  return entries
}
