<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronRight, Ellipsis, ExternalLink, KeyRound, LockKeyhole, Plus, SlidersHorizontal, UserRound } from '@lucide/vue'
import { ENVIRONMENTS, type Environment } from '@/db/types'
import { projectById, projects } from '@/db/projects'
import { vaults } from '@/db/vault'
import { prefs } from '@/lib/prefs'
import { indexItem, search } from '@/lib/search'
import { attempt, copyText } from '@/lib/toast'
import { shortUrl } from '@/lib/url'
import { copyPassword, editSecret, removeSecrets, secretMenu } from '@/lib/vault/actions'
import { broken, cards, foreign, lockEverywhere, unlocked, unlockVault, type SecretCard } from '@/lib/vault/vault'
import ActionMenu from '@/components/ActionMenu.vue'
import EnvTag from '@/components/EnvTag.vue'
import PageHeader from '@/components/PageHeader.vue'
import PasswordInput from '@/components/PasswordInput.vue'
import ProjectMark from '@/components/ProjectMark.vue'
import ScopeChip from '@/components/ScopeChip.vue'
import SecretDetails from '@/components/SecretDetails.vue'
import SecretEditor from '@/components/SecretEditor.vue'
import Tip from '@/components/Tip.vue'
import VaultGate from '@/components/VaultGate.vue'
import VaultSettings from '@/components/VaultSettings.vue'

const route = useRoute()
const query = ref('')
const open = ref<string>()
const settingsOpen = ref(false)

watch(() => route.query.item, (id) => typeof id === 'string' && (open.value = id), { immediate: true })
watch(unlocked, (now) => {
  if (now) return
  query.value = ''
  open.value = undefined
  settingsOpen.value = false
})

const mine = computed(() => (cards.value ?? []).filter((c) => !prefs.scope || c.projectId === prefs.scope))
const found = computed(() => {
  if (!query.value.trim()) return mine.value
  const index = mine.value.map((c) => indexItem(c, { title: c.title, extra: `${shortUrl(c.url)} ${c.login} ${c.email}`, body: '' }))
  return search(index, query.value).hits.map((hit) => hit.value)
})

interface Group {
  id: string
  projectId?: string
  env?: Environment
  label: string
  rows: SecretCard[]
}

const groups = computed<Group[]>(() => {
  const pick = (rows: SecretCard[], group: Omit<Group, 'rows'>): Group[] => (rows.length ? [{ ...group, rows }] : [])
  if (prefs.vault.grouping === 'env') {
    return [
      ...(Object.keys(ENVIRONMENTS) as Environment[]).reverse().flatMap((env) => pick(found.value.filter((c) => c.env === env), { id: env, env, label: ENVIRONMENTS[env] })),
      ...pick(found.value.filter((c) => !c.env), { id: 'none', label: 'Окружение не указано' }),
    ]
  }
  return [
    ...(projects.value ?? []).flatMap((p) => pick(found.value.filter((c) => c.projectId === p.id), { id: p.id, projectId: p.id, label: p.name })),
    ...pick(found.value.filter((c) => !c.projectId || !projectById.value.has(c.projectId)), { id: 'none', label: 'Без проекта' }),
  ]
})

const toggle = (id: string) => (open.value = open.value === id ? undefined : id)

const oldPassword = ref('')
const oldError = ref('')
const joining = ref(false)
async function join() {
  joining.value = true
  oldError.value = ''
  const done = await attempt(() => unlockVault(oldPassword.value), 'Не удалось открыть доступы')
  joining.value = false
  if (done === false) oldError.value = 'Мастер-пароль не подошёл.'
  if (done) oldPassword.value = ''
}
</script>

