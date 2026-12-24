<script setup lang="ts">
import type { Project } from '@/db/types'
import { projectIcon } from '@/lib/project-icons'

defineProps<{ project: Pick<Project, 'color' | 'icon'> }>()
</script>

<template>
  <component :is="projectIcon(project.icon)" class="icon" :style="{ color: `var(--c-${project.color})` }" aria-hidden="true" />
</template>
