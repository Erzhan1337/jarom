import { db } from './index'
import { liveList } from './live'
import type { Secret, Vault, VaultLock } from './types'

/** Первым идёт самое старое хранилище. Обычно оно одно, второе появляется из копии или с другого устройства. */
export const vaults = liveList(async () => (await db.vaults.toArray()).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)))
export const secrets = liveList(() => db.secrets.toArray())

export async function addVault(id: string, lock: VaultLock) {
  const now = Date.now()
  await db.vaults.add({ id, lock, createdAt: now, updatedAt: now })
}

export async function setLock(id: string, lock: VaultLock) {
  if (!(await db.vaults.update(id, { lock, updatedAt: Date.now() }))) throw new Error('Хранилище не найдено')
}

export type SecretInput = Pick<Secret, 'vaultId' | 'projectId' | 'env' | 'data'>

export async function createSecret(input: SecretInput): Promise<string> {
  const now = Date.now()
  const id = crypto.randomUUID()
  await db.secrets.add({ ...input, id, conflict: false, createdAt: now, updatedAt: now })
  return id
}

/** before: зашифрованный текст, с которого начали правку. Если запись успели изменить, та версия остаётся рядом. */
export function updateSecret(id: string, input: SecretInput, before: string) {
  return db.transaction('rw', db.secrets, async () => {
    const now = Date.now()
    const old = await db.secrets.get(id)
    if (old && old.data !== before) await db.secrets.add({ ...old, id: crypto.randomUUID(), conflict: true })
    await db.secrets.put({ ...input, id, conflict: false, createdAt: old?.createdAt ?? now, updatedAt: now })
  })
}

/** Возвращает удалённое, чтобы его можно было вернуть. */
export function deleteSecrets(ids: string[]): Promise<Secret[]> {
  return db.transaction('rw', db.secrets, async () => {
    const rows = (await db.secrets.bulkGet(ids)).filter((row) => !!row)
    await db.secrets.bulkDelete(ids)
    return rows
  })
}

/** Переносит записи под другой ключ и убирает опустевшее хранилище. Успевшее измениться не трогает. */
export async function moveSecrets(from: string, to: string, moved: { id: string; before: string; data: string }[]) {
  await db.transaction('rw', db.secrets, db.vaults, async () => {
    for (const { id, before, data } of moved) {
      const row = await db.secrets.get(id)
      if (row?.data === before) await db.secrets.put({ ...row, vaultId: to, data })
    }
    if (!(await db.secrets.filter((row) => row.vaultId === from).count())) await db.vaults.delete(from)
  })
}

export function clearVault(): Promise<{ vaults: Vault[]; secrets: Secret[] }> {
  return db.transaction('rw', db.secrets, db.vaults, async () => {
    const before = { vaults: await db.vaults.toArray(), secrets: await db.secrets.toArray() }
    await db.secrets.clear()
    await db.vaults.clear()
    return before
  })
}

export async function restoreVault(before: { vaults: Vault[]; secrets: Secret[] }) {
  await db.transaction('rw', db.secrets, db.vaults, async () => {
    await db.vaults.bulkPut(before.vaults)
    await db.secrets.bulkPut(before.secrets)
  })
}
