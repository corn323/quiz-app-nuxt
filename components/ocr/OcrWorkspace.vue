<template>
  <div class="ocr-workspace">
    <div class="ocr-toolbar">
      <button class="btn btn-sm" @click="importImage">
        <AppIcon name="image" :size="13" /> 匯入圖片
      </button>
      <button class="btn btn-sm" @click="importPdf">
        <AppIcon name="file" :size="13" /> 匯入 PDF
      </button>
      <span class="muted toolbar-hint">或直接貼上剪貼簿圖片（Ctrl+V）</span>
      <div v-if="pdfPageCount > 1" class="row pdf-pager">
        <button class="btn btn-sm" :disabled="pdfPage <= 1" @click="renderPdfPage(pdfPage - 1)">
          <AppIcon name="chevron-left" :size="12" />
        </button>
        <span class="muted">第 {{ pdfPage }} / {{ pdfPageCount }} 頁</span>
        <button class="btn btn-sm" :disabled="pdfPage >= pdfPageCount" @click="renderPdfPage(pdfPage + 1)">
          <AppIcon name="chevron-right" :size="12" />
        </button>
      </div>
    </div>

    <div class="ocr-body">
      <div class="ocr-source">
        <div v-if="!source" class="source-placeholder" @paste="handlePaste">
          <AppIcon name="scan" :size="28" />
          <div class="source-placeholder-title">匯入圖片、PDF，或貼上剪貼簿內容</div>
          <div class="muted">支援 PNG、JPG、WebP、BMP、GIF 與 PDF</div>
        </div>
        <div v-else ref="stageRef" class="source-stage" @paste="handlePaste">
          <div class="source-canvas-wrap" :style="{ width: displayWidth + 'px', height: displayHeight + 'px' }" @mousedown="onMouseDown">
            <canvas ref="canvasRef" class="source-canvas"></canvas>
            <div
              v-if="selection"
              class="selection-box"
              :style="{ left: selection.x + 'px', top: selection.y + 'px', width: selection.width + 'px', height: selection.height + 'px' }"
            >
              <span class="selection-size">{{ Math.round(selection.width / displayScale) }} × {{ Math.round(selection.height / displayScale) }}</span>
            </div>
          </div>
          <div class="source-actions">
            <span class="muted">在圖片上拖曳以選取要辨識的公式區域</span>
            <button class="btn btn-sm btn-ghost" @click="resetSelection">重設選取</button>
          </div>
        </div>
      </div>

      <div class="ocr-result">
        <div class="result-head">
          <span class="field-label">辨識結果（LaTeX）</span>
          <span v-if="resultLatex" class="badge badge-warning" title="本機模型不提供可信的信心分數，請人工核對">
            待人工確認
          </span>
          <span v-if="lastElapsed !== null" class="badge">{{ (lastElapsed / 1000).toFixed(1) }} 秒</span>
        </div>

        <textarea
          v-model="resultLatex"
          class="textarea latex-area mono"
          rows="5"
          placeholder="辨識後的 LaTeX 會顯示在這裡，可直接編輯修正…"
          spellcheck="false"
        ></textarea>

        <div class="latex-preview">
          <div class="field-label">預覽</div>
          <div v-if="resultLatex.trim()" class="latex-preview-body">
            <MathRenderer :content="{ version: 1, blocks: [{ type: 'display_math', latex: resultLatex }] }" />
          </div>
          <div v-else class="muted">尚無內容</div>
        </div>

        <div v-if="recognizing" class="progress-block">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
          </div>
          <div class="row">
            <span class="muted progress-label">{{ progressLabel }}</span>
            <div class="spacer"></div>
            <button class="btn btn-sm btn-danger" @click="cancelRecognition">取消</button>
          </div>
        </div>

        <div v-if="errorText" class="ocr-error">
          <AppIcon name="alert" :size="14" />
          <span>{{ errorText }}</span>
        </div>

        <div class="result-actions">
          <button class="btn" :disabled="!resultLatex.trim()" @click="copyLatex">
            <AppIcon name="copy" :size="13" /> 複製
          </button>
          <button v-if="insertMode" class="btn btn-primary" :disabled="!resultLatex.trim()" @click="insertResult">
            <AppIcon name="check" :size="13" /> 插入題目
          </button>
          <button v-else class="btn btn-primary" :disabled="!resultLatex.trim()" @click="insertResult">
            <AppIcon name="plus" :size="13" /> 建立題目
          </button>
          <div class="spacer"></div>
          <button class="btn btn-primary" :disabled="!source || recognizing" @click="recognize">
            <AppIcon name="zap" :size="13" /> {{ recognizing ? '辨識中…' : '開始辨識' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { OcrProgressEvent } from '~~/shared/entities'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

const props = withDefaults(defineProps<{ insertMode?: boolean }>(), { insertMode: false })
const emit = defineEmits<{ insert: [latex: string]; 'create-question': [latex: string] }>()

const api = useApi()
const toast = useToast()

const stageRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const source = ref<HTMLCanvasElement | null>(null)
const displayWidth = ref(0)
const displayHeight = ref(0)
const displayScale = ref(1)

interface Selection {
  x: number
  y: number
  width: number
  height: number
}
const selection = ref<Selection | null>(null)

const resultLatex = ref('')
const recognizing = ref(false)
const progressPercent = ref(0)
const progressLabel = ref('')
const errorText = ref('')
const lastElapsed = ref<number | null>(null)
const currentTaskId = ref<string | null>(null)

const pdfDocument = ref<pdfjsLib.PDFDocumentProxy | null>(null)
const pdfPage = ref(1)
const pdfPageCount = ref(0)

let unsubscribeProgress: (() => void) | null = null

function setSource(canvas: HTMLCanvasElement): void {
  source.value = canvas
  selection.value = null
  nextTick(() => {
    layoutCanvas()
    resetSelection()
  })
}

function layoutCanvas(): void {
  const canvas = canvasRef.value
  const image = source.value
  if (!canvas || !image) return
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  context?.drawImage(image, 0, 0)
  const maxWidth = stageRef.value?.clientWidth ? stageRef.value.clientWidth - 2 : 640
  const maxHeight = 420
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height)
  displayScale.value = scale
  displayWidth.value = Math.round(image.width * scale)
  displayHeight.value = Math.round(image.height * scale)
  canvas.style.width = `${displayWidth.value}px`
  canvas.style.height = `${displayHeight.value}px`
}

function resetSelection(): void {
  selection.value = { x: 0, y: 0, width: displayWidth.value, height: displayHeight.value }
}

async function importImage(): Promise<void> {
  const payload = await api.tryInvoke('files:open-image', undefined)
  if (!payload) return
  const blob = new Blob([payload.data as BlobPart], { type: payload.mimeType })
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
  bitmap.close()
  setSource(canvas)
}

async function importPdf(): Promise<void> {
  const payload = await api.tryInvoke('files:open-pdf', undefined)
  if (!payload) return
  const pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(payload.data) }).promise
  pdfDocument.value = pdfDoc
  pdfPageCount.value = pdfDoc.numPages
  await renderPdfPage(1)
}

