export const PROJECT_COLORS = {
  blue: 'Синий',
  teal: 'Бирюзовый',
  green: 'Зелёный',
  yellow: 'Жёлтый',
  orange: 'Оранжевый',
  pink: 'Розовый',
  purple: 'Фиолетовый',
  slate: 'Серый',
} as const
export type ProjectColor = keyof typeof PROJECT_COLORS

export const ENVIRONMENTS = {
  local: 'Local',
  development: 'Development',
  staging: 'Staging',
  production: 'Production',
} as const
export type Environment = keyof typeof ENVIRONMENTS

export interface Project {
  id: string
  name: string
  /** Префикс идентификаторов задач: API даёт API-1, API-2. */
  key: string
  description: string
  color: ProjectColor
  icon: string
  repoUrl: string
  envs: Partial<Record<Environment, string>>
  createdAt: number
  updatedAt: number
}

export type ProjectInput = Omit<Project, 'id' | 'createdAt' | 'updatedAt'>
