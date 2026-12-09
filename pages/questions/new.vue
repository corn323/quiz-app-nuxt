<template>
  <QuestionForm :initial-stem="initialStem" @saved="onSaved" />
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { RichContent } from '~~/shared/content'
import type { Question } from '~~/shared/question'

const { takePendingStem } = usePendingDraft()
const initialStem = ref<RichContent | null>(null)

function onSaved(_question: Question, action: 'return' | 'next'): void {
  // "next" is handled inside the form (it resets for another question).
  if (action === 'return') void navigateTo('/questions')
}

onMounted(() => {
  initialStem.value = takePendingStem()
})
</script>