async function renderPdfPage(pageNumber: number): Promise<void> {
  const pdfDoc = pdfDocument.value
  if (!pdfDoc) return
  const page = await pdfDoc.getPage(pageNumber)
  pdfPage.value = pageNumber
  const viewport = page.getViewport({ scale: 2 })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  const context = canvas.getContext('2d')
  if (!context) return
  await page.render({ canvasContext: context, viewport, canvas }).promise
  setSource(canvas)
}

async function handlePaste(event: ClipboardEvent): Promise<void> {
  const items = event.clipboardData?.items
  if (!items) return
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      event.preventDefault()
      const file = item.getAsFile()
      if (!file) continue
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
      bitmap.close()
      setSource(canvas)
      return
    }
  }
}

function cropPixels(): { width: number; height: number; pixels: Uint8Array } | null {
  const image = source.value
  const sel = selection.value
  if (!image || !sel || sel.width < 4 || sel.height < 4) return null
  const scale = displayScale.value
  const sx = Math.round(sel.x / scale)
  const sy = Math.round(sel.y / scale)
  const sw = Math.max(1, Math.round(sel.width / scale))
  const sh = Math.max(1, Math.round(sel.height / scale))
  const canvas = document.createElement('canvas')
  canvas.width = sw
  canvas.height = sh
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh)
  const data = context.getImageData(0, 0, sw, sh)
  return { width: sw, height: sh, pixels: new Uint8Array(data.data.buffer) }
}

async function recognize(): Promise<void> {
  const crop = cropPixels()
  if (!crop) {
    toast.warning('請先選取要辨識的區域')
    return
  }
  const taskId = crypto.randomUUID()
  currentTaskId.value = taskId
  recognizing.value = true
  errorText.value = ''
  progressPercent.value = 0
  progressLabel.value = '準備中…'
  resultLatex.value = ''

  try {
    const result = await api.invoke('ocr:recognize', {
      taskId,
      width: crop.width,
      height: crop.height,
      pixels: crop.pixels,
    })
    resultLatex.value = result.latex
    lastElapsed.value = result.elapsedMs
  } catch (error) {
    errorText.value = errorMessage(error)
  } finally {
    recognizing.value = false
    currentTaskId.value = null
    progressPercent.value = 0
  }
}

function cancelRecognition(): void {
  const taskId = currentTaskId.value
  if (taskId) void api.tryInvoke('ocr:cancel', { taskId })
}

