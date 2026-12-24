<script setup lang="ts">
import { Check, CircleAlert, Info, X } from '@lucide/vue'
import { dismissToast, holdToast, releaseToast, toasts, type Toast } from '@/lib/toast'

const icons = { ok: Check, info: Info, error: CircleAlert }

function runAction(toast: Toast) {
  dismissToast(toast.id)
  toast.action?.run()
}
</script>

<template>
  <Teleport to="body">
    <!-- pointerdown не всплывает: иначе клик по уведомлению закрыл бы открытую панель. -->
    <div class="toasts" role="status" aria-live="polite" @pointerdown.stop>
      <TransitionGroup name="toast">
        <div
          v-for="item in toasts"
          :key="item.id"
          class="toast"
          @pointerenter="holdToast(item.id)"
          @pointerleave="releaseToast(item)"
        >
          <component :is="icons[item.kind]" class="icon" :class="item.kind" />
          <span class="text">{{ item.text }}</span>
          <button v-if="item.action" class="action" type="button" @click="runAction(item)">{{ item.action.label }}</button>
          <button class="icon-btn" type="button" aria-label="Закрыть уведомление" @click="dismissToast(item.id)">
            <X class="icon" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toasts {
  position: fixed;
  right: var(--s4);
  bottom: var(--s4);
  left: var(--s4);
  z-index: 90;
  display: grid;
  justify-items: end;
  gap: var(--s2);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: 420px;
  padding: 5px 5px 5px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--raised);
  box-shadow: var(--shadow);
  font-size: var(--text-sm);
  pointer-events: auto;
}

.text {
  padding: 4px 0;
  overflow-wrap: anywhere;
}

.ok {
  color: var(--ok);
}

.info {
  color: var(--text-2);
}

.error {
  color: var(--danger);
}

.action {
  flex: none;
  height: 28px;
  padding: 0 9px;
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--accent);
  font-weight: 600;
}

.action:hover {
  background: var(--active);
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.15s, transform 0.15s var(--ease);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