<template>
  <PageHeader title="Доступы">
    <template #after><ScopeChip /></template>
    <template v-if="unlocked">
      <Tip text="Закрыть хранилище" combo="Alt+Shift+KeyL">
        <button class="icon-btn" type="button" aria-label="Закрыть хранилище" @click="lockEverywhere"><LockKeyhole class="icon" /></button>
      </Tip>
      <Tip text="Настройки хранилища">
        <button class="icon-btn" type="button" aria-label="Настройки хранилища" @click="settingsOpen = true"><SlidersHorizontal class="icon" /></button>
      </Tip>
      <Tip text="Новый доступ" combo="Alt+KeyL">
        <button class="btn" type="button" aria-label="Новый доступ" @click="editSecret(null)"><Plus class="icon" /><span class="new">Новый доступ</span></button>
      </Tip>
    </template>
  </PageHeader>

  <VaultGate v-if="vaults && !unlocked" />

  <template v-else-if="cards">
    <form v-if="foreign" class="notice" @submit.prevent="join">
      <p>Доступов под другим мастер-паролем: {{ foreign }}. Введите его, и они перейдут под нынешний.</p>
      <div class="join">
        <PasswordInput v-model="oldPassword" label="Другой мастер-пароль" placeholder="Другой мастер-пароль" :aria-invalid="!!oldError" />
        <button class="btn" type="submit" :disabled="joining || !oldPassword">Открыть</button>
      </div>
      <p v-if="oldError" class="field-error" role="alert">{{ oldError }}</p>
    </form>
    <div v-if="broken.length" class="notice">
      <p>Не удаётся расшифровать записей: {{ broken.length }}. Их хранилище удалили, или данные повреждены.</p>
      <button class="btn" type="button" @click="removeSecrets(broken)">Удалить их</button>
    </div>

    <div v-if="!mine.length" class="empty">
      <h2>{{ prefs.scope ? 'В этом проекте доступов нет' : 'Сохраните первый доступ' }}</h2>
      <p>Логин и пароль, ключ API, токен или адрес базы. Копировать их можно будет одним нажатием.</p>
      <button class="btn btn-primary" type="button" @click="editSecret(null)"><Plus class="icon" />Добавить доступ</button>
    </div>

    <template v-else>
      <div class="bar">
        <input v-model="query" class="input" type="search" placeholder="Найти сервис" aria-label="Найти сервис" autocomplete="off" spellcheck="false" @keydown.esc="query = ''">
        <select v-model="prefs.vault.grouping" class="input" aria-label="Группировка">
          <option value="project">По проектам</option>
          <option value="env">По окружениям</option>
        </select>
      </div>

      <p v-if="!found.length" class="none">Ничего не нашлось. Поиск идёт по названию, адресу и логину.</p>
      <section v-for="group in groups" :key="group.id" :aria-label="group.label">
        <h2 class="group">
          <ProjectMark v-if="group.projectId" :project="projectById.get(group.projectId)!" />
          <EnvTag v-if="group.env" :env="group.env" /><template v-else>{{ group.label }}</template>
          <span class="count">{{ group.rows.length }}</span>
        </h2>
        <ul>
          <li v-for="card in group.rows" :key="card.id" :class="{ production: card.env === 'production' }">
            <ActionMenu kind="context" :entries="secretMenu(card)">
              <div class="row">
                <button class="name" type="button" :aria-expanded="open === card.id" @click="toggle(card.id)">
                  <ChevronRight class="chevron" /><span class="title">{{ card.title }}</span>
                  <span v-if="card.conflict" class="copy">другая версия</span>
                </button>
                <span class="login">{{ card.login || card.email }}</span>
                <span class="env"><EnvTag v-if="card.env && !group.env" :env="card.env" /></span>
                <span class="actions">
                  <Tip v-if="card.login || card.email" :text="card.login ? 'Скопировать логин' : 'Скопировать email'">
                    <button class="icon-btn at-1" type="button" :aria-label="`Скопировать логин: ${card.title}`" @click="copyText(card.login || card.email, card.login ? 'Логин скопирован' : 'Email скопирован')"><UserRound class="icon" /></button>
                  </Tip>
                  <Tip v-if="card.hasPassword" text="Скопировать пароль">
                    <button class="icon-btn at-2" type="button" :aria-label="`Скопировать пароль: ${card.title}`" @click="copyPassword(card.id)"><KeyRound class="icon" /></button>
                  </Tip>
                  <Tip v-if="card.url" :text="`Открыть ${shortUrl(card.url)}`">
                    <a class="icon-btn at-3" :href="card.url" target="_blank" rel="noopener noreferrer" :aria-label="`Открыть сайт: ${card.title}`"><ExternalLink class="icon" /></a>
                  </Tip>
                  <ActionMenu kind="dropdown" :entries="secretMenu(card)">
                    <button class="icon-btn at-4" type="button" :aria-label="`Действия: ${card.title}`"><Ellipsis class="icon" /></button>
                  </ActionMenu>
                </span>
              </div>
            </ActionMenu>
            <SecretDetails v-if="open === card.id" :card="card" />
          </li>
        </ul>
      </section>
    </template>
  </template>

  <SecretEditor />
  <VaultSettings v-model="settingsOpen" />
