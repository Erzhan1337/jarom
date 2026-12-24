import { computed, ref } from 'vue'
import { notes } from '@/db/notes'
import { projects } from '@/db/projects'
import { tasks } from '@/db/tasks'
import { prefs } from '@/lib/prefs'

const DAY = 86_400_000
const now = ref(Date.now())
setInterval(() => (now.value = Date.now()), 10 * 60_000)

/** Первую копию просим через два дня работы, дальше раз в неделю и только если что-то менялось. */
export const backupDue = computed(() => {
  const records = [...(projects.value ?? []), ...(tasks.value ?? []), ...(notes.value ?? [])]
  if (!records.length || prefs.backupSnoozed > now.value) return false
  if (!prefs.backupAt) return now.value - records.reduce((min, r) => Math.min(min, r.createdAt), Infinity) > 2 * DAY
  return now.value - prefs.backupAt > 7 * DAY && records.some((r) => r.updatedAt > prefs.backupAt!)
})

export function snoozeBackup() {
  prefs.backupSnoozed = Date.now() + DAY
}
