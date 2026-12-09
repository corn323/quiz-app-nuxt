import { reactive } from 'vue'

export type ToastKind = 'info' | 'success' | 'error' | 'warning'

export interface ToastItem {
  id: number
  kind: ToastKind
  message: string
  details?: string
}

const state = reactive<{ items: ToastItem[] }>({ items: [] })
let nextId = 1

function push(kind: ToastKind, message: string, details?: string): void {
  const id = nextId++
  state.items.push({ id, kind, message, details })
  const timeout = kind === 'error' ? 6000 : 3200
  setTimeout(() => dismiss(id), timeout)
}

function dismiss(id: number): void {
  const index = state.items.findIndex((item) => item.id === id)
  if (index >= 0) state.items.splice(index, 1)
}

export function useToast() {
  return {
    toasts: state.items,
    dismiss,
    info: (message: string) => push('info', message),
    success: (message: string) => push('success', message),
    error: (message: string, details?: string) => push('error', message, details),
    warning: (message: string) => push('warning', message),
  }
}
