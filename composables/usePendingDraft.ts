import { ref } from 'vue'
import type { RichContent } from '~~/shared/content'

const pendingStem = ref<RichContent | null>(null)

export function usePendingDraft() {
  return {
    setPendingStem(content: RichContent): void {
      pendingStem.value = content
    },
    takePendingStem(): RichContent | null {
      const content = pendingStem.value
      pendingStem.value = null
      return content
    },
  }
}
