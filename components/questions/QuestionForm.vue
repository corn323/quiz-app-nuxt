<template>
  <div class="question-form">
    <header class="page-header">
      <div>
        <h1 class="page-title">{{ isEdit ? '編輯題目' : '新增題目' }}</h1>
        <div class="page-subtitle">{{ isEdit ? `題目 #${question?.id}` : '建立文字與數學公式混合的題目' }}</div>
      </div>
      <div class="row">
        <span v-if="dirty" class="badge badge-warning">未儲存</span>
        <button class="btn" @click="cancel">取消</button>
        <button class="btn btn-primary" :disabled="saving" @click="save('return')">
          <AppIcon name="save" :size="14" />
          {{ saving ? '儲存中…' : isEdit ? '儲存變更' : '儲存題目' }}
        </button>
      </div>
    </header>

    <div class="page-scroll form-scroll">
      <section class="card form-section">
        <div class="section-head">
          <h2 class="section-title">題目內容</h2>
          <button class="btn btn-sm" @click="ocrOpen = true">
            <AppIcon name="scan" :size="13" /> 從 OCR 匯入公式
          </button>
        </div>
        <div class="field">
          <label class="field-label">題幹</label>
          <ContentEditor v-model="stem" autofocus placeholder="輸入題目文字，或加入數學公式區塊…" />
        </div>
      </section>

      <section class="card form-section">
        <div class="section-head">
          <h2 class="section-title">題型與答案</h2>
          <div class="type-switch" role="tablist" aria-label="題型">
            <button v-for="option in typeOptions" :key="option.value" class="type-tab"
              :class="{ 'type-tab-active': type === option.value }" role="tab" :aria-selected="type === option.value"
              @click="changeType(option.value)">
              {{ option.label }}
            </button>
          </div>
        </div>

        <div v-if="type === 'multiple_choice'" class="field">
          <div class="row">
            <label class="field-label">選項</label>
            <div class="spacer"></div>
            <button class="btn btn-sm" :disabled="options.length >= 26" @click="addOption">
              <AppIcon name="plus" :size="12" /> 新增選項
            </button>
          </div>
          <div class="options-list">
            <div v-for="(option, index) in options" :key="option.id" class="option-row">
              <div class="option-label">
                <input type="checkbox" :checked="answerOptionIds.includes(option.id)"
                  :aria-label="`設為答案 ${optionLabel(index)}`" @change="toggleAnswer(option.id)" />
                <span>{{ optionLabel(index) }}</span>
              </div>
              <div class="option-editor">
                <ContentEditor v-model="option.content" compact placeholder="選項內容…" />
              </div>
              <button class="btn btn-sm btn-ghost" :disabled="options.length <= 2" title="刪除選項"
                @click="removeOption(index)">
                <AppIcon name="trash" :size="12" />
              </button>
            </div>
          </div>
          <div class="field-hint">勾選左側方框以標記正確答案（可多選）。</div>
        </div>

        <div v-else-if="type === 'true_false'" class="field">
          <label class="field-label">答案</label>
          <div class="row">
            <label class="radio-pill" :class="{ 'radio-pill-active': booleanAnswer === 'O' }">
              <input v-model="booleanAnswer" type="radio" value="O" /> ○ 是
            </label>
            <label class="radio-pill" :class="{ 'radio-pill-active': booleanAnswer === 'X' }">
              <input v-model="booleanAnswer" type="radio" value="X" /> × 非
            </label>
          </div>
        </div>

        <div v-else class="field">
          <label class="field-label">參考答案</label>
          <textarea v-model="textAnswer" class="textarea" rows="2" placeholder="輸入答案，可包含 LaTeX…"></textarea>
        </div>
      </section>

      <section class="card form-section">
        <h2 class="section-title">分類與標籤</h2>
        <div class="field">
          <label class="field-label">科目</label>
          <select v-model="subjectId" class="select">
            <option :value="null">未分類</option>
            <option v-for="subject in taxonomy.subjects" :key="subject.id" :value="subject.id">
              {{ subject.name }}
            </option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">標籤</label>
          <TagInput v-model="tags" :available="taxonomy.tags.map((tag) => tag.name)" />
          <span class="field-hint">標籤有助於日後搜尋與分類。</span>
        </div>
      </section>

      <section class="card form-section">
        <h2 class="section-title">解析（選填）</h2>
        <ContentEditor v-model="explanation" placeholder="解題說明、補充公式…" />
      </section>

      <div v-if="validationErrors.length > 0" class="validation-box" role="alert">
        <AppIcon name="alert" :size="14" />
        <ul>
          <li v-for="error in validationErrors" :key="error">{{ error }}</li>
        </ul>
      </div>

      <div class="form-footer">
        <template v-if="isEdit">
          <button class="btn btn-primary btn-lg" :disabled="saving" @click="save('return')">
            {{ saving ? '儲存中…' : '儲存變更' }}
          </button>
        </template>
        <template v-else>
          <button class="btn btn-lg" :disabled="saving" @click="save('next')">
            {{ saving ? '儲存中…' : '儲存並新增下一題' }}
          </button>
          <button class="btn btn-primary btn-lg" :disabled="saving" @click="save('return')">
            {{ saving ? '儲存中…' : '儲存並返回題庫' }}
          </button>
        </template>
      </div>
    </div>

    <AppModal :open="ocrOpen" title="OCR 公式辨識" size="xl" @close="ocrOpen = false">
      <OcrWorkspace insert-mode @insert="insertFromOcr" />
    </AppModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import type { Question, QuestionAnswer, QuestionOption, QuestionType } from '~~/shared/question'
