<script setup lang="ts">
import { ref } from 'vue'
import { Eye, EyeOff } from '@lucide/vue'

defineOptions({ inheritAttrs: false })
defineProps<{ label: string }>()
const value = defineModel<string>({ required: true })
const visible = defineModel<boolean>('visible', { default: false })

const input = ref<HTMLInputElement>()
defineExpose({ focus: () => input.value?.focus(), select: () => input.value?.select() })
</script>

<template>
  <div class="password">
    <input ref="input" v-model="value" class="input" :class="{ code: visible }" :type="visible ? 'text' : 'password'" :aria-label="label" autocomplete="off" spellcheck="false" autocapitalize="off" v-bind="$attrs">
    <button class="icon-btn" type="button" :aria-label="visible ? 'Скрыть пароль' : 'Показать пароль'" @click="visible = !visible"><component :is="visible ? EyeOff : Eye" class="icon" /></button>
  </div>
</template>

<style scoped>
.password {
  position: relative;
  width: 100%;
}

.input {
  padding-right: 34px;
}

.code {
  font-family: var(--font-code);
}

.icon-btn {
  position: absolute;
  top: 2px;
  right: 2px;
}
</style>
