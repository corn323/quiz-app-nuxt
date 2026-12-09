<template>
  <AppModal :open="open" title="編輯題目內容" size="lg" @close="emit('close')">
    <div class="item-editor">
      <div class="field">
        <label class="field-label">題幹</label>
        <ContentEditor v-model="stem" />
      </div>

      <div v-if="type === 'multiple_choice'" class="field">
        <div class="row">
          <label class="field-label">選項</label>
          <div class="spacer"></div>
          <button class="btn btn-sm" @click="addOption"><AppIcon name="plus" :size="12" /> 新增選項</button>
        </div>
        <div class="option-editor-list">
          <div v-for="(option, index) in options" :key="option.id" class="option-editor-row">
            <div class="option-label">
              <input
                type="checkbox"
                :checked="answerOptionIds.includes(option.id)"
                @change="toggleAnswer(option.id)"
              />
              <span>{{ String.fromCharCode(65 + index) }}</span>
            </div>
            <div class="option-editor-content">
              <ContentEditor v-model="option.content" compact />
            </div>
            <button class="btn btn-sm btn-ghost" :disabled="options.length <= 2" @click="removeOption(index)">
              <AppIcon name="trash" :size="12" />
            </button>
          </div>
        </div>
      </div>

      <div class="field">
        <label class="field-label">答案</label>
        <div v-if="type === 'true_false'" class="row">
          <label class="radio-pill" :class="{ 'radio-pill-active': booleanAnswer === 'O' }">
            <input v-model="booleanAnswer" type="radio" value="O" /> ○ 是
          </label>
          <label class="radio-pill" :class="{ 'radio-pill-active': booleanAnswer === 'X' }">
            <input v-model="booleanAnswer" type="radio" value="X" /> × 非
          </label>
        </div>
        <input
          v-else-if="type !== 'multiple_choice'"
          v-model="textAnswer"
          class="input"
          placeholder="參考答案"
        />
        <div v-else class="field-hint">勾選上方選項左側的方框以設定正確答案。</div>
      </div>
    </div>
    <template #footer>
      <button class="btn" @click="emit('close')">取消</button>
      <button class="btn btn-primary" @click="apply">套用</button>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { ref, toRaw } from 'vue'
import type { ExamItemSnapshot } from '~~/shared/exam'
import type { QuestionAnswer, QuestionOption } from '~~/shared/question'
import type { RichContent } from '~~/shared/content'

const props = defineProps<{ open: boolean; snapshot: ExamItemSnapshot }>()
const emit = defineEmits<{ close: []; save: [snapshot: ExamItemSnapshot] }>()

const type = ref(props.snapshot.type)
function cloneData<T>(value: T): T {
  const raw = toRaw(value)
  if (Array.isArray(raw)) return raw.map((entry) => cloneData(entry)) as T
  if (raw && typeof raw === 'object') {
    return Object.fromEntries(
      Object.entries(raw).map(([key, entry]) => [key, cloneData(entry)]),
    ) as T
  }
  return raw
}

const stem = ref<RichContent>(cloneData(props.snapshot.stem))
const options = ref<QuestionOption[]>(cloneData(props.snapshot.options))
const answerOptionIds = ref<string[]>(
  props.snapshot.answer.kind === 'choice' ? [...props.snapshot.answer.optionIds] : [],
)
const booleanAnswer = ref<'O' | 'X'>(props.snapshot.answer.kind === 'boolean' ? props.snapshot.answer.value : 'O')
const textAnswer = ref(props.snapshot.answer.kind === 'text' ? props.snapshot.answer.value : '')

function toggleAnswer(id: string): void {
  answerOptionIds.value = answerOptionIds.value.includes(id)
    ? answerOptionIds.value.filter((entry) => entry !== id)
    : [...answerOptionIds.value, id]
}

function addOption(): void {
  options.value.push({ id: crypto.randomUUID(), content: { version: 1, blocks: [{ type: 'text', text: '' }] } })
}

function removeOption(index: number): void {
  const removed = options.value[index]
  options.value.splice(index, 1)
  if (removed) answerOptionIds.value = answerOptionIds.value.filter((id) => id !== removed.id)
}

function buildAnswer(): QuestionAnswer {
  if (type.value === 'multiple_choice') return { kind: 'choice', optionIds: answerOptionIds.value }
  if (type.value === 'true_false') return { kind: 'boolean', value: booleanAnswer.value }
  return { kind: 'text', value: textAnswer.value }
}

function apply(): void {
  const snapshot: ExamItemSnapshot = {
    stem: stem.value,
    type: type.value,
    options: type.value === 'multiple_choice' ? options.value : [],
    answer: buildAnswer(),
  }
  emit('save', cloneData(snapshot))
  emit('close')
}
</script>

<style scoped>
.item-editor {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.option-editor-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.option-editor-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.option-label {
  display: flex;
  align-items: center;
  gap: 5px;
  padding-top: 8px;
  font-size: 12.5px;
  font-weight: 650;
  min-width: 34px;
}

.option-editor-content {
  flex: 1;
  min-width: 0;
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
</style>
