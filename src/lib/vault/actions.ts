import { Copy, ExternalLink, KeyRound, Mail, Pencil, Trash2, UserRound } from '@lucide/vue'
import { deleteSecrets } from '@/db/vault'
import { db } from '@/db'
import type { MenuEntry } from '@/lib/menu'
import { openUrl } from '@/lib/project-actions'
import { attempt, copySecret, copyText, toast } from '@/lib/toast'
import { ui } from '@/lib/ui'
import { router } from '@/router'
import { readSecret, type SecretCard } from './vault'

export function editSecret(id: string | null) {
  ui.mobileNavOpen = false
  ui.secretEditor = { id }
  if (router.currentRoute.value.path !== '/vault') void router.push('/vault')
}

export async function copyPassword(id: string) {
  const opened = await attempt(() => readSecret(id), 'Не удалось прочитать пароль')
  if (opened) await copySecret(opened.content.password, 'Пароль скопирован')
}

export async function removeSecrets(ids: string[]) {
  const rows = await attempt(() => deleteSecrets(ids), 'Не удалось удалить доступ')
  if (!rows?.length) return
  toast(rows.length > 1 ? `Удалено доступов: ${rows.length}` : 'Доступ удалён', {
    action: { label: 'Вернуть', run: () => void attempt(() => db.secrets.bulkPut(rows), 'Не удалось вернуть доступ') },
  })
}

export function secretMenu(card: SecretCard): MenuEntry[] {
  const { id, url, login, email, hasPassword } = card
  const entries: MenuEntry[] = []
  if (login) entries.push({ label: 'Скопировать логин', icon: UserRound, run: () => void copyText(login, 'Логин скопирован') })
  if (hasPassword) entries.push({ label: 'Скопировать пароль', icon: KeyRound, run: () => void copyPassword(id) })
  if (email) entries.push({ label: 'Скопировать email', icon: Mail, run: () => void copyText(email, 'Email скопирован') })
  if (url) {
    entries.push(
      { label: 'Открыть сайт', icon: ExternalLink, run: () => openUrl(url) },
      { label: 'Скопировать адрес', icon: Copy, run: () => void copyText(url, 'Адрес скопирован') },
    )
  }
  if (entries.length) entries.push('separator')
  entries.push({ label: 'Изменить', icon: Pencil, run: () => editSecret(id) }, { label: 'Удалить', icon: Trash2, danger: true, run: () => void removeSecrets([id]) })
  return entries
}
