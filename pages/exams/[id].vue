<template>
  <div class="page">
    <header class="page-header exam-header">
      <button class="btn btn-ghost" title="回到考卷列表" @click="navigateTo('/exams')">
        <AppIcon name="arrow-left" :size="14" />
      </button>
      <input v-model="title" class="title-input" aria-label="考卷標題" />
      <span v-if="dirty" class="badge badge-warning">未儲存</span>
      <div class="spacer"></div>
      <select v-model="selectedTemplateId" class="select template-select" aria-label="套用範本">
        <option :value="null">不套用範本</option>
        <option v-for="template in templates" :key="template.id" :value="template.id">{{ template.name }}</option>
      </select>
      <button class="btn" :disabled="selectedTemplateId === null" @click="applyTemplate">套用範本</button>
      <button class="btn btn-primary" :disabled="saving" @click="save">
        <AppIcon name="save" :size="13" /> {{ saving ? '儲存中…' : '儲存' }}
      </button>
    </header>

    <div class="tab-bar">
      <button class="tab" :class="{ 'tab-active': tab === 'edit' }" @click="tab = 'edit'">編輯題目與排版</button>
      <button class="tab" :class="{ 'tab-active': tab === 'preview' }" @click="tab = 'preview'">預覽與匯出</button>
    </div>

    <div v-if="loading" class="page-scroll">
      <div class="card empty-state">載入考卷中…</div>
    </div>

    <div v-else-if="!exam" class="page-scroll">
      <div class="card empty-state">
        <div class="empty-state-title">找不到這份考卷</div>
        <button class="btn" @click="navigateTo('/exams')">回到考卷列表</button>
      </div>
    </div>

    <div v-else class="editor-body">
      <div v-if="tab === 'edit'" class="edit-layout">
        <section class="items-pane">
          <div class="items-toolbar">
            <button class="btn" @click="openPicker">
              <AppIcon name="plus" :size="13" /> 從題庫新增題目
            </button>
            <button class="btn" :disabled="items.length < 2" @click="shuffleItems">
              <AppIcon name="shuffle" :size="13" /> 隨機排序
            </button>
            <div class="spacer"></div>
            <span class="muted">{{ items.length }} 題</span>
          </div>

          <div v-if="items.length === 0" class="card empty-state">
            <div class="empty-state-title">考卷還沒有題目</div>
            <div>點擊「從題庫新增題目」開始組合考卷。</div>
          </div>

          <div v-else class="item-list">
            <div v-for="(item, index) in items" :key="item.key" class="card item-card">
              <div class="item-head">
                <span class="item-number">{{ index + 1 }}</span>
                <span class="badge">{{ typeLabel(item.snapshot.type) }}</span>
                <label class="points-field">
                  配分
                  <input v-model.number="item.points" class="input points-input" type="number" min="0" step="0.5" placeholder="–" />
                </label>
                <div class="spacer"></div>
                <button class="btn btn-sm btn-ghost" title="上移" :disabled="index === 0" @click="moveItem(index, -1)">
                  <AppIcon name="arrow-up" :size="12" />
                </button>
                <button class="btn btn-sm btn-ghost" title="下移" :disabled="index === items.length - 1" @click="moveItem(index, 1)">
                  <AppIcon name="arrow-down" :size="12" />
                </button>
                <button class="btn btn-sm btn-ghost" title="打亂選項" @click="shuffleOptions(index)">
                  <AppIcon name="shuffle" :size="12" />
                </button>
                <button class="btn btn-sm btn-ghost" title="編輯內容" @click="editingIndex = index">
                  <AppIcon name="edit" :size="12" />
                </button>
                <button class="btn btn-sm btn-ghost item-remove" title="移除" @click="removeItem(index)">
                  <AppIcon name="trash" :size="12" />
                </button>
              </div>
              <div class="item-stem">
                <MathRenderer :content="item.snapshot.stem" />
              </div>
              <div v-if="item.snapshot.options.length" class="item-options">
                <span v-for="(option, optIndex) in item.snapshot.options" :key="option.id" class="item-option">
                  <span class="item-option-label">{{ String.fromCharCode(65 + optIndex) }}.</span>
                  <MathRenderer :content="option.content" inline />
                </span>
              </div>
            </div>
          </div>
        </section>

        <aside class="settings-pane">
          <div class="settings-head">
            <span class="field-label">排版設定</span>
            <button class="btn btn-sm btn-ghost" @click="resetSettings">重設</button>
          </div>
          <ExamSettingsPanel v-model="settings" />
        </aside>
      </div>

      <div v-else class="preview-layout">
        <div class="preview-toolbar">
          <span class="muted">版面分頁與匯出的 DOCX 使用相同的頁面尺寸、邊界與字級設定。</span>
          <div class="spacer"></div>
          <button class="btn btn-primary" @click="exportDocx">
            <AppIcon name="download" :size="13" /> 匯出 DOCX
          </button>
        </div>
        <div class="preview-pane">
          <ExamPaperPreview :exam="previewExam" @update:page-breaks="pageBreaks = $event" />
        </div>
      </div>
    </div>

    <AppModal :open="pickerOpen" title="從題庫加入題目" size="lg" @close="pickerOpen = false">
      <div class="picker">
        <input v-model="pickerSearch" class="input" placeholder="搜尋題目…" @input="debouncedPickerLoad" />
        <div v-if="pickerLoading" class="empty-state">搜尋中…</div>
        <div v-else-if="pickerResults.length === 0" class="empty-state">沒有找到題目</div>
        <div v-else class="picker-list">
          <label v-for="question in pickerResults" :key="question.id" class="picker-row">
            <input
              type="checkbox"
              :checked="pickerSelected.has(question.id)"
              @change="togglePicker(question.id)"
            />
            <div class="picker-content">
              <div class="picker-heading">
                <span class="badge">{{ typeLabel(question.type) }}</span>
                <span v-for="tag in question.tags.slice(0, 2)" :key="tag" class="badge badge-accent">{{ tag }}</span>
              </div>
              <div class="picker-stem"><MathRenderer :content="question.stem" /></div>
              <div v-if="question.options.length" class="picker-options">
                <span v-for="(option, optIndex) in question.options" :key="option.id" class="picker-option">
                  <span class="item-option-label">{{ String.fromCharCode(65 + optIndex) }}.</span>
                  <MathRenderer :content="option.content" inline />
                </span>
              </div>
            </div>
          </label>
        </div>
      </div>
      <template #footer>
        <button class="btn" @click="pickerOpen = false">取消</button>
        <button class="btn btn-primary" :disabled="pickerSelected.size === 0" @click="addPickedQuestions">
          加入 {{ pickerSelected.size }} 題
        </button>
      </template>
    </AppModal>

    <ExamItemEditor
      v-if="editingItem"
      :key="editingItem.key"
      :open="true"
      :snapshot="editingItem.snapshot"
      @close="editingIndex = null"
      @save="saveItemEdit"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import type { Exam, ExamItemSnapshot, ExamSettings } from '~~/shared/exam'
