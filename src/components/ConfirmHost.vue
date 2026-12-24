<script setup lang="ts">
import { AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogOverlay, AlertDialogPortal, AlertDialogRoot, AlertDialogTitle } from 'reka-ui'
import { question } from '@/lib/confirm'
</script>

<template>
  <AlertDialogRoot :open="!!question" @update:open="(open) => !open && question?.answer(false)">
    <AlertDialogPortal>
      <AlertDialogOverlay class="scrim" />
      <AlertDialogContent v-if="question" class="confirm">
        <AlertDialogTitle class="title">{{ question.title }}</AlertDialogTitle>
        <AlertDialogDescription class="text">{{ question.text }}</AlertDialogDescription>
        <div class="buttons">
          <AlertDialogCancel class="btn">Отмена</AlertDialogCancel>
          <!-- Не AlertDialogAction: он закрывает окно раньше нашего обработчика, и ответ засчитывался бы как «Отмена». -->
          <button class="btn danger" type="button" @click="question.answer(true)">{{ question.action }}</button>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>

<style scoped>
.confirm {
  position: fixed;
  top: 22vh;
  left: 50%;
  z-index: 50;
  display: grid;
  gap: var(--s2);
  width: min(380px, calc(100vw - 32px));
  padding: var(--s4);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--raised);
  box-shadow: var(--shadow);
  translate: -50% 0;
  animation: pop 0.14s var(--ease);
}

.title {
  font-size: var(--text-md);
  font-weight: 600;
}

.text {
  color: var(--text-2);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.buttons {
  display: flex;
  justify-content: flex-end;
  gap: var(--s2);
  margin-top: var(--s2);
}

.danger {
  border-color: transparent;
  background: var(--danger-bg);
  color: var(--danger);
}
</style>