import { QUESTION_TYPE_LABELS } from '~~/shared/question'
import type { RichContent } from '~~/shared/content'
import { emptyContent, isEmptyContent, normalizeLatex } from '~~/shared/content'
import type { Subject, Tag } from '~~/shared/entities'

const props = defineProps<{ question?: Question | null; initialStem?: RichContent | null }>()
const emit = defineEmits<{ saved: [question: Question, action: 'return' | 'next'] }>()

const api = useApi()
const toast = useToast()
const confirm = useConfirm()

const isEdit = computed(() => Boolean(props.question?.id))

function newOptionId(): string {
  return crypto.randomUUID()
}

function makeOption(): QuestionOption {
  return { id: newOptionId(), content: emptyContent() }
}

const type = ref<QuestionType>(props.question?.type ?? 'multiple_choice')
const stem = ref<RichContent>(props.question?.stem ?? props.initialStem ?? emptyContent())
const options = ref<QuestionOption[]>(
  props.question?.options.length ? props.question.options.map((option) => ({ ...option })) : [makeOption(), makeOption(), makeOption(), makeOption()],
)
const answerOptionIds = ref<string[]>(
  props.question?.answer.kind === 'choice' ? [...props.question.answer.optionIds] : [],
)
const booleanAnswer = ref<'O' | 'X'>(props.question?.answer.kind === 'boolean' ? props.question.answer.value : 'O')
const textAnswer = ref<string>(props.question?.answer.kind === 'text' ? props.question.answer.value : '')
const tags = ref<string[]>(props.question?.tags ?? [])
const subjectId = ref<number | null>(props.question?.subjectId ?? null)
const explanation = ref<RichContent>(props.question?.explanation ?? emptyContent())

const taxonomy = ref<{ subjects: Subject[]; tags: Tag[] }>({ subjects: [], tags: [] })
const saving = ref(false)
const ocrOpen = ref(false)
const attempted = ref(false)

function formSnapshot(): string {
  return JSON.stringify({
    type: type.value,
    stem: stem.value,
    options: options.value,
    answer: buildAnswer(),
    explanation: explanation.value,
    tags: tags.value,
    subjectId: subjectId.value,
  })
}

const baseline = ref(formSnapshot())
const dirty = computed(() => baseline.value !== formSnapshot())

