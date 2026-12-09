<template>
  <div class="page">
    <div class="page-scroll">
      <div class="card empty-state">正在建立考卷…</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { createDefaultExamSettings } from '~~/shared/defaults'
import type { ExamItemInput } from '~~/shared/exam'

const route = useRoute()
const api = useApi()
const toast = useToast()

onMounted(async () => {
  try {
    const idsParam = route.query.ids
    const ids =
      typeof idsParam === 'string'
        ? idsParam
            .split(',')
            .map((part) => Number(part))
            .filter((id) => Number.isInteger(id) && id > 0)
        : []

    const templates = (await api.tryInvoke('templates:list', undefined)) ?? []
    const template = templates.find((entry) => entry.isDefault) ?? null
    const settings = template ? structuredClone(template.settings) : createDefaultExamSettings()

    const items: ExamItemInput[] = []
    for (const id of ids) {
      const question = await api.tryInvoke('questions:get', { id })
      if (!question) continue
      items.push({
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

    const exam = await api.invoke('exams:create', {
      title: '未命名考卷',
      templateId: template?.id ?? null,
      settings,
      items,
    })
    await navigateTo(`/exams/${exam.id}`, { replace: true })
  } catch (error) {
    toast.error('無法建立考卷', errorMessage(error))
    await navigateTo('/exams')
  }
})
</script>
