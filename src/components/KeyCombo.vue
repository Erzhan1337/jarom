<script setup lang="ts">
import { comboKeys } from '@/lib/hotkeys'

defineProps<{ combo: string }>()
</script>

<template>
  <span class="combo"><kbd v-for="key in comboKeys(combo)" :key="key">{{ key }}</kbd></span>
</template>

<style scoped>
.combo {
  display: inline-flex;
  gap: 3px;
}
</style>
