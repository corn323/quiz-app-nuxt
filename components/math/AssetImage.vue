<template>
  <img v-if="objectUrl" :src="objectUrl" :alt="alt" />
  <span v-else class="muted">[圖片]</span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ assetId: string; alt?: string }>()
const api = useApi()
const objectUrl = ref<string | null>(null)

async function load(id: string): Promise<void> {
  release()
  try {
    const payload = await api.invoke('files:read-asset', { assetId: id })
    if (!payload) return
    const blob = new Blob([payload.data as BlobPart], { type: payload.mimeType })
    objectUrl.value = URL.createObjectURL(blob)
  } catch {
    objectUrl.value = null
  }
}

function release(): void {
  if (objectUrl.value) {
    URL.revokeObjectURL(objectUrl.value)
    objectUrl.value = null
  }
}

watch(
  () => props.assetId,
  (id) => {
    void load(id)
  },
  { immediate: true },
)

onBeforeUnmount(release)
</script>
