<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'
import KeyCombo from './KeyCombo.vue'

defineProps<{ text: string; combo?: string; side?: 'top' | 'right' | 'bottom' | 'left'; disabled?: boolean }>()
</script>

<template>
  <TooltipRoot :disabled="disabled">
    <TooltipTrigger as-child><slot /></TooltipTrigger>
    <TooltipPortal>
      <TooltipContent class="tooltip" :side="side ?? 'bottom'" :side-offset="6" :collision-padding="8">
        {{ text }}<KeyCombo v-if="combo" :combo="combo" />
      </TooltipContent>
    </TooltipPortal>
  </TooltipRoot>
</template>
