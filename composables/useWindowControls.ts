import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * Window controls for the custom title bar. The API is only present inside the
 * Electron shell; in a plain browser preview everything degrades to no-ops.
 */
export function useWindowControls() {
  const api = typeof window !== 'undefined' ? window.api : undefined
  const platform = api?.platform ?? 'browser'
  const isDesktop = Boolean(api)
  const isMac = platform === 'darwin'
  const isMaximized = ref(false)

  let unsubscribe: (() => void) | null = null

  async function refresh(): Promise<void> {
    if (!api) return
    const result = await api.invoke('window:is-maximized', undefined)
    if (result.ok) isMaximized.value = result.data
  }

  async function minimize(): Promise<void> {
    await api?.invoke('window:minimize', undefined)
  }

  async function toggleMaximize(): Promise<void> {
    if (!api) return
    const result = await api.invoke('window:toggle-maximize', undefined)
    if (result.ok) isMaximized.value = result.data
  }

  async function closeWindow(): Promise<void> {
    await api?.invoke('window:close', undefined)
  }

  onMounted(() => {
    if (!api) return
    void refresh()
    unsubscribe = api.on('window:maximized', (value) => {
      isMaximized.value = value
    })
  })

  onBeforeUnmount(() => {
    unsubscribe?.()
    unsubscribe = null
  })

  return { isDesktop, isMac, platform, isMaximized, minimize, toggleMaximize, closeWindow }
}