import { createDefaultExamSettings } from '~~/shared/defaults'
import type { ExamTemplate } from '~~/shared/exam'
import type { Question, QuestionType } from '~~/shared/question'
import { QUESTION_TYPE_LABELS } from '~~/shared/question'

interface EditorItem {
  key: string
  questionId: number | null
  points: number | null
  snapshot: ExamItemSnapshot
}

const route = useRoute()
const api = useApi()
const toast = useToast()
const confirm = useConfirm()

const exam = ref<Exam | null>(null)
const loading = ref(true)
const saving = ref(false)
const title = ref('')
const settings = ref<ExamSettings>(createDefaultExamSettings())
const items = ref<EditorItem[]>([])
const selectedTemplateId = ref<number | null>(null)
const templates = ref<ExamTemplate[]>([])
const tab = ref<'edit' | 'preview'>('edit')
const pageBreaks = ref<number[]>([])
const savedSnapshot = ref('')

const pickerOpen = ref(false)
const pickerSearch = ref('')
const pickerResults = ref<Question[]>([])
const pickerSelected = ref(new Set<number>())
const pickerLoading = ref(false)
const editingIndex = ref<number | null>(null)
const editingItem = computed(() => (editingIndex.value === null ? null : (items.value[editingIndex.value] ?? null)))

const examId = computed(() => Number(route.params.id))

function serialize(): string {
  return JSON.stringify({
    title: title.value,
    settings: settings.value,
    templateId: selectedTemplateId.value,
    items: items.value.map((item) => ({ questionId: item.questionId, points: item.points, snapshot: item.snapshot })),
  })
}

const dirty = computed(() => savedSnapshot.value !== '' && serialize() !== savedSnapshot.value)

