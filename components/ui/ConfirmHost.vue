<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div v-if="state.open" class="confirm-overlay" @click.self="settleConfirm(false)" @keydown.esc="settleConfirm(false)">
        <div class="confirm-box" role="alertdialog" aria-modal="true" :aria-label="state.title">
          <div class="confirm-title">{{ state.title }}</div>
          <div class="confirm-message">{{ state.message }}</div>
          <div class="confirm-actions">
            <button class="btn" @click="settleConfirm(false)">{{ state.cancelLabel ?? '取消' }}</button>
            <button class="btn" :class="state.danger ? 'btn-danger' : 'btn-primary'" autofocus @click="settleConfirm(true)">
              {{ state.confirmLabel ?? '確定' }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { confirmState, settleConfirm } from '~/composables/useConfirm'

const state = confirmState()
</script>

<style scoped>
.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--overlay);
}

.confirm-box {
  width: 380px;
  max-width: calc(100vw - 40px);
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-2);
}

.confirm-title {
  font-size: 15px;
  font-weight: 650;
}

.confirm-message {
  margin-top: 8px;
  color: var(--ink-2);
  font-size: 13px;
  white-space: pre-line;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}

.dialog-enter-active,
.dialog-leave-active {
  transition: opacity 0.15s ease;
}

.dialog-enter-from,
.dialog-leave-to {
  opacity: 0;
}
</style>
