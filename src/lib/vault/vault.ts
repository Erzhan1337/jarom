import { computed, shallowRef, watch } from 'vue'
import { addVault, createSecret, moveSecrets, secrets, setLock, updateSecret, vaults } from '@/db/vault'
import type { Environment, Secret } from '@/db/types'
import { prefs } from '@/lib/prefs'
import { seal, unseal } from '@/lib/seal'
import { changeLock, newLock, openLock } from './lock'

export interface SecretField {
  id: string
  label: string
  value: string
}

/** Всё это хранится только зашифрованным. */
export interface SecretContent {
  title: string
  url: string
  login: string
  email: string
  password: string
  fields: SecretField[]
  comment: string
}

/** То, что нужно списку. Паролей, дополнительных полей и комментария здесь нет: они расшифровываются по запросу. */
export interface SecretCard extends Pick<SecretContent, 'title' | 'url' | 'login' | 'email'> {
  id: string
  projectId: string | null
  env: Environment | null
  conflict: boolean
  hasPassword: boolean
  updatedAt: number
}

/** Ключи открытых хранилищ. Живут только в памяти этой вкладки, прочитать их нельзя. */
const keys = shallowRef<ReadonlyMap<string, CryptoKey>>(new Map())
export const unlocked = computed(() => keys.value.size > 0)
export const cards = shallowRef<SecretCard[]>()
/** Записи, которые не расшифровались или чьё хранилище удалили. */
export const broken = shallowRef<string[]>([])
/** Записи хранилища с другим мастер-паролем. */
export const foreign = computed(() => {
  const closed = new Set((vaults.value ?? []).filter((v) => !keys.value.has(v.id)).map((v) => v.id))
  return (secrets.value ?? []).filter((s) => closed.has(s.vaultId)).length
})

const context = (vaultId: string) => `jarom-vault:1:${vaultId}`
/** Новые записи шифруются ключом самого старого из открытых хранилищ. */
const home = () => vaults.value?.find((v) => keys.value.has(v.id))

const openRow = async (row: Secret, key: CryptoKey): Promise<SecretContent> => JSON.parse(await unseal(key, context(row.vaultId), row.data))

let turn = 0
async function refresh() {
  const mine = ++turn
  if (!unlocked.value || !secrets.value || !vaults.value) return
  const known = new Set(vaults.value.map((v) => v.id))
  const list: SecretCard[] = []
  const lost: string[] = []
  await Promise.all(
    secrets.value.map(async (row) => {
      const key = keys.value.get(row.vaultId)
      if (!key) {
        if (!known.has(row.vaultId)) lost.push(row.id)
        return
      }
      try {
        const { title, url, login, email, password } = await openRow(row, key)
        list.push({ id: row.id, projectId: row.projectId, env: row.env, conflict: row.conflict, updatedAt: row.updatedAt, title, url, login, email, hasPassword: !!password })
      } catch {
        lost.push(row.id)
      }
    }),
  )
  // Пока расшифровывали, хранилище могли закрыть.
  if (mine !== turn) return
  cards.value = list.sort((a, b) => a.title.localeCompare(b.title, 'ru') || a.login.localeCompare(b.login) || (a.id < b.id ? -1 : 1))
  broken.value = lost
}
watch([secrets, vaults, keys], () => {
  // Хранилище удалили на другом устройстве или заменили копией.
  const left = [...keys.value].filter(([id]) => vaults.value?.some((v) => v.id === id))
  if (vaults.value && left.length < keys.value.size) {
    if (left.length) keys.value = new Map(left)
    else lockVault()
  } else void refresh()
})

export async function createVault(password: string) {
  const id = crypto.randomUUID()
  const { lock, key } = await newLock(id, password)
  await addVault(id, lock)
  opened([[id, key]])
}

function opened(more: [string, CryptoKey][]) {
  activeAt = Date.now()
  keys.value = new Map([...keys.value, ...more])
}