const previewExam = computed<Exam>(() => ({
  id: exam.value?.id ?? 0,
  title: title.value,
  templateId: selectedTemplateId.value,
  settings: settings.value,
  items: items.value.map((item, index) => ({
    id: index + 1,
    examId: exam.value?.id ?? 0,
    orderIndex: index,
    questionId: item.questionId,
    points: item.points,
    snapshot: item.snapshot,
  })),
  createdAt: exam.value?.createdAt ?? '',
  updatedAt: exam.value?.updatedAt ?? '',
}))

function typeLabel(type: QuestionType): string {
  return QUESTION_TYPE_LABELS[type]
}

function toEditorItems(source: Exam): EditorItem[] {
  return source.items.map((item) => ({
    key: crypto.randomUUID(),
    questionId: item.questionId,
    points: item.points,
    snapshot: structuredClone(item.snapshot),
  }))
}

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = await api.invoke('exams:get', { id: examId.value })
    exam.value = result
    if (result) {
      title.value = result.title
      settings.value = result.settings
      selectedTemplateId.value = result.templateId
      items.value = toEditorItems(result)
      savedSnapshot.value = serialize()
    }
    templates.value = (await api.tryInvoke('templates:list', undefined)) ?? []
  } catch (error) {
    toast.error('無法載入考卷', errorMessage(error))
  } finally {
    loading.value = false
  }
}

async function save(): Promise<void> {
  if (!exam.value) return
  saving.value = true
  title.value = title.value.trim() || '未命名考卷'
  try {
    const data = JSON.parse(serialize())
    await api.invoke('exams:update', {
      id: exam.value.id,
      data,
    })
    savedSnapshot.value = serialize()
    toast.success('考卷已儲存')
  } catch (error) {
    toast.error('儲存失敗', errorMessage(error))
  } finally {
    saving.value = false
  }
}

async function applyTemplate(): Promise<void> {
  const template = templates.value.find((entry) => entry.id === selectedTemplateId.value)
  if (!template) return
  if (dirty.value) {
    const confirmed = await confirm({
      title: '套用範本',
      message: '目前的修改尚未儲存，套用範本會覆蓋排版設定。要繼續嗎？',
      confirmLabel: '套用',
    })
    if (!confirmed) return
  }
  settings.value = JSON.parse(JSON.stringify(template.settings)) as ExamSettings
}

function resetSettings(): void {
  settings.value = createDefaultExamSettings()
}

function moveItem(index: number, delta: number): void {
  const target = index + delta
  const current = items.value[index]
  const other = items.value[target]
  if (!current || !other) return
  items.value[index] = other
  items.value[target] = current
}

function removeItem(index: number): void {
  items.value.splice(index, 1)
}

function shuffleArray<T>(array: T[]): T[] {
  const result = [...array]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const current = result[i] as T
    result[i] = result[j] as T
    result[j] = current
  }
  return result
}

function shuffleItems(): void {
  items.value = shuffleArray(items.value)
}

function shuffleOptions(index: number): void {
  const item = items.value[index]
  if (!item) return
  item.snapshot = { ...item.snapshot, options: shuffleArray(item.snapshot.options) }
}

function saveItemEdit(snapshot: ExamItemSnapshot): void {
  const index = editingIndex.value
  if (index === null) return
  const item = items.value[index]
  if (item) item.snapshot = snapshot
}

let pickerTimer: ReturnType<typeof setTimeout> | null = null

function debouncedPickerLoad(): void {
  if (pickerTimer) clearTimeout(pickerTimer)
  pickerTimer = setTimeout(() => void loadPicker(), 250)
}

async function loadPicker(): Promise<void> {
  pickerLoading.value = true
  try {
    const result = await api.invoke('questions:list', {
      search: pickerSearch.value || undefined,
      limit: 60,
      sort: 'newest',
    })
    pickerResults.value = await Promise.all(result.items.map(async (question) => {
      try {
        return (await api.invoke('questions:get', { id: question.id })) ?? question
      } catch {
        return question
      }
    }))
  } catch (error) {
    toast.error('無法搜尋題庫', errorMessage(error))
  } finally {
    pickerLoading.value = false
  }
}

function openPicker(): void {
  pickerOpen.value = true
  pickerSelected.value.clear()
  void loadPicker()
}

function togglePicker(id: number): void {
  if (pickerSelected.value.has(id)) pickerSelected.value.delete(id)
  else pickerSelected.value.add(id)
}

