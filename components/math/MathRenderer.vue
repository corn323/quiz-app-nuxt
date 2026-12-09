<template>
  <component :is="inline ? 'span' : 'div'" class="math-content" :class="{ 'math-content-inline': inline }">
    <template v-for="(block, index) in renderedBlocks" :key="index">
      <span v-if="block.kind === 'text'" class="math-text">{{ block.text }}</span>

      <div
        v-else-if="block.kind === 'math' && block.result.ok && block.display && !inline"
        class="math-display"
        v-html="block.result.html"
      ></div>

      <span
        v-else-if="block.kind === 'math' && block.result.ok"
        class="math-inline"
        :class="{ 'math-display-inline': block.display }"
        v-html="block.result.html"
      ></span>

      <span v-else-if="block.kind === 'math' && !block.result.ok" class="math-error-inline" role="note">
        <AppIcon name="alert" :size="12" />
        <span class="math-error-message">{{ block.result.error }}</span>
        <code class="math-error-latex" :title="block.result.source">{{ block.result.source }}</code>
      </span>

      <AssetImage v-else-if="block.kind === 'image'" :asset-id="block.assetId" :alt="block.alt" class="math-image" />
    </template>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RichContent } from '~~/shared/content'
import { renderLatexToHtml } from '~~/shared/math/render'
import type { MathRenderResult } from '~~/shared/math/render'

const props = withDefaults(defineProps<{ content: RichContent; inline?: boolean }>(), { inline: false })

type RenderedBlock =
  | { kind: 'text'; text: string }
  | { kind: 'math'; display: boolean; result: MathRenderResult }
  | { kind: 'image'; assetId: string; alt: string }

const renderedBlocks = computed<RenderedBlock[]>(() =>
  props.content.blocks.map((block) => {
    switch (block.type) {
      case 'text':
        return { kind: 'text', text: block.text }
      case 'inline_math':
        return { kind: 'math', display: false, result: renderLatexToHtml(block.latex, false) }
      case 'display_math':
        return { kind: 'math', display: true, result: renderLatexToHtml(block.latex, !props.inline) }
      case 'image':
        return { kind: 'image', assetId: block.assetId, alt: block.alt }
    }
  }),
)
</script>

<style scoped>
.math-content {
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.math-content-inline {
  display: inline;
}

.math-text {
  white-space: pre-wrap;
}

.math-display {
  max-width: 100%;
  margin: 4px 0;
  overflow-x: auto;
  overflow-y: hidden;
}

.math-inline {
  display: inline-block;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  vertical-align: bottom;
}

.math-display-inline {
  margin: 0;
}

.math-inline :deep(.katex-display) {
  margin: 4px 0;
  text-align: left;
}

.math-error-inline {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  max-width: 100%;
  margin: 2px 0;
  padding: 2px 8px;
  border: 1px solid var(--danger-line);
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 12px;
  vertical-align: bottom;
}

.math-error-message {
  font-weight: 600;
  white-space: nowrap;
}

.math-error-latex {
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.85;
}

.math-image {
  max-width: 100%;
  vertical-align: middle;
}
</style>
