import Dexie, { type EntityTable } from 'dexie'
import type { Project } from './types'

export class JaromDb extends Dexie {
  projects!: EntityTable<Project, 'id'>

  constructor() {
    super('jarom')
    // Новые поля и таблицы добавляются через version(2), version(3)…; старые версии не меняются.
    this.version(1).stores({ projects: 'id, &key, createdAt' })
  }
}

export const db = new JaromDb()
