<template>
  <header class="topbar" :class="{ 'topbar-mac': isMac }" @dblclick="onTitlebarDoubleClick">
    <NuxtLink to="/" class="brand" aria-label="回到首頁">
      <span class="brand-mark">Q</span>
      <span class="brand-name">quiz-app-nuxt</span>
    </NuxtLink>

    <nav class="primary-nav" aria-label="主要導覽">
      <NuxtLink
        v-for="item in primaryItems"
        :key="item.to"
        :to="item.to"
        class="nav-item"
        :class="{ 'nav-item-active': isActive(item.to) }"
        :aria-current="isActive(item.to) ? 'page' : undefined"
        :title="item.label"
      >
        <AppIcon :name="item.icon" :size="15" />
        <span class="nav-label">{{ item.label }}</span>
      </NuxtLink>
    </nav>

    <div class="spacer"></div>

    <div class="tools">
      <button
        type="button"
        class="theme-toggle"
        :title="theme === 'dark' ? '切換為淺色模式' : '切換為深色模式'"
        :aria-label="theme === 'dark' ? '切換為淺色模式' : '切換為深色模式'"
        @click="toggleTheme"
      >
        <AppIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="15" />
        <span class="theme-label">{{ theme === 'dark' ? '深色' : '淺色' }}</span>
      </button>

      <NuxtLink
        to="/settings"
        class="nav-item nav-settings"
        :class="{ 'nav-item-active': isActive('/settings') }"
        :aria-current="isActive('/settings') ? 'page' : undefined"
        title="設定"
      >
        <AppIcon name="settings" :size="15" />
        <span class="nav-label">設定</span>
      </NuxtLink>
    </div>

    <div v-if="isDesktop && !isMac" class="window-controls">
      <button type="button" class="window-control" title="最小化" aria-label="最小化視窗" @click="minimize">
        <AppIcon name="minimize" :size="12" :stroke-width="1.6" />
      </button>
      <button
        type="button"
        class="window-control"
        :title="isMaximized ? '還原視窗' : '最大化'"
        :aria-label="isMaximized ? '還原視窗' : '最大化視窗'"
        @click="toggleMaximize"
      >
        <AppIcon :name="isMaximized ? 'restore' : 'maximize'" :size="11" :stroke-width="1.6" />
      </button>
      <button type="button" class="window-control window-close" title="關閉" aria-label="關閉視窗" @click="closeWindow">
        <AppIcon name="x" :size="13" :stroke-width="1.6" />
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
const route = useRoute()
const { theme, toggleTheme } = useTheme()
const { isDesktop, isMac, platform, isMaximized, minimize, toggleMaximize, closeWindow } = useWindowControls()

const primaryItems = [
  { to: '/', label: '首頁', icon: 'home' },
  { to: '/questions/new', label: '新增題目', icon: 'plus' },
  { to: '/questions', label: '題庫', icon: 'library' },
  { to: '/exams', label: '考卷', icon: 'exam' },
]

function isActive(path: string): boolean {
  if (path === '/questions/new') return route.path === '/questions/new'
  if (path === '/questions') {
    return route.path === '/questions' || (route.path.startsWith('/questions/') && route.path !== '/questions/new')
  }
  if (path === '/exams') return route.path === '/exams' || route.path.startsWith('/exams/')
  if (path === '/settings') return route.path === '/settings'
  return route.path === path
}

// Windows and macOS maximize natively on double-clicking a drag region. Some
// Linux window managers do not, so handle it there when the event is delivered.
function onTitlebarDoubleClick(event: MouseEvent): void {
  if (platform !== 'linux') return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('a, button, input, select, textarea, [role="button"]')) return
  void toggleMaximize()
}
</script>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--topbar-height);
  min-height: var(--topbar-height);
  padding-left: 14px;
  border-bottom: 1px solid var(--line);
  background: var(--nav-bg);
  color: var(--nav-ink);
  -webkit-app-region: drag;
  user-select: none;
}

.topbar-mac {
  padding-left: 78px;
  padding-right: 14px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  margin-right: 10px;
  color: inherit;
  -webkit-app-region: no-drag;
}

.brand:hover {
  text-decoration: none;
}

.brand-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 13px;
  font-weight: 800;
}

.brand-name {
  overflow: hidden;
  color: var(--ink);
  font-size: 13.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.primary-nav,
.tools {
  display: flex;
  align-items: center;
  gap: 2px;
}

.tools {
  gap: 8px;
}

.nav-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 11px;
  border-radius: var(--radius-sm);
  color: var(--nav-ink);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  -webkit-app-region: no-drag;
}

.nav-item:hover {
  background: var(--surface-3);
  color: var(--ink);
  text-decoration: none;
}

.nav-item-active {
  background: var(--nav-active);
  color: var(--accent-strong);
}

.nav-item-active:hover {
  background: var(--nav-active);
  color: var(--accent-strong);
}

.theme-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-2);
  font-size: 12px;
  cursor: pointer;
  -webkit-app-region: no-drag;
}

.theme-toggle:hover {
  border-color: var(--line-strong);
  background: var(--surface-3);
  color: var(--ink);
}

.window-controls {
  display: flex;
  align-self: stretch;
  margin-left: 6px;
  border-left: 1px solid var(--line);
  -webkit-app-region: no-drag;
}

.window-control {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--ink-2);
  cursor: pointer;
}

.window-control:hover {
  background: var(--surface-3);
  color: var(--ink);
}

.window-close:hover {
  background: var(--window-close-hover);
  color: var(--window-close-ink);
}

@media (max-width: 980px) {
  .nav-label,
  .theme-label {
    display: none;
  }

  .nav-item {
    padding: 0 9px;
  }
}

@media (max-width: 760px) {
  .brand-name {
    display: none;
  }
}
</style>
