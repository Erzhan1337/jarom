import { computed, ref, watch } from 'vue'
import { db } from '@/db'
import { liveList } from '@/db/live'
import { notes } from '@/db/notes'
import { projects } from '@/db/projects'
import { applyChanges, findChanges, markAccepted, markSent, removeLink, resetSync, saveLink } from '@/db/sync'
import { toBase64 } from '@/lib/base64'
import { openNote } from '@/lib/note-actions'
import { noteTitle } from '@/lib/note-text'
import { tasks } from '@/db/tasks'
import { toast } from '@/lib/toast'
import { SyncError, checkToken, claim, pull, push, type Access, type Change, type Problem } from './api'

const links = liveList(() => db.sync.toArray())
/** Есть, пока синхронизация подключена. */
export const link = computed(() => links.value?.[0])
export const syncing = ref(false)
export const problem = ref<Problem>()

const BATCH_ITEMS = 300
const BATCH_CHARS = 1_000_000

/** Делит изменения на части: у запроса есть предел размера. */
function batches(changes: Change[]): Change[][] {
  const result: Change[][] = []
  let size = Infinity
  for (const change of changes) {
    size += change.data?.length ?? 0
    if (size > BATCH_CHARS || result.at(-1)!.length >= BATCH_ITEMS) {
      result.push([])
      size = change.data?.length ?? 0
    }
    result.at(-1)!.push(change)
  }
  return result
}

async function fetchChanges(access: Access & { cursor: number; space?: string }) {
  let pulled = await pull(access, access.cursor)
  // Базу на сервере очистили или вернули к старому состоянию: сверяемся с начала.
  if ((access.space && pulled.space !== access.space) || pulled.rev < access.cursor) {
    await resetSync(pulled.space)
    pulled = await pull(access, 0)
  }
  for (const copy of await applyChanges(pulled)) {
    toast(`Текст изменили в двух местах. Вторая версия: «${noteTitle(copy)}»`, { kind: 'info', action: { label: 'Открыть', run: () => openNote(copy.id) } })
  }
}

/** Один обмен. Если на сервере появилось чужое, сначала забирает его, потом отправляет своё. */
async function exchange(receive: boolean) {
  for (let round = 0; round < 8; round++) {
    const access = await db.sync.get('main')
    if (!access) return
    if (receive) await fetchChanges(access)
    const changes = await findChanges()
    if (!changes.length) {
      if (receive || round) await db.sync.update('main', { syncedAt: Date.now() })
      return
    }
    receive = false
    let cursor = (await db.sync.get('main'))?.cursor ?? 0
    for (const batch of batches(changes)) {
      await markSent(batch)
      const { prev, rev, done } = await push(access, batch)
      if (prev === cursor) cursor = rev
      else receive = true
      if (done.size < batch.length) receive = true
      await markAccepted(batch, done, cursor)
      if (receive) break
    }
  }
  throw new SyncError('server')
}

let again: boolean | undefined

/** receive: false отправляет только свои изменения и не обращается к серверу, если их нет. */
export async function syncNow(receive = true): Promise<void> {
  if (!link.value) return
  if (syncing.value) {
    again = again || receive
    return
  }
  syncing.value = true
  try {
    // Вкладок может быть несколько, а обмен должен идти один.
    await navigator.locks.request('jarom-sync', () => exchange(receive))
    problem.value = undefined
  } catch (error) {
    problem.value = error instanceof SyncError ? error.problem : 'server'
    if (!(error instanceof SyncError)) console.error('Сбой синхронизации', error instanceof Error ? error.name : '')
  }
  syncing.value = false
  const next = again
  again = undefined
  if (next !== undefined && !problem.value) await syncNow(next)
}

const MINUTE = 60_000
let sendTimer: ReturnType<typeof setTimeout> | undefined
let activeAt = Date.now()

function sendSoon() {
  if (!link.value) return
  clearTimeout(sendTimer)
  sendTimer = setTimeout(sendPending, 2000)
}

function sendPending() {
  clearTimeout(sendTimer)
  sendTimer = undefined
  void syncNow(false)
}

export function startSync() {
  watch([projects, tasks, notes], sendSoon)
  // Подключение читается из базы не сразу.
  watch(() => link.value?.token, (token) => token && void syncNow())

  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => (activeAt = Date.now()), { passive: true, capture: true })
  window.addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      activeAt = Date.now()
      void syncNow()
    } else if (sendTimer) sendPending()
  })
  // Забытая открытой вкладка не должна круглосуточно будить бесплатную базу.
  setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - activeAt < 5 * MINUTE) void syncNow()
  }, MINUTE)
}

async function accessFor(url: string, password: string, salt: string): Promise<Access> {
  const { KDF, deriveBytes } = await import('@/lib/argon2')
  const bytes = await deriveBytes(password, salt, KDF, 64)
  const key = await crypto.subtle.importKey('raw', bytes.subarray(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt'])
  return { url, key, token: toBase64(bytes.slice(32)) }
}

/** Занимает пустой сервер новым паролем. false: его успели занять. */
export async function connectNew(url: string, password: string): Promise<boolean> {
  const salt = toBase64(crypto.getRandomValues(new Uint8Array(16)))
  const access = await accessFor(url, password, salt)
  if (!(await claim(url, salt, access.token))) return false
  await saveLink(access)
  return true
}

export async function connectExisting(url: string, password: string, salt: string) {
  const access = await accessFor(url, password, salt)
  await checkToken(access)
  await saveLink(access)
}

export async function disconnect() {
  await removeLink()
  problem.value = undefined
}
