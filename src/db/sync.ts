import type { Table } from 'dexie'
import { db } from './index'
import { repair } from './backup'
import type { BackupData } from '@/lib/backup/data'
import type { Note, SyncLink, SyncedRow, Task } from './types'
import { newVersionNote } from './notes'
import type { Change, Pulled } from '@/lib/sync/api'
import { mergeRow, stable, type Row } from '@/lib/sync/merge'

// Хранилище уходит на сервер раньше своих записей.
const KINDS = ['projects', 'tasks', 'notes', 'counters', 'vaults', 'secrets'] as const
type Kind = (typeof KINDS)[number]

const records = [db.projects, db.tasks, db.notes, db.counters, db.vaults, db.secrets]
const tableOf = (kind: Kind) => db[kind] as unknown as Table<Row, string>
const isKind = (kind: string): kind is Kind => (KINDS as readonly string[]).includes(kind)

type Rows = Record<Kind, Map<string, Row>>

async function readRows(): Promise<Rows> {
  const entries = await Promise.all(KINDS.map(async (kind) => [kind, new Map((await tableOf(kind).toArray()).map((row) => [row.id, row]))] as const))
  return Object.fromEntries(entries) as Rows
}

/** Что изменилось в этом браузере с последнего обмена. rev: версия, от которой шли правки. */
export function findChanges(): Promise<Change[]> {
  return db.transaction('r', [...records, db.synced], async () => {
    const rows = await readRows()
    const known = new Map((await db.synced.toArray()).map((row) => [row.key, row]))
    const changes: Change[] = []
    for (const kind of KINDS) {
      for (const [id, row] of rows[kind]) {
        const key = `${kind}:${id}`
        const old = known.get(key)
        known.delete(key)
        const data = stable(row)
        if (old?.data !== data) changes.push({ key, rev: old?.rev ?? 0, data })
      }
    }
    // Остались те, кого в таблицах больше нет.
    for (const old of known.values()) if (old.data !== null) changes.push({ key: old.key, rev: old.rev, data: null })
    return changes
  })
}

/** Запоминает отправляемое. Если ответ сервера потеряется, свою же правку не примем за чужую. */
export async function markSent(changes: Change[]) {
  await db.transaction('rw', db.synced, async () => {
    const old = await db.synced.bulkGet(changes.map((c) => c.key))
    await db.synced.bulkPut(changes.map((c, i) => ({ ...(old[i] ?? { key: c.key, rev: 0, data: null }), sent: c.data })))
  })
}

export async function markAccepted(changes: Change[], done: Map<string, number>, cursor: number) {
  await db.transaction('rw', db.synced, db.sync, async () => {
    if (!(await db.sync.get('main'))) return
    await db.sync.update('main', { cursor })
    await db.synced.bulkPut(changes.flatMap(({ key, data }): SyncedRow[] => (done.has(key) ? [{ key, rev: done.get(key)!, data }] : [])))
  })
}

/** Забывает, что уже отправлено. Следующий обмен сверит всё заново и ничего не удалит. */
export async function resetSync(space?: string) {
  await db.transaction('rw', db.synced, db.sync, async () => {
    await db.synced.clear()
    await db.sync.update('main', { cursor: 0, space })
  })
}

export async function saveLink(link: Omit<SyncLink, 'id' | 'cursor'>) {
  await db.transaction('rw', db.synced, db.sync, async () => {
    await db.synced.clear()
    await db.sync.put({ ...link, id: 'main', cursor: 0 })
  })
}

/** Убирает из браузера все записи вместе со входом. */
export async function wipe() {
  const tables = [...records, db.synced, db.sync]
  await db.transaction('rw', tables, async () => {
    for (const table of tables) await table.clear()
  })
}

