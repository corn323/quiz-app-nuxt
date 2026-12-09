<template>
  <div ref="rootRef" class="preview-root">
    <div class="preview-pages" :style="{ zoom: zoom }">
      <div
        v-for="(page, pageIndex) in pages"
        :key="pageIndex"
        class="preview-page"
        :class="{ 'preview-page-overflow': page.overflow }"
        :style="[pageStyleFor(page), { fontFamily: settings.typography.fontFamily }]"
      >
        <div v-if="headerEnabled" class="page-header-text" :style="headerStyle">
          {{ settings.headerFooter.headerText }}
        </div>
        <div class="page-content" :class="{ 'page-content-overflow': page.overflow }" :style="page.overflow ? undefined : { height: `${usableHeightMm}mm` }">
          <PaperBlockView v-for="block in page.blocks" :key="block.id" :block="block" :exam="exam" :settings="settings" />
          <div v-if="page.overflow" class="page-overflow-note">內容超過單頁高度，已完整顯示</div>
        </div>
        <div v-if="footerEnabled" class="page-footer-text" :style="footerStyle">
          <span>{{ settings.headerFooter.footerText }}</span>
          <span v-if="settings.headerFooter.showPageNumber">第 {{ pageIndex + 1 }} 頁 / 共 {{ pages.length }} 頁</span>
        </div>
      </div>
      <div v-if="pages.length === 0" class="preview-empty">尚無內容</div>
    </div>

    <div ref="measureRef" class="measure-container" aria-hidden="true" :style="measureStyle">
      <div
        v-for="block in blocks"
        :key="block.id"
        :ref="(el) => setMeasureRef(block.id, el)"
        class="measure-block"
      >
        <PaperBlockView :block="block" :exam="exam" :settings="settings" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Exam, ExamSettings, PaperBlock } from '~~/shared/exam'
import { PAPER_DIMENSIONS_MM, buildPaperBlocks } from '~~/shared/exam'

const props = defineProps<{ exam: Exam }>()
const emit = defineEmits<{ 'update:pageBreaks': [indices: number[]] }>()

const MM_TO_PX = 96 / 25.4

const rootRef = ref<HTMLElement | null>(null)
const measureRef = ref<HTMLElement | null>(null)
const measureRefs = new Map<string, HTMLElement>()
const heights = ref<Record<string, number>>({})
const rootWidth = ref(800)
const zoom = ref(1)

const settings = computed<ExamSettings>(() => props.exam.settings)
const blocks = computed<PaperBlock[]>(() => buildPaperBlocks(props.exam))

const pageMm = computed(() => {
  const dims = PAPER_DIMENSIONS_MM[settings.value.page.size]
  const landscape = settings.value.page.orientation === 'landscape'
  return {
    width: landscape ? dims.height : dims.width,
    height: landscape ? dims.width : dims.height,
  }
})

const contentWidthMm = computed(() => pageMm.value.width - settings.value.page.marginLeft - settings.value.page.marginRight)
const usableHeightMm = computed(() => {
  const headerReserve = settings.value.headerFooter.headerEnabled ? 6 : 0
  const footerReserve =
    settings.value.headerFooter.footerEnabled || settings.value.headerFooter.showPageNumber ? 6 : 0
  return pageMm.value.height - settings.value.page.marginTop - settings.value.page.marginBottom - headerReserve - footerReserve
})

const pageStyle = computed(() => ({
  width: `${pageMm.value.width}mm`,
  height: `${pageMm.value.height}mm`,
  paddingTop: `${settings.value.page.marginTop}mm`,
  paddingRight: `${settings.value.page.marginRight}mm`,
  paddingBottom: `${settings.value.page.marginBottom}mm`,
  paddingLeft: `${settings.value.page.marginLeft}mm`,
}))

const measureStyle = computed(() => ({
  width: `${contentWidthMm.value}mm`,
  fontFamily: settings.value.typography.fontFamily,
}))

const headerEnabled = computed(() => settings.value.headerFooter.headerEnabled && Boolean(settings.value.headerFooter.headerText))
const footerEnabled = computed(
  () => settings.value.headerFooter.footerEnabled || settings.value.headerFooter.showPageNumber,
)

const headerStyle = computed(() => ({
  top: `${Math.max(2, settings.value.page.marginTop / 2 - 2)}mm`,
  left: `${settings.value.page.marginLeft}mm`,
  right: `${settings.value.page.marginRight}mm`,
}))

