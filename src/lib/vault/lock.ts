import type { VaultLock } from '@/db/types'
import { fromBase64, toBase64 } from '@/lib/base64'
import { importKey, seal, unseal } from '@/lib/seal'

const keyContext = (vaultId: string) => `jarom-vault:1:${vaultId}:key`

async function passwordKey(password: string, { salt, memory, iterations, parallelism }: Omit<VaultLock, 'key'>) {
  const { deriveBytes } = await import('@/lib/argon2')
  return importKey(await deriveBytes(password, salt, { memory, iterations, parallelism }, 32))
}

/** Записи шифрует случайный ключ, а мастер-пароль закрывает только его. Поэтому смена пароля не трогает записи. */
async function closeKey(vaultId: string, password: string, rawKey: string): Promise<VaultLock> {
  const { KDF } = await import('@/lib/argon2')
  const params = { salt: toBase64(crypto.getRandomValues(new Uint8Array(16))), ...KDF }
  return { ...params, key: await seal(await passwordKey(password, params), keyContext(vaultId), rawKey) }
}

/** undefined: пароль не подошёл. */
async function openKey(vaultId: string, lock: VaultLock, password: string): Promise<string | undefined> {
  const key = await passwordKey(password, lock)
  return unseal(key, keyContext(vaultId), lock.key).catch(() => undefined)
}

export async function newLock(vaultId: string, password: string): Promise<{ lock: VaultLock; key: CryptoKey }> {
  const raw = crypto.getRandomValues(new Uint8Array(32))
  return { lock: await closeKey(vaultId, password, toBase64(raw)), key: await importKey(raw) }
}

export async function openLock(vaultId: string, lock: VaultLock, password: string): Promise<CryptoKey | undefined> {
  const raw = await openKey(vaultId, lock, password)
  return raw === undefined ? undefined : importKey(fromBase64(raw))
}

/** undefined: прежний пароль не подошёл. */
export async function changeLock(vaultId: string, lock: VaultLock, password: string, next: string): Promise<VaultLock | undefined> {
  const raw = await openKey(vaultId, lock, password)
  return raw === undefined ? undefined : closeKey(vaultId, next, raw)
}
