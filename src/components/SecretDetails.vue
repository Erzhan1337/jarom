<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { Copy, Eye, EyeOff, Pencil } from '@lucide/vue'
import { secrets } from '@/db/vault'
import { formatMoment } from '@/lib/dates'
import { attempt, copySecret, copyText } from '@/lib/toast'
import { shortUrl } from '@/lib/url'
import { editSecret } from '@/lib/vault/actions'
import { readSecret, type SecretCard, type SecretContent } from '@/lib/vault/vault'

const props = defineProps<{ card: SecretCard }>()

/** Показанное прячется само: экран могли оставить открытым. */
const SHOW_FOR = 20_000

// Сами секреты сюда не попадают, только подписи и комментарий.
const info = shallowRef<{ labels: { id: string; label: string }[]; comment: string }>()

const hidden = computed(() => [...(props.card.hasPassword ? [{ id: 'password', label: 'Пароль' }] : []), ...(info.value?.labels ?? [])])
const open = computed(() => [
  { label: 'Логин', value: props.card.login, done: 'Логин скопирован' },
  { label: 'Email', value: props.card.email, done: 'Email скопирован' },
].filter((item) => item.value))

const valueOf = (content: SecretContent, id: string) => (id === 'password' ? content.password : (content.fields.find((f) => f.id === id)?.value ?? ''))

const shown = ref<{ id: string; value: string }>()
let timer: ReturnType<typeof setTimeout> | undefined
function hide() {
  clearTimeout(timer)
  shown.value = undefined
}
onScopeDispose(hide)

const data = computed(() => secrets.value?.find((s) => s.id === props.card.id)?.data)
watch(data, async () => {
  hide()
  const opened = await attempt(() => readSecret(props.card.id), 'Не удалось открыть запись')
  if (opened) info.value = { labels: opened.content.fields.map(({ id, label }) => ({ id, label })), comment: opened.content.comment }
}, { immediate: true })

async function show(id: string) {
  if (shown.value?.id === id) return hide()
  const opened = await attempt(() => readSecret(props.card.id), 'Не удалось прочитать запись')
  if (!opened) return
  hide()
  shown.value = { id, value: valueOf(opened.content, id) }
  timer = setTimeout(hide, SHOW_FOR)
}

async function copy(id: string, label: string) {
  const opened = await attempt(() => readSecret(props.card.id), 'Не удалось прочитать запись')
  if (opened) await copySecret(valueOf(opened.content, id), `${label}: скопировано`)
}
</script>

<template>
  <div class="details">
    <dl>
      <template v-if="card.url">
        <dt>Адрес</dt>
        <dd><a :href="card.url" target="_blank" rel="noopener noreferrer">{{ shortUrl(card.url) }}</a><button class="icon-btn" type="button" aria-label="Скопировать адрес" @click="copyText(card.url, 'Адрес скопирован')"><Copy class="icon" /></button></dd>
      </template>
      <template v-for="item in open" :key="item.label">
        <dt>{{ item.label }}</dt>
        <dd><span class="value">{{ item.value }}</span><button class="icon-btn" type="button" :aria-label="`Скопировать: ${item.label}`" @click="copyText(item.value, item.done)"><Copy class="icon" /></button></dd>
      </template>
      <template v-for="item in hidden" :key="item.id">
        <dt>{{ item.label }}</dt>
        <dd>
          <span class="value code">{{ shown?.id === item.id ? shown.value : '••••••••••' }}</span>
          <button class="icon-btn" type="button" :aria-label="`${shown?.id === item.id ? 'Скрыть' : 'Показать'}: ${item.label}`" @click="show(item.id)"><component :is="shown?.id === item.id ? EyeOff : Eye" class="icon" /></button>
          <button class="icon-btn" type="button" :aria-label="`Скопировать: ${item.label}`" @click="copy(item.id, item.label)"><Copy class="icon" /></button>
        </dd>
      </template>
      <template v-if="info?.comment">
        <dt>Комментарий</dt>
        <dd class="comment">{{ info.comment }}</dd>
      </template>
    </dl>
    <div class="foot">
      <button class="btn" type="button" @click="editSecret(card.id)"><Pencil class="icon" />Изменить</button>
      <span>Изменён {{ formatMoment(card.updatedAt) }}</span>
    </div>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: var(--s3);
  padding: var(--s2) var(--s4) var(--s4) 42px;
}

dl {
  display: grid;
  grid-template-columns: minmax(80px, auto) minmax(0, 1fr);
  gap: 2px var(--s4);
  margin: 0;
}

dt {
  padding-top: 4px;
  color: var(--text-2);
  font-size: var(--text-sm);
}

dd {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 28px;
  margin: 0;
}

.value,
a {
  margin-right: var(--s1);
  overflow-wrap: anywhere;
}

.code {
  font-family: var(--font-code);
  font-size: var(--text-sm);
}

.comment {
  padding-top: 3px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--s3);
  color: var(--text-2);
  font-size: var(--text-sm);
}

@media (max-width: 760px) {
  .details {
    padding-left: var(--s4);
  }
}
</style>