const footerStyle = computed(() => ({
  bottom: `${Math.max(2, settings.value.page.marginBottom / 2 - 2)}mm`,
  left: `${settings.value.page.marginLeft}mm`,
  right: `${settings.value.page.marginRight}mm`,
}))

interface PreviewPage {
  blocks: PaperBlock[]
  overflow: boolean
}

const pages = computed<PreviewPage[]>(() => {
  const usablePx = usableHeightMm.value * MM_TO_PX
  const result: PreviewPage[] = []
  let current: PaperBlock[] = []
  let used = 0
  let overflow = false

  const pushPage = () => {
    if (current.length === 0 && result.length > 0) return
    result.push({ blocks: current, overflow })
    current = []
    used = 0
    overflow = false
  }

  for (const block of blocks.value) {
    const height = heights.value[block.id]
    if (height === undefined) {
      current.push(block)
      continue
    }
    if (current.length > 0 && used + height > usablePx) pushPage()
    current.push(block)
    used += height
    if (height > usablePx) overflow = true
  }
  pushPage()
  return result
})

const pageBreaks = computed(() => {
  const breaks: number[] = []
  pages.value.forEach((page, pageIndex) => {
    if (pageIndex === 0) return
    const first = page.blocks[0]
    if (first && first.kind === 'question') breaks.push(first.index)
  })
  return breaks
})

function pageStyleFor(page: PreviewPage) {
  if (!page.overflow) return pageStyle.value
  return { ...pageStyle.value, height: 'auto', minHeight: `${pageMm.value.height}mm` }
}

watch(pageBreaks, (value) => emit('update:pageBreaks', value), { immediate: true })

function setMeasureRef(id: string, el: unknown): void {
  if (el instanceof HTMLElement) measureRefs.set(id, el)
  else measureRefs.delete(id)
}

function measureAll(): void {
  const next: Record<string, number> = {}
  for (const block of blocks.value) {
    const el = measureRefs.get(block.id)
    if (el) next[block.id] = el.offsetHeight
  }
  heights.value = next
}

let frame = 0
function scheduleLayout(): void {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(async () => {
    await nextTick()
    measureAll()
  })
}

watch(() => props.exam, scheduleLayout, { deep: true })

let resizeObserver: ResizeObserver | null = null

onMounted(async () => {
  resizeObserver = new ResizeObserver(() => {
    const width = rootRef.value?.clientWidth ?? 800
    rootWidth.value = width
    const pageWidthPx = pageMm.value.width * MM_TO_PX
    zoom.value = Math.min(1, (width - 24) / Math.max(1, pageWidthPx))
  })
  if (rootRef.value) resizeObserver.observe(rootRef.value)
  try {
    await document.fonts.ready
  } catch {
    // fonts API unavailable; measure with fallback fonts
  }
  scheduleLayout()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resizeObserver?.disconnect()
})

defineExpose({ pageBreaks })
</script>

<style scoped>
.preview-root {
  width: 100%;
  height: 100%;
  overflow: auto;
  padding: 8px 4px 24px;
}

.preview-pages {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.preview-page {
  position: relative;
  box-sizing: border-box;
  background: var(--paper-bg);
  color: var(--paper-ink);
  color-scheme: light;
  box-shadow: var(--paper-shadow);
  border: 1px solid var(--paper-line);
  font-family: inherit;
}

.page-content {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.page-content-overflow {
  height: auto;
  overflow: visible;
}

.page-overflow-note {
  margin-top: 2mm;
  padding: 1mm 2mm;
  border: 0.5pt dashed var(--paper-overflow-border);
  border-radius: 1mm;
  background: var(--paper-overflow-bg);
  color: var(--paper-overflow-ink);
  font-size: 8pt;
}

.page-header-text {
  position: absolute;
  font-size: 8pt;
  color: var(--paper-header-ink);
  text-align: right;
  border-bottom: 0.4pt solid var(--paper-line);
  padding-bottom: 0.5mm;
}

.page-footer-text {
  position: absolute;
  display: flex;
  justify-content: space-between;
  font-size: 8pt;
  color: var(--paper-header-ink);
  border-top: 0.4pt solid var(--paper-line);
  padding-top: 0.5mm;
}

.measure-container {
  position: absolute;
  left: -10000px;
  top: 0;
  visibility: hidden;
  pointer-events: none;
}

.measure-block {
  width: 100%;
}

.preview-empty {
  padding: 40px;
  color: var(--ink-3);
}
</style>
