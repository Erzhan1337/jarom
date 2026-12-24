import type { Component } from 'vue'

export type MenuEntry =
  | 'separator'
  | { label: string; icon: Component; iconProps?: Record<string, unknown>; run: () => void; danger?: boolean }
