import Dexie, { type EntityTable } from 'dexie'
import type { Counter, Note, Project, Secret, SyncLink, SyncedRow, Task, Vault } from './types'

export class JaromDb extends Dexie {
  projects!: EntityTable<Project, 'id'>
  tasks!: EntityTable<Task, 'id'>
  notes!: EntityTable<Note, 'id'>
  counters!: EntityTable<Counter, 'id'>
  vaults!: EntityTable<Vault, 'id'>
  secrets!: EntityTable<Secret, 'id'>
  sync!: EntityTable<SyncLink, 'id'>
  synced!: EntityTable<SyncedRow, 'key'>

  constructor() {
    super('jarom')
    // Новые поля и таблицы добавляются через следующую version(); старые версии не меняются.
    this.version(1).stores({ projects: 'id, &key, createdAt' })
    this.version(2).stores({ tasks: 'id, projectId, parentId', counters: 'id' })
    this.version(3).stores({ notes: 'id, projectId' })
    this.version(4).stores({ sync: 'id', synced: 'key' })
    this.version(5).stores({ vaults: 'id', secrets: 'id, projectId' })
  }
}

export const db = new JaromDb()