/** Записывает чужие изменения. copies: заметки с проигравшими версиями текста, secrets: сколько доступов раздвоилось. */
export function applyChanges({ changes, rev, space }: Pulled): Promise<{ copies: Note[]; secrets: number }> {
  return db.transaction('rw', [...records, db.synced, db.sync], async () => {
    // Пока ждали ответ, синхронизацию могли отключить.
    const copies: Note[] = []
    let doubled = 0
    if (!(await db.sync.get('main'))) return { copies, secrets: doubled }
    await db.sync.update('main', { cursor: rev, space })
    if (!changes.length) return { copies, secrets: doubled }

    const rows = await readRows()
    const before = new Map<string, string>(KINDS.flatMap((kind) => [...rows[kind]].map(([id, row]) => [`${kind}:${id}`, stable(row)] as const)))
    const known = new Map((await db.synced.toArray()).map((row) => [row.key, row]))
    const updated: SyncedRow[] = []

    for (const { key, rev: theirRev, data } of changes) {
      const at = key.indexOf(':')
      const kind = key.slice(0, at)
      const id = key.slice(at + 1)
      const old = known.get(key)
      if (!isKind(kind) || (old && old.rev >= theirRev)) continue
      const next = { key, rev: theirRev, data }
      known.set(key, next)
      updated.push(next)

      const mine = before.get(key) ?? null
      const base = old?.sent !== undefined && old.sent === data ? data : (old?.data ?? null)
      if (mine === data) continue
      const theirs = data === null ? undefined : (JSON.parse(data) as Row)
      if (mine === base) {
        if (theirs) rows[kind].set(id, theirs)
        else rows[kind].delete(id)
        continue
      }
      // Здесь запись правили, а там удалили: правка важнее. Наоборот тоже, запись вернётся.
      if (!theirs) continue
      if (mine === null) {
        // Удалили здесь, а там с прошлого обмена ничего не меняли.
        if (base !== data) rows[kind].set(id, theirs)
        continue
      }
      const own = JSON.parse(mine) as Row
      if (kind === 'counters') {
        rows.counters.set(id, { id, last: Math.max(Number(own.last), Number(theirs.last)) })
        continue
      }
      const past = base === null ? undefined : (JSON.parse(base) as Row)
      const { row, lost } = mergeRow(past, own, theirs)
      rows[kind].set(id, row)
      // Внутрь зашифрованного не заглянуть, поэтому остаются обе версии: потерянный пароль не восстановить.
      if (kind === 'secrets' && past && own.data !== theirs.data && own.data !== past.data && theirs.data !== past.data) {
        const other = row.data === own.data ? theirs : own
        const copy = { ...other, id: crypto.randomUUID(), conflict: true }
        rows.secrets.set(copy.id, copy)
        doubled++
      }
      if (kind !== 'vaults' && kind !== 'secrets' && lost !== undefined) copies.push(lostVersion(kind, row, lost))
    }
    for (const copy of copies) rows.notes.set(copy.id, copy as unknown as Row)

    // Номера и префиксы могли совпасть. Порядок одинаков на всех устройствах, поэтому и решение одинаковое.
    const inOrder = (kind: Kind) =>
      [...rows[kind].values()].sort(
        (a, b) =>
          Number(!known.get(`${kind}:${a.id}`)?.data) - Number(!known.get(`${kind}:${b.id}`)?.data) ||
          Number(a.createdAt) - Number(b.createdAt) ||
          (a.id < b.id ? -1 : 1),
      )
    const fixed = repair(Object.fromEntries(KINDS.map((kind) => [kind, inOrder(kind)])) as unknown as BackupData)

    for (const kind of KINDS) {
      const table = tableOf(kind)
      const list = fixed[kind] as unknown as Row[]
      const changed = list.filter((row) => before.get(`${kind}:${row.id}`) !== stable(row))
      const left = new Set(list.map((row) => row.id))
      const gone = [...before.keys()].filter((key) => key.startsWith(`${kind}:`) && !left.has(key.slice(kind.length + 1))).map((key) => key.slice(kind.length + 1))
      // Два проекта могли обменяться префиксами, а он уникален: сначала убираем старые строки.
      await table.bulkDelete(kind === 'projects' ? [...gone, ...changed.map((row) => row.id)] : gone)
      await table.bulkPut(changed)
    }
    await db.synced.bulkPut(updated)
    return { copies, secrets: doubled }
  })
}

function lostVersion(kind: 'projects' | 'tasks' | 'notes', row: Row, text: string): Note {
  if (kind === 'notes') return newVersionNote(row as unknown as Note, text)
  const task = row as unknown as Task
  return newVersionNote(
    { title: `Описание: ${task.title}`, projectId: kind === 'tasks' ? task.projectId : row.id, category: '', tags: [], taskIds: kind === 'tasks' ? [row.id] : [] },
    text,
  )
}