const typeOptions = (Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((value) => ({
  value,
  label: QUESTION_TYPE_LABELS[value],
}))

function optionLabel(index: number): string {
  return String.fromCharCode(65 + index)
}

function changeType(next: QuestionType): void {
  type.value = next
  if (next === 'multiple_choice' && options.value.length < 2) {
    options.value = [makeOption(), makeOption()]
  }
}

function addOption(): void {
  options.value.push(makeOption())
}

function removeOption(index: number): void {
  const removed = options.value[index]
  options.value.splice(index, 1)
  if (removed) answerOptionIds.value = answerOptionIds.value.filter((id) => id !== removed.id)
}

function toggleAnswer(optionId: string): void {
  if (answerOptionIds.value.includes(optionId)) {
    answerOptionIds.value = answerOptionIds.value.filter((id) => id !== optionId)
  } else {
    answerOptionIds.value = [...answerOptionIds.value, optionId]
  }
}

function insertFromOcr(latex: string): void {
  stem.value = {
    version: 1,
    blocks: [...stem.value.blocks, { type: 'display_math', latex: normalizeLatex(latex) }],
  }
  ocrOpen.value = false
  toast.success('已將辨識結果插入題幹，請確認內容正確')
}

const validationErrors = computed(() => {
  if (!attempted.value) return []
  const errors: string[] = []
  if (isEmptyContent(stem.value)) {
    errors.push('請輸入題幹內容')
  }
  if (type.value === 'multiple_choice') {
    const filled = options.value.filter((option) => !isEmptyContent(option.content))
    if (filled.length < 2) errors.push('選擇題至少需要兩個選項')
    if (answerOptionIds.value.length === 0) errors.push('請勾選正確答案')
  }
  if ((type.value === 'fill_blank' || type.value === 'short_answer') && !textAnswer.value.trim()) {
    errors.push('請輸入參考答案')
  }
  return errors
})

function buildAnswer(): QuestionAnswer {
  switch (type.value) {
    case 'multiple_choice':
      return { kind: 'choice', optionIds: answerOptionIds.value }
    case 'true_false':
      return { kind: 'boolean', value: booleanAnswer.value }
    default:
      return { kind: 'text', value: textAnswer.value }
  }
}

async function save(action: 'return' | 'next' = 'return'): Promise<void> {
  if (saving.value) return
  attempted.value = true
  if (validationErrors.value.length > 0) {
    toast.warning('請先修正表單中的問題')
    return
  }
  saving.value = true
  try {
    const payload = {
      type: type.value,
      stem: stem.value,
      options: type.value === 'multiple_choice' ? options.value : [],
      answer: buildAnswer(),
      explanation: isEmptyContent(explanation.value) ? null : explanation.value,
      tags: tags.value,
      subjectId: subjectId.value,
    }
    // Vue reactive objects contain proxies, which cannot be structured-cloned by the API layer.
    const plainPayload = JSON.parse(JSON.stringify(payload))
    const saved = props.question
      ? await api.invoke('questions:update', { id: props.question.id, data: plainPayload })
      : await api.invoke('questions:create', plainPayload)
    baseline.value = formSnapshot()
    if (!props.question && action === 'next') {
      resetForNextQuestion()
      toast.success('題目已新增，可以繼續建立下一題')
    } else {
      toast.success(isEdit.value ? '題目已更新' : '題目已新增')
      emit('saved', saved, action)
    }
  } catch (error) {
    // Keep the form untouched so nothing typed is lost.
    toast.error('儲存失敗', errorMessage(error))
  } finally {
    saving.value = false
  }
}

function resetForNextQuestion(): void {
  stem.value = emptyContent()
  options.value = [makeOption(), makeOption(), makeOption(), makeOption()]
  answerOptionIds.value = []
  booleanAnswer.value = 'O'
  textAnswer.value = ''
  explanation.value = emptyContent()
  attempted.value = false
  baseline.value = formSnapshot()
}

let leavingConfirmed = false

async function cancel(): Promise<void> {
  if (dirty.value) {
    const confirmed = await confirm({
      title: '放棄未儲存的變更？',
      message: '這道題目還有尚未儲存的內容。要放棄變更並離開嗎？',
      confirmLabel: '放棄變更',
      danger: true,
    })
    if (!confirmed) return
    leavingConfirmed = true
  }
  await navigateTo('/questions')
}

onBeforeRouteLeave(async () => {
  if (leavingConfirmed) return true
  if (!dirty.value) return true
  return await confirm({
    title: '放棄未儲存的變更？',
    message: '這道題目還有尚未儲存的內容。要放棄變更並離開嗎？',
    confirmLabel: '放棄變更',
    danger: true,
  })
})

onMounted(async () => {
  try {
    taxonomy.value = await api.invoke('taxonomy:list', undefined)
  } catch {
    // taxonomy is optional for editing
  }
})
</script>

<style scoped>
.question-form {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.form-scroll {
  max-width: 920px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-section {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.section-title {
  font-size: 14px;
  font-weight: 650;
}

.type-switch {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.type-tab {
  height: 26px;
  padding: 0 12px;
  border: none;
  border-radius: 4px;
  background: transparent;
  font-size: 12.5px;
  color: var(--ink-2);
  cursor: pointer;
}

.type-tab-active {
  background: var(--surface);
  color: var(--ink);
  font-weight: 600;
  box-shadow: var(--shadow-1);
}

.options-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.option-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.option-label {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 7px;
  font-weight: 650;
  font-size: 12.5px;
  min-width: 34px;
}

.option-editor {
  flex: 1;
  min-width: 0;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.grid-3 {
  display: grid;
  grid-template-columns: 140px 1fr;
  gap: 10px;
}

.radio-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 14px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 13px;
}

.radio-pill input {
  display: none;
}

.radio-pill-active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-weight: 600;
}

.validation-box {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--danger-line);
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 12.5px;
}

.validation-box ul {
  margin: 0;
  padding-left: 16px;
}

.form-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 4px 0 20px;
}
</style>
