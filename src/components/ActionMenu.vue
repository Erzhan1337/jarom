<script setup lang="ts">
import {
  ContextMenuContent, ContextMenuItem, ContextMenuPortal, ContextMenuRoot, ContextMenuSeparator, ContextMenuTrigger,
  DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuSeparator, DropdownMenuTrigger,
} from 'reka-ui'
import type { MenuEntry } from '@/lib/menu'

/** Одни и те же действия по правой кнопке (context) и по кнопке «Ещё» (dropdown). */
const props = defineProps<{ entries: MenuEntry[]; kind: 'context' | 'dropdown' }>()

const parts =
  props.kind === 'context'
    ? { Root: ContextMenuRoot, Trigger: ContextMenuTrigger, Portal: ContextMenuPortal, Content: ContextMenuContent, Item: ContextMenuItem, Separator: ContextMenuSeparator }
    : { Root: DropdownMenuRoot, Trigger: DropdownMenuTrigger, Portal: DropdownMenuPortal, Content: DropdownMenuContent, Item: DropdownMenuItem, Separator: DropdownMenuSeparator }

const placement = props.kind === 'dropdown' ? { align: 'end' as const, sideOffset: 4 } : {}
</script>

<template>
  <component :is="parts.Root">
    <component :is="parts.Trigger" as-child><slot /></component>
    <component :is="parts.Portal">
      <component :is="parts.Content" class="popup" :collision-padding="8" v-bind="placement">
        <template v-for="(entry, i) in entries" :key="i">
          <component :is="parts.Separator" v-if="entry === 'separator'" class="popup-separator" />
          <component :is="parts.Item" v-else class="popup-item" :class="{ danger: entry.danger }" @select="entry.run()">
            <component :is="entry.icon" v-bind="entry.iconProps" class="icon" />{{ entry.label }}
          </component>
        </template>
      </component>
    </component>
  </component>
</template>
