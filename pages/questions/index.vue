<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1 class="page-title">題庫</h1>
        <div class="page-subtitle">{{ total }} 道題目</div>
      </div>
      <div class="row">
        <button class="btn btn-primary" @click="navigateTo('/questions/new')">
          <AppIcon name="plus" :size="14" /> 新增題目
        </button>
      </div>
    </header>

    <div class="page-scroll">
      <div class="filters card">
        <div class="search-wrap">
          <AppIcon name="search" :size="14" />
          <input v-model="searchInput" class="search-input" placeholder="搜尋題目內容、選項、標籤或 LaTeX…" />
          <button v-if="searchInput" class="clear-search" aria-label="清除搜尋" @click="searchInput = ''">
            <AppIcon name="x" :size="12" />
          </button>
        </div>
        <select v-model="typeFilter" class="select filter-select">
          <option :value="null">全部題型</option>
          <option v-for="option in typeOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
        <select v-model="tagFilter" class="select filter-select">
          <option :value="null">全部標籤</option>
          <option v-for="tag in tags" :key="tag.id" :value="tag.name">{{ tag.name }}</option>
        </select>
        <select v-model="subjectFilter" class="select filter-select">
          <option :value="null">全部科目</option>
          <option v-for="subject in subjects" :key="subject.id" :value="subject.id">{{ subject.name }}</option>
        </select>
      </div>

      <div v-if="selectedIds.size > 0" class="selection-bar card">
        <span>已選取 {{ selectedIds.size }} 道題目</span>
        <button class="btn btn-sm" @click="createExamFromSelection">
          <AppIcon name="exam" :size="12" /> 建立考卷
        </button>
        <button class="btn btn-sm btn-danger" @click="deleteSelected">
          <AppIcon name="trash" :size="12" /> 刪除
        </button>
        <button class="btn btn-sm btn-ghost" @click="selectedIds.clear()">清除選取</button>
      </div>

      <div v-if="loading" class="card empty-state">載入題目中…</div>

      <div v-else-if="items.length === 0" class="card empty-state">
        <div class="empty-state-title">{{ hasFilters ? '沒有符合條件的題目' : '題庫還是空的' }}</div>
        <div v-if="hasFilters">請嘗試調整搜尋關鍵字或篩選條件。</div>
        <div v-else>點擊右上角「新增題目」開始建立題庫。</div>
      </div>

      <div v-else class="question-list card">
        <div class="list-head">
          <label class="row select-all">
            <input type="checkbox" :checked="allPageSelected" @change="toggleSelectAll" />
            全選本頁
          </label>
          <span class="muted">第 {{ offset + 1 }}–{{ Math.min(offset + limit, total) }} 筆，共 {{ total }} 筆</span>
        </div>

        <div
          v-for="question in items"
          :key="question.id"
          class="question-row"
          :class="{ 'question-row-selected': selectedIds.has(question.id) }"
          role="button"
          tabindex="0"
          @click="openDetail(question)"
          @keydown.enter.prevent="openDetail(question)"
          @keydown.space.prevent="openDetail(question)"
        >
          <input
            type="checkbox"
            class="row-checkbox"
            :checked="selectedIds.has(question.id)"
            :aria-label="`選取題目 ${question.id}`"
            @click.stop
            @change="toggleSelected(question.id)"
          />
          <span class="badge" :class="typeBadgeClass(question.type)">{{ typeLabel(question.type) }}</span>
          <div class="question-stem">
            <MathRenderer :content="question.stem" />
            <div v-if="question.options.length" class="option-preview">
              <span v-for="(option, index) in question.options.slice(0, 4)" :key="option.id" class="option-chip">
                {{ String.fromCharCode(65 + index) }}. <MathRenderer :content="option.content" />
              </span>
            </div>
          </div>
          <div class="question-tags">
            <span v-for="tag in question.tags.slice(0, 3)" :key="tag" class="badge badge-accent">{{ tag }}</span>
            <span v-if="question.tags.length > 3" class="badge">+{{ question.tags.length - 3 }}</span>
          </div>
          <span class="question-date">{{ formatDate(question.createdAt) }}</span>
          <div class="row-actions" @click.stop>
            <button class="btn btn-sm btn-ghost" title="編輯" @click="navigateTo(`/questions/${question.id}`)">
              <AppIcon name="edit" :size="12" />
            </button>
            <button class="btn btn-sm btn-ghost row-delete" title="刪除" @click="deleteOne(question)">
              <AppIcon name="trash" :size="12" />
            </button>
          </div>
        </div>

        <div v-if="total > limit" class="pagination">
          <button class="btn btn-sm" :disabled="offset === 0" @click="changePage(-1)">上一頁</button>
          <span class="muted">第 {{ Math.floor(offset / limit) + 1 }} / {{ Math.ceil(total / limit) }} 頁</span>
          <button class="btn btn-sm" :disabled="offset + limit >= total" @click="changePage(1)">下一頁</button>
        </div>
      </div>
    </div>

    <AppModal :open="detailOpen" :title="detail ? `題目 #${detail.id}` : '題目'" size="lg" @close="detailOpen = false">
      <div v-if="detail" class="detail-body">
        <div class="row detail-meta">
          <span class="badge" :class="typeBadgeClass(detail.type)">{{ typeLabel(detail.type) }}</span>
          <span v-for="tag in detail.tags" :key="tag" class="badge badge-accent">{{ tag }}</span>
          <span class="spacer"></span>
          <span class="muted">{{ formatDate(detail.createdAt) }}</span>
        </div>

        <div class="detail-section">
          <div class="field-label">題幹</div>
          <MathRenderer :content="detail.stem" />
        </div>

        <div v-if="detail.options.length" class="detail-section">
          <div class="field-label">選項</div>
          <div v-for="(option, index) in detail.options" :key="option.id" class="detail-option">
            <span class="detail-option-label">{{ String.fromCharCode(65 + index) }}.</span>
            <MathRenderer :content="option.content" />
            <AppIcon
              v-if="detail.answer.kind === 'choice' && detail.answer.optionIds.includes(option.id)"
              name="check"
              :size="13"
              class="answer-check"
            />
          </div>
        </div>

        <div class="detail-section">
          <div class="field-label">答案</div>
          <div>{{ answerText(detail) }}</div>
        </div>

        <div v-if="detail.explanation" class="detail-section">
          <div class="field-label">解析</div>
          <MathRenderer :content="detail.explanation" />
        </div>
      </div>
      <template #footer>
        <button class="btn" @click="detailOpen = false">關閉</button>
        <button v-if="detail" class="btn" @click="navigateTo(`/questions/${detail.id}`)">編輯</button>
        <button v-if="detail" class="btn btn-primary" @click="addDetailToExam">加入考卷</button>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Question, QuestionListResult, QuestionType } from '~~/shared/question'
