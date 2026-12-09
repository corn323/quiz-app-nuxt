<template>
  <div v-if="loading" class="page">
    <div class="page-scroll card empty-state">載入題目中…</div>
  </div>
  <div v-else-if="!question" class="page">
    <div class="page-scroll card empty-state">
      <div class="empty-state-title">找不到這道題目</div>
      <div>它可能已被刪除。</div>
      <button class="btn" @click="navigateTo('/questions')">回到題庫</button>
    </div>
  </div>
  <QuestionForm v-else :question="question" @saved="onSaved" />
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { Question } from '~~/shared/question'

const route = useRoute()
const api = useApi()
const toast = useToast()
const question = ref<Question | null>(null)
const loading = ref(true)

function onSaved(): void {
  void navigateTo('/questions')
}

onMounted(async () => {
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    loading.value = false
    return
  }
  try {
    question.value = await api.invoke('questions:get', { id })
  } catch (error) {
    toast.error('無法載入題目', errorMessage(error))
  } finally {
    loading.value = false
  }
})
</script>
