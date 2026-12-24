import { fromBase64, toBase64 } from '@/lib/base64'

export type Problem = 'offline' | 'auth' | 'busy' | 'server' | 'key'

export class SyncError extends Error {
  constructor(readonly problem: Problem) {
    super(problem)
    this.name = 'SyncError'
  }
}

export interface Access {
  url: string
  /** Пропуск на сервер. Выведен из пароля, но сам пароль и ключ шифрования по нему не узнать. */
  token: string
  /** Ключ нельзя прочитать из браузера, можно только попросить им зашифровать или расшифровать. */
  key: CryptoKey
}

/** Запись как текст. data: null значит, что она удалена. */
export interface Change {
  /** Таблица и id: «notes:6f1c…». */
  key: string
  rev: number
  data: string | null
}

interface WireItem {
  kind: string
  id: string
  rev: number
  data: string | null
}

async function call(url: string, path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url + path, { ...init, signal: AbortSignal.timeout(30_000), credentials: 'omit', cache: 'no-store' })
  } catch {
    throw new SyncError('offline')
  }
  if (response.status === 429) throw new SyncError('busy')
  return response
}

async function authorized<T>(access: Pick<Access, 'url' | 'token'>, path: string, body?: string): Promise<T> {
  const response = await call(access.url, path, { method: body === undefined ? 'GET' : 'POST', body, headers: { Authorization: `Bearer ${access.token}` } })
  if (response.status === 401) throw new SyncError('auth')
  if (!response.ok) throw new SyncError('server')
  return response.json()
}

export interface ServerInfo {
  /** null: сервер ещё никем не занят. */
  salt: string | null
}

/** undefined: по этому адресу отвечает что-то другое. */
export async function readInfo(url: string): Promise<ServerInfo | undefined> {
  const response = await call(url, '/info')
  const info = await response.json().catch(() => undefined)
  if (info?.app === 'jarom') return { salt: info.salt }
  if (info?.error) throw new SyncError('server')
}

/** false: сервер успели занять раньше. */
export async function claim(url: string, salt: string, token: string): Promise<boolean> {
  const response = await call(url, '/claim', { method: 'POST', body: JSON.stringify({ salt, token }) })
  if (response.status === 409) return false
  if (!response.ok) throw new SyncError('server')
  return true
}

export const checkToken = (access: Pick<Access, 'url' | 'token'>) => authorized(access, `/changes?since=${Number.MAX_SAFE_INTEGER}`)

// Имя записи входит в подпись AES-GCM: сервер не может подставить вместо одной записи другую.
const signed = (key: string) => new TextEncoder().encode(`jarom-sync:1:${key}`)

async function seal(key: CryptoKey, name: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: signed(name) }, key, new TextEncoder().encode(text)))
  const bytes = new Uint8Array(12 + sealed.length)
  bytes.set(iv)
  bytes.set(sealed, 12)
  return toBase64(bytes)
}

async function unseal(key: CryptoKey, name: string, data: string): Promise<string> {
  try {
    const bytes = fromBase64(data)
    const opened = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: signed(name) }, key, bytes.subarray(12))
    return new TextDecoder().decode(opened)
  } catch {
    throw new SyncError('key')
  }
}

export interface Pulled {
  space: string
  rev: number
  changes: Change[]
}

/** Все изменения после since. Их нужно применять вместе: запись может ссылаться на проект со следующей страницы. */
export async function pull(access: Access, since: number): Promise<Pulled> {
  const changes: Change[] = []
  for (let from = since; ; ) {
    const page = await authorized<{ space: string; rev: number; items: WireItem[] }>(access, `/changes?since=${from}`)
    changes.push(
      ...(await Promise.all(
        page.items.map(async ({ kind, id, rev, data }) => {
          const key = `${kind}:${id}`
          return { key, rev, data: data === null ? null : await unseal(access.key, key, data) }
        }),
      )),
    )
    from = page.items.at(-1)?.rev ?? page.rev
    if (from >= page.rev) return { space: page.space, rev: page.rev, changes }
  }
}

/** prev и rev: номера последнего изменения на сервере до и после отправки. done: что сервер принял. */
export async function push(access: Access, changes: Change[]): Promise<{ prev: number; rev: number; done: Map<string, number> }> {
  const items = await Promise.all(
    changes.map(async ({ key, rev, data }) => {
      const at = key.indexOf(':')
      return { kind: key.slice(0, at), id: key.slice(at + 1), base: rev, data: data === null ? null : await seal(access.key, key, data) }
    }),
  )
  const result = await authorized<{ prev: number; rev: number; done: Omit<WireItem, 'data'>[] }>(access, '/push', JSON.stringify(items))
  return { prev: result.prev, rev: result.rev, done: new Map(result.done.map((item) => [`${item.kind}:${item.id}`, item.rev])) }
}
