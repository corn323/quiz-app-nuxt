<template>
  <div class="paper-block">
    <template v-if="block.kind === 'title'">
      <div v-if="settings.info.schoolName" class="title-school">{{ settings.info.schoolName }}</div>
      <h1 class="title-main">{{ settings.info.examTitle || '考試試卷' }}</h1>
      <div v-if="infoLine" class="title-info">{{ infoLine }}</div>
      <div v-if="studentLine" class="title-info">{{ studentLine }}</div>
    </template>

    <template v-else-if="block.kind === 'instructions' && settings.info.instructions">
      <div class="instructions">說明：{{ settings.info.instructions }}</div>
    </template>

    <template v-else-if="block.kind === 'section-heading'">
      <div class="section-heading">{{ settings.layout.sectionHeading }}</div>
    </template>

    <template v-else-if="block.kind === 'question' && item">
      <div class="question">
        <div class="stem">
          <span class="q-number">{{ numberLabel }}{{ pointsLabel }}</span>
          <MathRenderer :content="item.snapshot.stem" class="q-content" />
        </div>
        <div
          v-if="item.snapshot.options.length"
          class="options"
          :style="{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }"
        >
          <div v-for="(option, optIndex) in item.snapshot.options" :key="option.id" class="option">
            <span class="opt-label">{{ label(optIndex) }}</span>
            <MathRenderer :content="option.content" inline class="opt-content" />
          </div>
        </div>
      </div>
    </template>

    <template v-else-if="block.kind === 'answers'">
      <div class="answers">
        <div class="answers-title">答案</div>
        <div v-for="(answerItem, index) in exam.items" :key="answerItem.id" class="answer-line">
          <span class="answer-number">{{ questionNumberLabel(index, settings) }}</span>
          <span>{{ answerSummaryText(answerItem.snapshot.answer, answerItem.snapshot.options.map((option) => option.id)) }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Exam, ExamSettings, PaperBlock } from '~~/shared/exam'
import { optionLabel, questionNumberLabel } from '~~/shared/exam'
import { answerSummaryText } from '~~/shared/question'

const props = defineProps<{ block: PaperBlock; exam: Exam; settings: ExamSettings }>()

const item = computed(() => (props.block.kind === 'question' ? props.exam.items[props.block.index] : undefined))
const perRow = computed(() => Math.max(1, Math.min(4, props.settings.layout.optionsPerRow)))

const numberLabel = computed(() =>
  props.block.kind === 'question' ? questionNumberLabel(props.block.index, props.settings) : '',
)

const pointsLabel = computed(() => {
  if (!props.settings.layout.showPoints) return ''
  const points = item.value?.points
  return points !== null && points !== undefined ? `（${points} 分）` : ''
})

function label(index: number): string {
  return optionLabel(index, props.settings)
}

const infoLine = computed(() => {
  const { subject, grade, className, examDate } = props.settings.info
  const parts: string[] = []
  if (subject) parts.push(`科目：${subject}`)
  if (grade) parts.push(`年級：${grade}`)
  if (className) parts.push(`班級：${className}`)
  if (examDate) parts.push(`日期：${examDate}`)
  return parts.join('　')
})

const studentLine = computed(() => {
  const parts: string[] = []
  if (props.settings.info.showStudentName) parts.push('姓名：____________')
  if (props.settings.info.showSeatNumber) parts.push('座號：______')
  return parts.join('　　')
})
</script>

<style scoped>
.paper-block {
  color: var(--paper-ink);
}

.title-school {
  text-align: center;
  font-size: calc(v-bind('settings.typography.bodySize') * 1pt + 2pt);
}

.title-main {
  text-align: center;
  font-size: calc(v-bind('settings.typography.titleSize') * 1pt);
  font-weight: 700;
  margin: 2mm 0 1mm;
}

.title-info {
  text-align: center;
  font-size: calc(v-bind('settings.typography.bodySize') * 1pt);
}

.instructions {
  margin-top: 2mm;
  font-size: calc(v-bind('settings.typography.bodySize') * 1pt - 1pt);
}

.section-heading {
  margin-top: 3mm;
  font-weight: 700;
  font-size: calc(v-bind('settings.typography.bodySize') * 1pt + 1pt);
}

.question {
  padding-bottom: calc(v-bind('settings.typography.questionSpacing') * 1pt);
}

.stem {
  display: flex;
  gap: 1mm;
  font-size: calc(v-bind('settings.typography.bodySize') * 1pt);
  line-height: v-bind('settings.typography.lineSpacing');
}

.q-number {
  font-weight: 700;
  flex-shrink: 0;
}

.q-content {
  flex: 1;
  min-width: 0;
}

.options {
  display: grid;
  column-gap: 4mm;
  row-gap: 0.5mm;
  margin-top: 0.5mm;
  padding-left: v-bind('settings.layout.indentOptions ? "6mm" : "0mm"');
}

.option {
  display: flex;
  gap: 1mm;
  font-size: calc(v-bind('settings.typography.optionSize') * 1pt);
  line-height: v-bind('settings.typography.lineSpacing');
  min-width: 0;
}

.opt-label {
  flex-shrink: 0;
}

.opt-content {
  min-width: 0;
}

.answers {
  margin-top: 2mm;
}

.answers-title {
  font-size: calc(v-bind('settings.typography.titleSize') * 1pt - 4pt);
  font-weight: 700;
  margin-bottom: 2mm;
}

.answer-line {
  display: flex;
  gap: 2mm;
  font-size: calc(v-bind('settings.typography.bodySize') * 1pt);
  line-height: v-bind('settings.typography.lineSpacing');
}

.answer-number {
  min-width: 8mm;
}
</style>
