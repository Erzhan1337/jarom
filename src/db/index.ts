import Dexie, { type EntityTable } from 'dexie'
import type { Counter, Project, Task } from './types'

export class JaromDb extends Dexie {
  projects!: EntityTable<Project, 'id'>
  tasks!: EntityTable<Task, 'id'>
  counters!: EntityTable<Counter, 'id'>

  constructor() {
    super('jarom')
    // Новые поля и таблицы добавляются через следующую version(); старые версии не меняются.
    this.version(1).stores({ projects: 'id, &key, createdAt' })
    this.version(2).stores({ tasks: 'id, projectId, parentId', counters: 'id' })
  }
}

export const db = new JaromDb()
