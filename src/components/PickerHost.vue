<script setup lang="ts">
import { ref, watch } from 'vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot } from 'reka-ui'
import { Check } from '@lucide/vue'
import { picker } from '@/lib/picker'

const open = ref(false)
watch(picker, (state) => (open.value = !!state))

function returnFocus(event: Event) {
  event.preventDefault()
  picker.value?.anchor.focus()
  picker.value = undefined
}
</script>

<template>
  <DropdownMenuRoot v-model:open="open">
    <DropdownMenuPortal>
      <DropdownMenuContent
        v-if="picker"
        class="popup"
        :reference="picker.anchor"
        align="start"
        :side-offset="4"
        :collision-padding="8"
        @close-auto-focus="returnFocus"
      >
        <DropdownMenuItem
          v-for="option in picker.options"
          :key="String(option.value)"
          class="popup-item"
          @select="picker?.pick(option.value)"
        >
          <component :is="option.icon" v-if="option.icon" v-bind="option.iconProps" class="icon" />
          {{ option.label }}
          <span v-if="option.hint" class="hint">{{ option.hint }}</span>
          <Check v-if="option.value === picker.current" class="icon check" aria-label="Выбрано" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style scoped>
.hint {
  margin-left: auto;
  color: var(--text-2);
  font-size: var(--text-xs);
}

.check {
  margin-left: auto;
}

.hint + .check {
  margin-left: 0;
}
</style>
