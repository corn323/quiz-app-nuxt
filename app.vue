<template>
  <div class="app-shell">
    <AppTopbar />
    <main class="app-main">
      <NuxtPage />
    </main>
    <ToastHost />
    <ConfirmHost />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

const { initTheme } = useTheme()

function onKeydown(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'n') {
    event.preventDefault()
    void navigateTo('/questions/new')
  }
}

onMounted(() => {
  void initTheme()
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style>
.app-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.app-main {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
}
</style>
