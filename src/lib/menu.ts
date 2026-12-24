import type { Component } from 'vue'

export type MenuEntry =
  | 'separator'
  | { label: string; icon: Component; run: () => void; danger?: boolean }
