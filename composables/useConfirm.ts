import { reactive } from 'vue'

interface ConfirmOptions {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

interface ConfirmState extends ConfirmOptions {
  open: boolean
  resolve: ((value: boolean) => void) | null
}

const state = reactive<ConfirmState>({
  open: false,
  title: '',
  message: '',
  resolve: null,
})

export function useConfirm() {
  return async (options: ConfirmOptions): Promise<boolean> => {
    if (state.resolve) state.resolve(false)
    return await new Promise<boolean>((resolve) => {
      Object.assign(state, options, { open: true, resolve })
    })
  }
}

export function confirmState(): ConfirmState {
  return state
}

export function settleConfirm(value: boolean): void {
  const resolver = state.resolve
  state.open = false
  state.resolve = null
  resolver?.(value)
}
