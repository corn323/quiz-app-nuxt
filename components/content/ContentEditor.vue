<template>
  <div ref="rootRef" class="content-editor" :class="{ compact }">
    <div v-if="blocks.length === 0" class="content-empty">
      <span class="muted">{{ placeholder }}</span>
    </div>

    <div v-for="(block, index) in blocks" :key="index" class="block-row" :class="`block-${block.type}`">
      <div class="block-controls">
        <span class="block-type" :title="blockLabel(block)">
          {{ blockShortLabel(block) }}
        </span>
        <button class="icon-btn" title="上移" :disabled="index === 0" @click="move(index, -1)">
          <AppIcon name="arrow-up" :size="12" />
        </button>
        <button class="icon-btn" title="下移" :disabled="index === blocks.length - 1" @click="move(index, 1)">
          <AppIcon name="arrow-down" :size="12" />
        </button>
        <button class="icon-btn icon-danger" title="刪除區塊" @click="removeBlock(index)">
          <AppIcon name="trash" :size="12" />
        </button>
      </div>

      <div class="block-body">
        <textarea
          v-if="block.type === 'text'"
          class="input block-textarea"
          :value="block.text"
          placeholder="輸入文字…"
          rows="1"
          @input="updateText(index, $event)"
        ></textarea>

        <div v-else-if="block.type === 'inline_math' || block.type === 'display_math'" class="math-block">
          <MathInput :model-value="block.latex" placeholder="輸入 LaTeX 公式…" @update:model-value="updateMath(index, $event)" />
          <label class="math-mode">
            <select
              class="select math-mode-select"
              :value="block.type"
              @change="changeMathType(index, $event)"
            >
              <option value="inline_math">行內公式</option>
              <option value="display_math">獨立公式</option>
            </select>
          </label>
          <span v-if="block.latex" class="math-preview">
            <MathRenderer :content="{ version: 1, blocks: [block] }" />
          </span>
        </div>

        <div v-else-if="block.type === 'image'" class="image-block">
          <AssetImage :asset-id="block.assetId" :alt="block.alt" />
          <span class="muted">{{ block.alt || '圖片' }}</span>
        </div>
      </div>
    </div>

    <div class="block-actions">
      <button class="btn btn-sm" @click="addBlock('text')">
        <AppIcon name="plus" :size="12" /> 文字
      </button>
      <button class="btn btn-sm" @click="addBlock('display_math')">
        <AppIcon name="plus" :size="12" /> 公式
      </button>
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { ContentBlock, RichContent } from '~~/shared/content'
import { CONTENT_VERSION, emptyContent } from '~~/shared/content'

const props = withDefaults(
  defineProps<{
    modelValue: RichContent
    compact?: boolean
    placeholder?: string
    autofocus?: boolean
  }>(),
  { compact: false, placeholder: '尚未輸入內容', autofocus: false },
)

const emit = defineEmits<{ 'update:modelValue': [value: RichContent] }>()

function editableBlocks(value: RichContent): ContentBlock[] {
  const blocks = value.blocks.map(cloneBlock)
  return blocks.length > 0 ? blocks : [{ type: 'text', text: '' }]
}

const rootRef = ref<HTMLElement | null>(null)
const blocks = ref<ContentBlock[]>(editableBlocks(props.modelValue))
const lastEmitted = ref(JSON.stringify(props.modelValue))

watch(
  () => props.modelValue,
  (value) => {
    const serialized = JSON.stringify(value)
    if (serialized === lastEmitted.value) return
    blocks.value = editableBlocks(value)
    lastEmitted.value = serialized
  },
)

onMounted(() => {
  if (!props.autofocus) return
  void nextTick(() => {
    rootRef.value?.querySelector('textarea')?.focus()
  })
})

function cloneBlock(block: ContentBlock): ContentBlock {
  return { ...block }
}

function commit(): void {
  const content: RichContent = { version: CONTENT_VERSION, blocks: blocks.value.map(cloneBlock) }
  lastEmitted.value = JSON.stringify(content)
  emit('update:modelValue', content)
}

function addBlock(type: 'text' | 'display_math'): void {
  blocks.value.push(type === 'text' ? { type: 'text', text: '' } : { type: 'display_math', latex: '' })
  commit()
}

function removeBlock(index: number): void {
  blocks.value.splice(index, 1)
  if (blocks.value.length === 0) blocks.value.push({ type: 'text', text: '' })
  commit()
}

function move(index: number, delta: number): void {
  const target = index + delta
  const block = blocks.value[index]
  const other = blocks.value[target]
  if (!block || !other) return
  blocks.value[index] = other
  blocks.value[target] = block
  commit()
}

function updateText(index: number, event: Event): void {
  const block = blocks.value[index]
  if (block?.type !== 'text') return
  block.text = (event.target as HTMLTextAreaElement).value
  commit()
}

function updateMath(index: number, latex: string): void {
  const block = blocks.value[index]
  if (block?.type !== 'inline_math' && block?.type !== 'display_math') return
  block.latex = latex
  commit()
}

function changeMathType(index: number, event: Event): void {
  const block = blocks.value[index]
  if (block?.type !== 'inline_math' && block?.type !== 'display_math') return
  const value = (event.target as HTMLSelectElement).value === 'inline_math' ? 'inline_math' : 'display_math'
  blocks.value[index] = { type: value, latex: block.latex }
  commit()
}

function blockLabel(block: ContentBlock): string {
  switch (block.type) {
    case 'text':
      return '文字'
    case 'inline_math':
      return '行內公式'
    case 'display_math':
      return '獨立公式'
    case 'image':
      return '圖片'
  }
}

function blockShortLabel(block: ContentBlock): string {
  switch (block.type) {
    case 'text':
      return 'T'
    case 'inline_math':
      return 'ƒ'
    case 'display_math':
      return 'Σ'
    case 'image':
      return '▣'
  }
}

const serializedEmpty = computed(() => JSON.stringify(emptyContent()))
const isEmpty = computed(() => JSON.stringify(props.modelValue) === serializedEmpty.value)

defineExpose({ isEmpty })
</script>

<style scoped>
.content-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.content-empty {
  padding: 10px 12px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-sm);
  font-size: 12.5px;
}

.block-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.block-controls {
  display: flex;
  align-items: center;
  gap: 2px;
  padding-top: 2px;
}

.block-type {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: var(--surface-3);
  color: var(--ink-2);
  font-size: 11px;
  font-weight: 700;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
}

.icon-btn:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--ink);
}

.icon-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.icon-danger:hover {
  background: var(--danger-soft);
  color: var(--danger);
}

.block-body {
  flex: 1;
  min-width: 0;
}

.block-textarea {
  field-sizing: content;
  min-height: 30px;
  max-height: 240px;
  font-size: 13.5px;
}

.math-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.math-mode {
  display: flex;
}

.math-mode-select {
  width: 120px;
  min-height: 26px;
  font-size: 12px;
  padding: 2px 6px;
}

.math-preview {
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 14px;
}

.image-block {
  display: flex;
  align-items: center;
  gap: 8px;
}

.image-block :deep(img) {
  max-height: 80px;
  max-width: 160px;
  border-radius: 4px;
}

.block-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}

.compact .block-row {
  padding: 6px;
}

.compact .block-type {
  display: none;
}
</style>
