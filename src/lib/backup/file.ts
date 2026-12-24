import { argon2id } from 'hash-wasm'
import { BackupError, cleanData, type BackupData } from './data'

const APP = 'jarom'
const FORMAT = 1

/** Рекомендованные OWASP значения с запасом: на обычном компьютере это доли секунды. */
const KDF = { memory: 65_536, iterations: 3, parallelism: 1 }

interface Encryption {
  kdf: 'argon2id'
  salt: string
  memory: number
  iterations: number
  parallelism: number
  cipher: 'AES-256-GCM'
  iv: string
}

export interface BackupFile {
  createdAt: number
  encryption?: Encryption
  /** Открытые записи либо зашифрованный текст в base64. */
  data: unknown
}

type Bytes = Uint8Array<ArrayBuffer>

function toBase64(bytes: Bytes): string {
  let text = ''
  // Частями: у вызова функции есть предел числа аргументов.
  for (let i = 0; i < bytes.length; i += 32_768) text += String.fromCharCode(...bytes.subarray(i, i + 32_768))
  return btoa(text)
}

function fromBase64(text: string): Bytes {
  return Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0))
}

async function deriveKey(password: string, { salt, memory, iterations, parallelism }: Pick<Encryption, 'salt' | 'memory' | 'iterations' | 'parallelism'>) {
  const raw = await argon2id({
    // Один и тот же пароль с разных клавиатур может прийти разными символами Юникода.
    password: password.normalize('NFC'),
    salt: fromBase64(salt),
    memorySize: memory,
    iterations,
    parallelism,
    hashLength: 32,
    outputType: 'binary',
  })
  return crypto.subtle.importKey('raw', raw as Bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** Открытая часть заголовка входит в подпись AES-GCM: подменить дату копии незаметно нельзя. */
const signed = (createdAt: number) => new TextEncoder().encode(`${APP}:${FORMAT}:${createdAt}`)

export async function writeBackup(data: BackupData, createdAt: number, password?: string): Promise<string> {
  if (!password) return JSON.stringify({ app: APP, format: FORMAT, createdAt, data }, null, 2)
  const salt = toBase64(crypto.getRandomValues(new Uint8Array(16)))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encryption: Encryption = { kdf: 'argon2id', salt, ...KDF, cipher: 'AES-256-GCM', iv: toBase64(iv) }
  const key = await deriveKey(password, encryption)
  const text = new TextEncoder().encode(JSON.stringify(data))
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: signed(createdAt) }, key, text)
  return JSON.stringify({ app: APP, format: FORMAT, createdAt, encryption, data: toBase64(new Uint8Array(sealed)) })
}

const inRange = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max

export function parseBackup(text: string): BackupFile {
  let file: Record<string, unknown>
  try {
    file = JSON.parse(text)
  } catch {
    throw new BackupError('Это не копия Jarom или файл скачался не полностью.')
  }
  if (file?.app !== APP) throw new BackupError('Это не копия Jarom. Выберите файл, который скачан с этого сайта.')
  if (typeof file.format !== 'number' || file.format > FORMAT) throw new BackupError('Копия сделана в более новой версии сайта. Обновите страницу и повторите.')
  const createdAt = typeof file.createdAt === 'number' ? file.createdAt : 0
  if (file.encryption === undefined) return { createdAt, data: file.data }

  const e = file.encryption as Encryption
  // Пределы нужны, чтобы испорченный файл не занял всю память.
  const known = e?.kdf === 'argon2id' && e.cipher === 'AES-256-GCM' && typeof e.salt === 'string' && typeof e.iv === 'string' && typeof file.data === 'string'
  if (!known || !inRange(e.memory, 8, 262_144) || !inRange(e.iterations, 1, 10) || !inRange(e.parallelism, 1, 4)) {
    throw new BackupError('Файл повреждён: параметры шифрования не читаются.')
  }
  return { createdAt, encryption: e, data: file.data }
}

export async function openBackup(file: BackupFile, password = ''): Promise<BackupData> {
  if (!file.encryption) return cleanData(file.data)
  let text: string
  try {
    const key = await deriveKey(password, file.encryption)
    const opened = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(file.encryption.iv), additionalData: signed(file.createdAt) },
      key,
      fromBase64(file.data as string),
    )
    text = new TextDecoder().decode(opened)
  } catch {
    throw new BackupError('Пароль не подошёл или файл повреждён.')
  }
  return cleanData(JSON.parse(text))
}