async function addPickedQuestions(): Promise<void> {
  const ids = [...pickerSelected.value]
  try {
    for (const id of ids) {
      const question = await api.invoke('questions:get', { id })
      if (!question) continue
      items.value.push({
        key: crypto.randomUUID(),
        questionId: question.id,
        points: null,
        snapshot: {
          stem: question.stem,
          type: question.type,
          options: question.options,
          answer: question.answer,
        },
      })
    }
    pickerOpen.value = false
    toast.success(`已加入 ${ids.length} 道題目`)
  } catch (error) {
    toast.error('加入題目失敗', errorMessage(error))
  }
}

async function exportDocx(): Promise<void> {
  try {
    if (tab.value !== 'preview') {
      tab.value = 'preview'
      await new Promise((resolve) => setTimeout(resolve, 800))
    }
    // Computed values and nested settings are Vue proxies; structuredClone cannot clone them.
    const exportExam = JSON.parse(JSON.stringify(previewExam.value)) as Exam
    const saved = await exportExamDocx(exportExam, [...pageBreaks.value])
    if (saved) toast.success('考卷已匯出為 DOCX')
  } catch (error) {
    toast.error('匯出失敗', errorMessage(error))
  }
}

onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  return await confirm({
    title: '放棄未儲存的變更？',
    message: '這份考卷還有尚未儲存的變更。要放棄變更並離開嗎？',
    confirmLabel: '放棄變更',
    danger: true,
  })
})

onMounted(load)
</script>

<style scoped>
.exam-header {
  gap: 10px;
}

.title-input {
  min-width: 200px;
  max-width: 360px;
  height: 32px;
  padding: 4px 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: 16px;
  font-weight: 650;
  color: var(--ink);
}

.title-input:hover,
.title-input:focus {
  border-color: var(--line-strong);
  background: var(--surface);
  outline: none;
}

.template-select {
  width: 170px;
}

.tab-bar {
  display: flex;
  gap: 2px;
  padding: 6px 28px 0;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
}

.tab {
  height: 30px;
  padding: 0 14px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
}

.tab-active {
  color: var(--accent-strong);
  border-bottom-color: var(--accent);
  font-weight: 600;
}

.editor-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.edit-layout {
  flex: 1;
  min-height: 0;
  display: flex;
}

.items-pane {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 14px 20px 28px;
}

.settings-pane {
  width: 344px;
  min-width: 344px;
  overflow-y: auto;
  border-left: 1px solid var(--line);
  background: var(--surface-2);
  padding: 12px;
}

.settings-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.items-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.item-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.item-card {
  padding: 10px 12px;
}

.item-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.item-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--ink);
  color: var(--bg);
  font-size: 11.5px;
  font-weight: 700;
}

.points-field {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: 6px;
  font-size: 11.5px;
  color: var(--ink-3);
}

.points-input {
  width: 62px;
  min-height: 24px;
  height: 24px;
  padding: 1px 6px;
  font-size: 12px;
}

.item-stem {
  margin-top: 6px;
  font-size: 13px;
}

.item-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-2);
}

.item-option {
  display: inline-flex;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
  max-width: 100%;
}

.item-option-label {
  flex-shrink: 0;
}

.item-remove:hover {
  color: var(--danger);
  background: var(--danger-soft);
}

.preview-layout {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.preview-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 20px;
  border-bottom: 1px solid var(--line);
  font-size: 12px;
}

.preview-pane {
  flex: 1;
  min-height: 0;
  display: flex;
  background: var(--surface-3);
}

.preview-pane > * {
  flex: 1;
}

.picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.picker-list {
  display: flex;
  flex-direction: column;
  max-height: 46vh;
  overflow-y: auto;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}

.picker-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 10px;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
  font-size: 12.5px;
}

.picker-row:last-child {
  border-bottom: none;
}

.picker-row:hover {
  background: var(--surface-2);
}

 .picker-content {
  flex: 1;
  min-width: 0;
}

.picker-heading {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 4px;
}

.picker-stem {
  min-width: 0;
  overflow: visible;
  white-space: normal;
}

.picker-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px 12px;
  margin-top: 5px;
  color: var(--ink-2);
}

.picker-option {
  display: flex;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
  overflow-wrap: anywhere;
}

:global(.ML__keyboard) {
  position: fixed !important;
  z-index: 2147483647 !important;
}
</style>
