<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1 class="page-title">考卷</h1>
        <div class="page-subtitle">已建立的考卷與草稿</div>
      </div>
      <div class="header-actions">
        <button class="btn btn-ghost" @click="navigateTo('/templates')">
          <AppIcon name="template" :size="14" /> 範本
        </button>
        <button class="btn btn-primary" @click="navigateTo('/exams/new')">
          <AppIcon name="plus" :size="14" /> 建立考卷
        </button>
      </div>
    </header>

    <div class="page-scroll">
      <div v-if="loading" class="card empty-state">載入考卷中…</div>
      <div v-else-if="exams.length === 0" class="card empty-state">
        <div class="empty-state-title">尚未建立任何考卷</div>
        <div>從題庫挑選題目，或直接建立一份空白考卷。</div>
        <button class="btn btn-primary" @click="navigateTo('/exams/new')">建立第一份考卷</button>
      </div>
      <div v-else class="exam-list">
        <div
          v-for="exam in exams"
          :key="exam.id"
          class="card exam-row"
          role="button"
          tabindex="0"
          @click="navigateTo(`/exams/${exam.id}`)"
          @keydown.enter.prevent="navigateTo(`/exams/${exam.id}`)"
          @keydown.space.prevent="navigateTo(`/exams/${exam.id}`)"
        >
          <span class="exam-icon"><AppIcon name="exam" :size="16" /></span>
          <div class="exam-main">
            <div class="exam-title">{{ exam.title }}</div>
            <div class="exam-meta">{{ exam.itemCount }} 道題目 · 更新於 {{ formatDate(exam.updatedAt) }}</div>
          </div>
          <div class="exam-actions" @click.stop>
            <button class="btn btn-sm btn-ghost" title="複製" @click="duplicate(exam.id)">
              <AppIcon name="copy" :size="12" />
            </button>
            <button class="btn btn-sm btn-ghost exam-delete" title="刪除" @click="remove(exam.id, exam.title)">
              <AppIcon name="trash" :size="12" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { ExamSummary } from '~~/shared/exam'

const api = useApi()
const toast = useToast()
const confirm = useConfirm()

const exams = ref<ExamSummary[]>([])
const loading = ref(true)

async function load(): Promise<void> {
  loading.value = true
  try {
    exams.value = await api.invoke('exams:list', undefined)
  } catch (error) {
    toast.error('無法載入考卷', errorMessage(error))
  } finally {
    loading.value = false
  }
}

async function duplicate(id: number): Promise<void> {
  try {
    await api.invoke('exams:duplicate', { id })
    toast.success('考卷已複製')
    await load()
  } catch (error) {
    toast.error('複製失敗', errorMessage(error))
  }
}

async function remove(id: number, title: string): Promise<void> {
  const confirmed = await confirm({
    title: '刪除考卷',
    message: `確定要刪除「${title}」嗎？此操作無法復原。`,
    confirmLabel: '刪除',
    danger: true,
  })
  if (!confirmed) return
  try {
    await api.invoke('exams:delete', { id })
    toast.success('考卷已刪除')
    await load()
  } catch (error) {
    toast.error('刪除失敗', errorMessage(error))
  }
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  } catch {
    return iso
  }
}

onMounted(load)
</script>

<style scoped>
.header-actions {
  display: flex;
  gap: 8px;
}

.exam-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.exam-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  cursor: pointer;
}

.exam-row:hover {
  border-color: var(--accent);
}

.exam-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--accent-soft);
  color: var(--accent-strong);
}

.exam-main {
  flex: 1;
  min-width: 0;
}

.exam-title {
  font-weight: 650;
  font-size: 13.5px;
}

.exam-meta {
  font-size: 12px;
  color: var(--ink-3);
}

.exam-actions {
  display: flex;
  gap: 2px;
}

.exam-delete:hover {
  color: var(--danger);
  background: var(--danger-soft);
}
</style>