import { QUESTION_TYPE_LABELS, QUESTION_TYPES, answerToPlainText } from '~~/shared/question'
import type { Subject, Tag } from '~~/shared/entities'

const api = useApi()
const toast = useToast()
const confirm = useConfirm()

const items = ref<Question[]>([])
const total = ref(0)
const offset = ref(0)
const limit = 50
const loading = ref(false)

const searchInput = ref('')
const debouncedSearch = ref('')
const typeFilter = ref<QuestionType | null>(null)
const tagFilter = ref<string | null>(null)
const subjectFilter = ref<number | null>(null)

const tags = ref<Tag[]>([])
const subjects = ref<Subject[]>([])

const selectedIds = ref(new Set<number>())
const detail = ref<Question | null>(null)
const detailOpen = ref(false)

const typeOptions = QUESTION_TYPES.map((value) => ({ value, label: QUESTION_TYPE_LABELS[value] }))

const hasFilters = computed(
  () =>
    Boolean(debouncedSearch.value) ||
    typeFilter.value !== null ||
    tagFilter.value !== null ||
    subjectFilter.value !== null,
)

const allPageSelected = computed(() => items.value.length > 0 && items.value.every((question) => selectedIds.value.has(question.id)))

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(searchInput, (value) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = value
    offset.value = 0
    scheduleLoad()
  }, 250)
})

watch([typeFilter, tagFilter, subjectFilter], () => {
  offset.value = 0
  scheduleLoad()
})

let loadScheduled = false
function scheduleLoad(): void {
  if (loadScheduled) return
  loadScheduled = true
  queueMicrotask(() => {
    loadScheduled = false
    void load()
  })
}

async function load(): Promise<void> {
  loading.value = true
  try {
    const result: QuestionListResult = await api.invoke('questions:list', {
      search: debouncedSearch.value || undefined,
      type: typeFilter.value,
      tag: tagFilter.value,
      subjectId: subjectFilter.value,
      offset: offset.value,
      limit,
      sort: 'newest',
    })
    items.value = result.items
    total.value = result.total
  } catch (error) {
    toast.error('無法載入題庫', errorMessage(error))
  } finally {
    loading.value = false
  }
}

async function loadTaxonomy(): Promise<void> {
  try {
    const result = await api.invoke('taxonomy:list', undefined)
    tags.value = result.tags
    subjects.value = result.subjects
  } catch {
    // non-critical
  }
}

function changePage(direction: number): void {
  offset.value = Math.max(0, offset.value + direction * limit)
  void load()
}

