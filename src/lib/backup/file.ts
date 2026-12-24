import { KDF, deriveBytes } from '@/lib/argon2'
import { fromBase64, toBase64 } from '@/lib/base64'
import { BackupError, cleanData, type BackupData } from './data'

const APP = 'jarom'
const FORMAT = 1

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

async function deriveKey(password: string, { salt, ...params }: Pick<Encryption, 'salt' | 'memory' | 'iterations' | 'parallelism'>) {
  return crypto.subtle.importKey('raw', await deriveBytes(password, salt, params, 32), 'AES-GCM', false, ['encrypt', 'decrypt'])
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