function onProgress(event: OcrProgressEvent): void {
  if (event.taskId !== currentTaskId.value) return
  switch (event.stage) {
    case 'preprocessing':
      progressLabel.value = '前處理圖片…'
      progressPercent.value = 4
      break
    case 'recognizing':
      progressLabel.value = `辨識中… ${event.step ?? 0}/${event.maxSteps ?? 0}`
      progressPercent.value = event.maxSteps ? Math.min(95, 5 + ((event.step ?? 0) / event.maxSteps) * 90) : 20
      break
    case 'cancelled':
      progressLabel.value = '已取消'
      break
    default:
      break
  }
}

async function copyLatex(): Promise<void> {
  await navigator.clipboard.writeText(resultLatex.value)
  toast.success('已複製 LaTeX')
}

async function insertResult(): Promise<void> {
  const latex = resultLatex.value.trim()
  if (!latex) return
  const crop = cropPixels()
  await api.tryInvoke('ocr:save-record', {
    latex,
    elapsedMs: lastElapsed.value ?? 0,
    image: crop ? { mimeType: 'image/png', data: await pixelsToPng(crop) } : null,
  })
  if (props.insertMode) emit('insert', latex)
  else emit('create-question', latex)
}

async function pixelsToPng(crop: { width: number; height: number; pixels: Uint8Array }): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = crop.width
  canvas.height = crop.height
  const context = canvas.getContext('2d')
  if (!context) return new Uint8Array()
  const imageData = new ImageData(new Uint8ClampedArray(crop.pixels), crop.width, crop.height)
  context.putImageData(imageData, 0, 0)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return new Uint8Array()
  return new Uint8Array(await blob.arrayBuffer())
}

interface DragState {
  startX: number
  startY: number
}
let drag: DragState | null = null

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function onMouseDown(event: MouseEvent): void {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  drag = {
    startX: clamp(event.clientX - rect.left, 0, displayWidth.value),
    startY: clamp(event.clientY - rect.top, 0, displayHeight.value),
  }
  selection.value = { x: drag.startX, y: drag.startY, width: 0, height: 0 }
}

function onMouseMove(event: MouseEvent): void {
  if (!drag || !selection.value) return
  const wrap = canvasRef.value
  if (!wrap) return
  const rect = wrap.getBoundingClientRect()
  const x = clamp(event.clientX - rect.left, 0, displayWidth.value)
  const y = clamp(event.clientY - rect.top, 0, displayHeight.value)
  selection.value = {
    x: Math.min(drag.startX, x),
    y: Math.min(drag.startY, y),
    width: Math.abs(x - drag.startX),
    height: Math.abs(y - drag.startY),
  }
}

function onMouseUp(): void {
  if (drag && selection.value && (selection.value.width < 6 || selection.value.height < 6)) {
    resetSelection()
  }
  drag = null
}

onMounted(() => {
  unsubscribeProgress = api.on('ocr:progress', onProgress)
  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseup', onMouseUp)
})

onBeforeUnmount(() => {
  unsubscribeProgress?.()
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup', onMouseUp)
})
</script>

<style scoped>
.ocr-workspace {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.ocr-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.toolbar-hint {
  font-size: 12px;
}

.pdf-pager {
  gap: 6px;
}

.ocr-body {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

@media (max-width: 1100px) {
  .ocr-body {
    grid-template-columns: 1fr;
  }
}

.ocr-source {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  overflow: hidden;
}

.source-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 320px;
  padding: 24px;
  color: var(--ink-3);
  border: 1px dashed var(--line-strong);
  margin: 12px;
  border-radius: var(--radius-sm);
}

.source-placeholder-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink-2);
}

.source-stage {
  padding: 12px;
}

.source-canvas-wrap {
  position: relative;
  margin: 0 auto;
  background: var(--canvas-bg);
  border: 1px solid var(--line);
  cursor: crosshair;
  overflow: hidden;
}

.source-canvas {
  display: block;
}

.selection-box {
  position: absolute;
  border: 2px dashed var(--accent);
  background: var(--accent-soft);
  pointer-events: none;
}

.selection-size {
  position: absolute;
  right: -1px;
  bottom: -22px;
  padding: 1px 6px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 10.5px;
  border-radius: 0 0 4px 4px;
  white-space: nowrap;
}

.source-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  font-size: 12px;
}

.ocr-result {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.result-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.latex-area {
  font-size: 12.5px;
  min-height: 110px;
  background: var(--surface);
}

.latex-preview {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.latex-preview-body {
  min-height: 46px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  overflow-x: auto;
}

.progress-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.progress-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-3);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.15s ease;
}

.progress-label {
  font-size: 12px;
}

.ocr-error {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 12.5px;
}

.result-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
