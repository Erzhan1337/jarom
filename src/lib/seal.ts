import { fromBase64, toBase64 } from './base64'

const encode = (text: string) => new TextEncoder().encode(text)

/** AES-256-GCM. context входит в подпись: зашифрованное для одного места не откроется в другом. */
export async function seal(key: CryptoKey, context: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encode(context) }, key, encode(text)))
  const bytes = new Uint8Array(12 + sealed.length)
  bytes.set(iv)
  bytes.set(sealed, 12)
  return toBase64(bytes)
}

/** Бросает ошибку, если ключ не тот или данные изменили. */
export async function unseal(key: CryptoKey, context: string, data: string): Promise<string> {
  const bytes = fromBase64(data)
  const opened = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: encode(context) }, key, bytes.subarray(12))
  return new TextDecoder().decode(opened)
}

/** Ключ нельзя прочитать обратно, можно только шифровать им. */
export const importKey = (bytes: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
