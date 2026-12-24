import { computed, ref, watch } from 'vue'
import { db } from '@/db'
import { liveList } from '@/db/live'
import { notes } from '@/db/notes'
import { projects } from '@/db/projects'
import { tasks } from '@/db/tasks'
import { applyChanges, findChanges, markAccepted, markSent, resetSync, saveLink, wipe } from '@/db/sync'
import { secrets, vaults } from '@/db/vault'
import { toBase64 } from '@/lib/base64'
import { confirmAction } from '@/lib/confirm'
import { openNote } from '@/lib/note-actions'
import { noteTitle } from '@/lib/note-text'
import { forgetPrefs } from '@/lib/prefs'
import { forgetUnsaved } from '@/lib/rescue'
import { importKey } from '@/lib/seal'
import { toast } from '@/lib/toast'
import { router } from '@/router'
import { SyncError, checkToken, claim, pull, push, type Access, type Change, type Problem } from './api'

const links = liveList(() => db.sync.toArray())
/** Есть, пока в этом браузере выполнен вход. */
export const link = computed(() => links.value?.[0])
export const syncing = ref(false)
export const problem = ref<Problem>()

export const SERVER = import.meta.env.VITE_SYNC_URL

/** undefined, пока база не ответила. Если сервер перестал принимать пропуск, нужно войти заново. */
export const signedIn = computed(() => (links.value ? !!link.value && problem.value !== 'auth' : undefined))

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
  const { copies, secrets: doubled } = await applyChanges(pulled)
  if (doubled) toast('Доступ изменили в двух местах, сохранены обе версии', { kind: 'info', action: { label: 'Открыть', run: () => void router.push('/vault') } })
  for (const copy of copies) {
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
  watch([projects, tasks, notes, vaults, secrets], sendSoon)
  // Вход читается из базы не сразу.
  watch(() => link.value?.token, (token, before) => {
    if (token) void syncNow()
    // Вышли, возможно, в другой вкладке: перезагрузка убирает записи и из памяти.
    else if (before) location.reload()
  })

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

async function accessFor(password: string, salt: string): Promise<Access> {
  const { KDF, deriveBytes } = await import('@/lib/argon2')
  const bytes = await deriveBytes(password, salt, KDF, 64)
  return { url: SERVER, key: await importKey(bytes.slice(0, 32)), token: toBase64(bytes.slice(32)) }
}

/** Первый вход задаёт пароль. false: его успели задать раньше. */
export async function signUp(password: string): Promise<boolean> {
  const salt = toBase64(crypto.getRandomValues(new Uint8Array(16)))
  const access = await accessFor(password, salt)
  if (!(await claim(SERVER, salt, access.token))) return false
  await saveLink(access)
  problem.value = undefined
  return true
}

export async function signIn(password: string, salt: string) {
  const access = await accessFor(password, salt)
  await checkToken(access)
  await saveLink(access)
  problem.value = undefined
}

/** Отправляет последние правки и убирает записи из этого браузера. На сервере они остаются. */
export async function signOut() {
  await syncNow()
  const unsent = (await findChanges()).filter(({ key }) => !key.startsWith('counters:')).length
  if (unsent) {
    const yes = await confirmAction({
      title: 'Выйти и потерять правки?',
      text: `Не отправлено на сервер записей: ${unsent}. После выхода вернуть их будет нельзя. Дождитесь связи или скачайте резервную копию.`,
      action: 'Выйти без них',
    })
    if (!yes) return
  }
  forgetPrefs()
  forgetUnsaved()
  await router.replace('/')
  // Ждём идущий обмен: иначе полученное им осталось бы в браузере после выхода.
  await navigator.locks.request('jarom-sync', wipe)
}