function toggleSelected(id: number): void {
  if (selectedIds.value.has(id)) selectedIds.value.delete(id)
  else selectedIds.value.add(id)
}

function toggleSelectAll(): void {
  if (allPageSelected.value) {
    for (const question of items.value) selectedIds.value.delete(question.id)
  } else {
    for (const question of items.value) selectedIds.value.add(question.id)
  }
}

async function deleteOne(question: Question): Promise<void> {
  const confirmed = await confirm({
    title: '刪除題目',
    message: `確定要刪除題目 #${question.id} 嗎？此操作無法復原。`,
    confirmLabel: '刪除',
    danger: true,
  })
  if (!confirmed) return
  try {
    await api.invoke('questions:delete', { ids: [question.id] })
    selectedIds.value.delete(question.id)
    toast.success('題目已刪除')
    await load()
  } catch (error) {
    toast.error('刪除失敗', errorMessage(error))
  }
}

async function deleteSelected(): Promise<void> {
  const ids = [...selectedIds.value]
  const confirmed = await confirm({
    title: '批次刪除題目',
    message: `確定要刪除選取的 ${ids.length} 道題目嗎？此操作無法復原。`,
    confirmLabel: '刪除',
    danger: true,
  })
  if (!confirmed) return
  try {
    const result = await api.invoke('questions:delete', { ids })
    selectedIds.value.clear()
    toast.success(`已刪除 ${result.deleted} 道題目`)
    await load()
  } catch (error) {
    toast.error('刪除失敗', errorMessage(error))
  }
}

function openDetail(question: Question): void {
  detail.value = question
  detailOpen.value = true
}

function createExamFromSelection(): void {
  const ids = [...selectedIds.value]
  navigateTo({ path: '/exams/new', query: { ids: ids.join(',') } })
}

function addDetailToExam(): void {
  if (!detail.value) return
  navigateTo({ path: '/exams/new', query: { ids: String(detail.value.id) } })
}

function typeLabel(type: QuestionType): string {
  return QUESTION_TYPE_LABELS[type]
}

function typeBadgeClass(type: QuestionType): string {
  switch (type) {
    case 'multiple_choice':
      return 'badge-accent'
    case 'true_false':
      return 'badge-warning'
    case 'fill_blank':
      return 'badge-success'
    default:
      return ''
  }
}

function answerText(question: Question): string {
  if (question.answer.kind === 'choice') {
    return question.answer.optionIds
      .map((id) => {
        const index = question.options.findIndex((option) => option.id === id)
        return index >= 0 ? String.fromCharCode(65 + index) : '?'
      })
      .join(', ')
  }
  return answerToPlainText(question.answer)
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' })
  } catch {
    return iso
  }
}

onMounted(async () => {
  await Promise.all([load(), loadTaxonomy()])
})
</script>

<style scoped>
.filters {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 10px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.search-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 220px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink-3);
}

.search-wrap:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.search-input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: 13px;
  font-family: inherit;
}

.clear-search {
  border: none;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
  display: inline-flex;
}

.filter-select {
  width: auto;
  min-width: 130px;
}

.selection-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
  font-size: 13px;
  border-color: var(--accent);
  background: var(--accent-soft);
}

.question-list {
  overflow: hidden;
  margin-bottom: 24px;
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-2);
  font-size: 12px;
}

.select-all {
  gap: 6px;
  font-size: 12px;
  cursor: pointer;
}

.question-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
  content-visibility: auto;
  contain-intrinsic-size: auto 64px;
}

.question-row:last-of-type {
  border-bottom: none;
}

.question-row:hover {
  background: var(--surface-2);
}

.question-row-selected {
  background: var(--accent-soft);
}

.row-checkbox {
  margin: 0;
}

.question-stem {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.option-preview {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 3px;
  color: var(--ink-2);
  font-size: 12px;
}

.option-chip {
  display: inline-flex;
  gap: 3px;
  align-items: center;
  max-width: 220px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.question-tags {
  display: flex;
  gap: 4px;
  max-width: 220px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.question-date {
  font-size: 11.5px;
  color: var(--ink-3);
  min-width: 82px;
  text-align: right;
}

.row-actions {
  display: flex;
  gap: 2px;
}

.row-delete:hover {
  color: var(--danger);
  background: var(--danger-soft);
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 10px;
  border-top: 1px solid var(--line);
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-meta {
  flex-wrap: wrap;
}

.detail-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-option {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
}

.detail-option-label {
  font-weight: 650;
  font-size: 12.5px;
}

.answer-check {
  color: var(--success);
}

@media (max-width: 1200px) {
  .question-date {
    display: none;
  }
}
</style>
