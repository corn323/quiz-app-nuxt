<template>
  <div class="tag-input">
    <div class="tag-chips">
      <span v-for="tag in modelValue" :key="tag" class="tag-chip">
        {{ tag }}
        <button type="button" class="chip-remove" :aria-label="`移除標籤 ${tag}`" @click="remove(tag)">
          <AppIcon name="x" :size="10" />
        </button>
      </span>
      <input
        ref="inputRef"
        v-model="draft"
        class="tag-entry"
        :placeholder="modelValue.length === 0 ? '輸入標籤後按 Enter…' : '新增標籤…'"
        @keydown="onKeydown"
        @input="showSuggestions = true"
        @focus="showSuggestions = true"
        @blur="onBlur"
      />
    </div>
    <div v-if="showSuggestions && filteredSuggestions.length > 0" class="tag-suggestions">
      <button
        v-for="suggestion in filteredSuggestions"
        :key="suggestion"
        type="button"
        class="tag-suggestion"
        @mousedown.prevent="add(suggestion)"
      >
        {{ suggestion }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{ modelValue: string[]; available: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const draft = ref('')
const showSuggestions = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

const filteredSuggestions = computed(() => {
  const query = draft.value.trim().toLowerCase()
  return props.available
    .filter((tag) => !props.modelValue.includes(tag))
    .filter((tag) => !query || tag.toLowerCase().includes(query))
    .slice(0, 8)
})

function add(tag: string): void {
  const value = tag.trim()
  if (!value || props.modelValue.includes(value)) {
    draft.value = ''
    return
  }
  emit('update:modelValue', [...props.modelValue, value])
  draft.value = ''
  showSuggestions.value = true
  inputRef.value?.focus()
}

function commitDraft(): void {
  add(draft.value)
}

function remove(tag: string): void {
  emit(
    'update:modelValue',
    props.modelValue.filter((item) => item !== tag),
  )
}

function handleBackspace(): void {
  if (draft.value) return
  const last = props.modelValue[props.modelValue.length - 1]
  if (last) remove(last)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault()
    commitDraft()
    return
  }
  if (event.key === 'Backspace') handleBackspace()
}

function onBlur(): void {
  setTimeout(() => {
    showSuggestions.value = false
  }, 120)
}
</script>

<style scoped>
.tag-input {
  position: relative;
}

.tag-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  min-height: 34px;
  padding: 4px 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
}

.tag-chips:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 4px 0 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 12px;
  font-weight: 600;
}

.chip-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.chip-remove:hover {
  background: var(--line);
}

.tag-entry {
  flex: 1;
  min-width: 120px;
  border: none;
  outline: none;
  background: transparent;
  font-family: inherit;
  font-size: 13px;
  height: 24px;
}

.tag-suggestions {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  z-index: 30;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  box-shadow: var(--shadow-2);
}

.tag-suggestion {
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface-2);
  padding: 2px 9px;
  font-size: 12px;
  cursor: pointer;
}

.tag-suggestion:hover {
  border-color: var(--accent);
  color: var(--accent-strong);
}
</style>