</template>

<style scoped>
.bar {
  display: flex;
  gap: var(--s2);
  padding: var(--s3) var(--s5);
}

.bar .input[type='search'] {
  flex: 1;
  max-width: 340px;
}

.bar select {
  width: auto;
}

.group {
  display: flex;
  align-items: center;
  gap: var(--s2);
  padding: var(--s3) var(--s5) var(--s1);
  font-size: var(--text-sm);
  font-weight: 600;
}

.count {
  color: var(--text-2);
  font-weight: 400;
}

li {
  position: relative;
  border-bottom: 1px solid var(--line);
}

/* Боевой доступ узнаётся и по полосе, и по значку рядом с названием. */
li.production::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--danger);
}

.row {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 4fr) 112px 124px;
  align-items: center;
  gap: var(--s3);
  min-height: 42px;
  padding: 0 var(--s4) 0 var(--s4);
}

.row:hover {
  background: var(--hover);
}

.name {
  display: flex;
  align-items: center;
  align-self: stretch;
  gap: 10px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  font-weight: 500;
  text-align: left;
}

.chevron {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--text-2);
  transition: rotate 0.14s var(--ease);
}

[aria-expanded='true'] .chevron {
  rotate: 90deg;
}

.title,
.login {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.login {
  color: var(--text-2);
  font-size: var(--text-sm);
}

.copy {
  flex: none;
  color: var(--warn);
  font-size: var(--text-xs);
}

/* У каждой кнопки своё место: без адреса или пароля соседние не сдвигаются. */
.actions {
  display: grid;
  grid-template-columns: repeat(4, 28px);
  justify-content: end;
}

.at-1 {
  grid-column: 1;
}

.at-2 {
  grid-column: 2;
}

.at-3 {
  grid-column: 3;
}

.at-4 {
  grid-column: 4;
}

.notice {
  display: grid;
  justify-items: start;
  gap: var(--s2);
  margin: var(--s4) var(--s5) 0;
  padding: var(--s3);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-md);
}

.join {
  display: flex;
  gap: var(--s2);
  width: min(360px, 100%);
}

.empty {
  display: grid;
  justify-items: start;
  gap: var(--s3);
  max-width: 460px;
  padding: var(--s6) var(--s5);
}

.empty h2 {
  font-size: var(--text-lg);
  font-weight: 600;
}

.empty p,
.none {
  color: var(--text-2);
}

.none {
  padding: var(--s3) var(--s5);
}

.btn:disabled {
  opacity: 0.5;
  pointer-events: none;
}

@media (max-width: 760px) {
  .new {
    display: none;
  }

  .bar,
  .group {
    padding-inline: var(--s4);
  }

  .notice {
    margin-inline: var(--s4);
  }

  .row {
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: 0 var(--s2);
    min-height: 52px;
    padding-right: var(--s2);
  }

  .login {
    grid-row: 2;
    grid-column: 1;
    padding: 0 0 8px 24px;
  }

  .name {
    min-height: 32px;
  }

  .env {
    grid-row: 1 / 3;
    grid-column: 2;
  }

  .actions {
    grid-row: 1 / 3;
    grid-column: 3;
  }
}
</style>