/** false: пароль не подошёл ни к одному закрытому хранилищу. */
export async function unlockVault(password: string): Promise<boolean> {
  const found: [string, CryptoKey][] = []
  for (const vault of (vaults.value ?? []).filter((v) => !keys.value.has(v.id))) {
    const key = await openLock(vault.id, vault.lock, password)
    if (key) found.push([vault.id, key])
  }
  if (!found.length) return false
  opened(found)
  if (keys.value.size > 1) await unite()
  return true
}

/** Открыто несколько хранилищ: собирает все записи в самое старое, чтобы мастер-пароль остался один. */
async function unite() {
  const target = home()
  const key = target && keys.value.get(target.id)
  if (!key) return
  for (const [id, old] of keys.value) {
    if (id === target.id) continue
    const moved = []
    for (const row of (secrets.value ?? []).filter((s) => s.vaultId === id)) {
      const text = await unseal(old, context(id), row.data).catch(() => undefined)
      if (text !== undefined) moved.push({ id: row.id, before: row.data, data: await seal(key, context(target.id), text) })
    }
    await moveSecrets(id, target.id, moved)
  }
}

/** false: прежний пароль не подошёл. */
export async function changePassword(password: string, next: string): Promise<boolean> {
  const vault = home()
  if (!vault) throw new Error('Хранилище закрыто')
  const lock = await changeLock(vault.id, vault.lock, password, next)
  if (lock) await setLock(vault.id, lock)
  return !!lock
}

export interface OpenedSecret {
  content: SecretContent
  row: Secret
}

export async function readSecret(id: string): Promise<OpenedSecret> {
  const row = secrets.value?.find((s) => s.id === id)
  const key = row && keys.value.get(row.vaultId)
  if (!key) throw new Error('Запись закрыта')
  return { content: await openRow(row, key), row }
}

export async function saveSecret(content: SecretContent, place: Pick<Secret, 'projectId' | 'env'>, old?: { id: string; before: string }): Promise<string> {
  const vault = home()
  const key = vault && keys.value.get(vault.id)
  if (!key) throw new Error('Хранилище закрыто')
  const input = { ...place, vaultId: vault.id, data: await seal(key, context(vault.id), JSON.stringify(content)) }
  if (!old) return createSecret(input)
  await updateSecret(old.id, input, old.before)
  return old.id
}

/** Незаконченная правка тоже держится в памяти только зашифрованной. */
export async function sealDraft(draft: unknown): Promise<() => Promise<unknown>> {
  const vault = home()
  const key = vault && keys.value.get(vault.id)
  if (!key) throw new Error('Хранилище закрыто')
  const data = await seal(key, context(vault.id), JSON.stringify(draft))
  return async () => {
    const now = keys.value.get(vault.id)
    if (!now) throw new Error('Хранилище закрыто')
    return JSON.parse(await unseal(now, context(vault.id), data))
  }
}

const beforeLock = new Set<() => void>()
/** Вызывается перед закрытием, пока ключ ещё есть. */
export function onLock(run: () => void) {
  beforeLock.add(run)
  return () => void beforeLock.delete(run)
}

export function lockVault() {
  if (!unlocked.value) return
  for (const run of beforeLock) run()
  turn++
  keys.value = new Map()
  cards.value = undefined
  broken.value = []
}

const channel = new BroadcastChannel('jarom-vault')
channel.onmessage = lockVault

/** По кнопке закрывается во всех вкладках. По бездействию каждая вкладка закрывается сама. */
export function lockEverywhere() {
  lockVault()
  channel.postMessage('lock')
}

let activeAt = Date.now()

export function watchIdle() {
  const check = () => {
    if (Date.now() - activeAt >= prefs.vaultMinutes * 60_000) lockVault()
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    // Сначала проверка: после сна компьютера первое нажатие не должно продлить открытое хранилище.
    window.addEventListener(type, () => (check(), (activeAt = Date.now())), { passive: true, capture: true })
  }
  document.addEventListener('visibilitychange', check)
  window.addEventListener('focus', check)
  setInterval(check, 5000)
}
