import { argon2id } from 'hash-wasm'
import { fromBase64, type Bytes } from './base64'

export interface KdfParams {
  memory: number
  iterations: number
  parallelism: number
}

/** Рекомендованные OWASP значения с запасом: на обычном компьютере это доли секунды. */
export const KDF: KdfParams = { memory: 65_536, iterations: 3, parallelism: 1 }

/** Модуль тянет за собой WebAssembly и нужен редко, поэтому загружайте его через import(). */
export async function deriveBytes(password: string, salt: string, params: KdfParams, length: number): Promise<Bytes> {
  const raw = await argon2id({
    // Один и тот же пароль с разных клавиатур может прийти разными символами Юникода.
    password: password.normalize('NFC'),
    salt: fromBase64(salt),
    memorySize: params.memory,
    iterations: params.iterations,
    parallelism: params.parallelism,
    hashLength: length,
    outputType: 'binary',
  })
  return raw as Bytes
}
