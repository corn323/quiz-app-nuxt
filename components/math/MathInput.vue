<template>
  <math-field
    ref="fieldRef"
    class="math-input"
    @input="handleInput"
    @focus="handleFocus"
    @blur="focused = false"
  ></math-field>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { MathfieldElement } from 'mathlive'

if (typeof window !== 'undefined' && !customElements.get('math-field')) {
  customElements.define('math-field', MathfieldElement)
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    minHeight?: number
  }>(),
  { placeholder: '輸入數學公式…', minHeight: 34 },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const fieldRef = ref<MathfieldElement | null>(null)
const focused = ref(false)
const { showKeyboard } = useMathVirtualKeyboard()

function handleFocus(): void {
  focused.value = true
  showKeyboard()
}

function handleInput(): void {
  emit('update:modelValue', fieldRef.value?.value ?? '')
}

watch(
  () => props.modelValue,
  (value) => {
    const field = fieldRef.value
    if (field && field.value !== value) field.value = value
  },
)

onMounted(() => {
  const field = fieldRef.value
  if (!field) return
  field.value = props.modelValue
  field.smartFence = true
  field.mathVirtualKeyboardPolicy = 'manual'
})
</script>

<style scoped>
.math-input {
  display: block;
  width: 100%;
  min-height: v-bind('minHeight + "px"');
  padding: 4px 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font-size: 15px;
}

.math-input:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
</style>
