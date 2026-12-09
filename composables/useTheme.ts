import { ref } from 'vue'

export type AppTheme = 'dark' | 'light'

const STORAGE_KEY = 'app_theme'

function initialTheme(): AppTheme {
  if (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light') return 'light'
  return 'dark'
}

const theme = ref<AppTheme>(initialTheme())
let initialized = false

function apply(value: AppTheme): void {
  theme.value = value
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = value
  try {
    window.localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // Only used to avoid a theme flash on the next launch.
  }
}

async function persist(value: AppTheme): Promise<void> {
  apply(value)
  const api = useApi()
  await api.tryInvoke('settings:set', { key: STORAGE_KEY, value })
}

export function useTheme(): {
  theme: typeof theme
  initTheme: () => Promise<void>
  setTheme: (value: AppTheme) => Promise<void>
  toggleTheme: () => Promise<void>
} {
  async function initTheme(): Promise<void> {
    if (initialized) return
    initialized = true
    const api = useApi()
    const saved = await api.tryInvoke('settings:get', { key: STORAGE_KEY })
    if (saved === 'light' || saved === 'dark') {
      if (saved !== theme.value) apply(saved)
    } else {
      try {
        window.localStorage.setItem(STORAGE_KEY, theme.value)
      } catch {
        // Ignore storage failures.
      }
    }
  }

  async function setTheme(next: AppTheme): Promise<void> {
    await persist(next)
  }

  async function toggleTheme(): Promise<void> {
    await persist(theme.value === 'dark' ? 'light' : 'dark')
  }

  return { theme, initTheme, setTheme, toggleTheme }
}
