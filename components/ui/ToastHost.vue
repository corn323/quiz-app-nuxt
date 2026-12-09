<template>
  <Teleport to="body">
    <div class="toast-host" aria-live="polite">
      <TransitionGroup name="toast">
        <div v-for="toast in toasts" :key="toast.id" class="toast" :class="`toast-${toast.kind}`" role="status">
          <AppIcon :name="iconFor(toast.kind)" :size="15" />
          <div class="toast-body">
            <div class="toast-message">{{ toast.message }}</div>
            <div v-if="toast.details" class="toast-details">{{ toast.details }}</div>
          </div>
          <button class="toast-close" aria-label="關閉通知" @click="dismiss(toast.id)">
            <AppIcon name="x" :size="13" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import type { ToastKind } from '~/composables/useToast'

const { toasts, dismiss } = useToast()

function iconFor(kind: ToastKind): string {
  switch (kind) {
    case 'success':
      return 'check'
    case 'error':
      return 'alert'
    case 'warning':
      return 'alert'
    default:
      return 'info'
  }
}
</script>

<style scoped>
.toast-host {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 380px;
}

.toast {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 12px;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow-2);
  font-size: 13px;
}

.toast-success {
  border-left: 3px solid var(--success);
}

.toast-error {
  border-left: 3px solid var(--danger);
}

.toast-warning {
  border-left: 3px solid var(--warning);
}

.toast-info {
  border-left: 3px solid var(--accent);
}

.toast-body {
  flex: 1;
  min-width: 0;
}

.toast-message {
  font-weight: 550;
}

.toast-details {
  margin-top: 2px;
  color: var(--ink-3);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.toast-close {
  border: none;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
  padding: 2px;
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.18s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
