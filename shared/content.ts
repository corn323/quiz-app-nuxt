export interface TextBlock {
  type: 'text'
  text: string
}

export interface InlineMathBlock {
  type: 'inline_math'
  latex: string
}

export interface DisplayMathBlock {
  type: 'display_math'
  latex: string
}

export interface ImageBlock {
  type: 'image'
  assetId: string
  alt: string
}

export type ContentBlock = TextBlock | InlineMathBlock | DisplayMathBlock | ImageBlock

export interface RichContent {
  version: 1
  blocks: ContentBlock[]
}

export const CONTENT_VERSION = 1 as const

export function emptyContent(): RichContent {
  return { version: CONTENT_VERSION, blocks: [] }
}

export function textContent(text: string): RichContent {
  return { version: CONTENT_VERSION, blocks: text ? [{ type: 'text', text }] : [] }
}

export function mathContent(latex: string, display = true): RichContent {
  return {
    version: CONTENT_VERSION,
    blocks: latex ? [{ type: display ? 'display_math' : 'inline_math', latex }] : [],
  }
}

export function richContent(...blocks: ContentBlock[]): RichContent {
  return { version: CONTENT_VERSION, blocks }
}

export function isEmptyContent(content: RichContent): boolean {
  return content.blocks.every((block) => {
    switch (block.type) {
      case 'text':
        return block.text.trim() === ''
      case 'inline_math':
      case 'display_math':
        return block.latex.trim() === ''
      case 'image':
        return block.assetId === ''
    }
  })
}

export function contentPlainText(content: RichContent): string {
  return content.blocks
    .map((block) => {
      switch (block.type) {
        case 'text':
          return block.text
        case 'inline_math':
          return `$${block.latex}$`
        case 'display_math':
          return `$$${block.latex}$$`
        case 'image':
          return `[圖片]`
      }
    })
    .join('')
}

export function contentSearchText(content: RichContent): string {
  return content.blocks
    .map((block) => {
      switch (block.type) {
        case 'text':
          return block.text
        case 'inline_math':
        case 'display_math':
          return ` ${block.latex} `
        case 'image':
          return ''
      }
    })
    .join('')
}

export function normalizeLatex(raw: string): string {
  let latex = raw.trim()
  latex = latex.replace(/^\\\[/, '').replace(/\\\]$/, '')
  latex = latex.replace(/^\$\$/, '').replace(/\$\$$/, '')
  latex = latex.replace(/^\$/, '').replace(/\$$/, '')
  return latex.trim()
}

const INLINE_MATH_PATTERN = /\$([^$]+)\$/g

export function contentFromPlainText(input: string): RichContent {
  const blocks: ContentBlock[] = []
  let lastIndex = 0
  for (const match of input.matchAll(INLINE_MATH_PATTERN)) {
    const index = match.index
    const before = input.slice(lastIndex, index)
    if (before) blocks.push({ type: 'text', text: before })
    const latex = normalizeLatex(match[1] ?? '')
    if (latex) blocks.push({ type: 'inline_math', latex })
    lastIndex = index + match[0].length
  }
  const rest = input.slice(lastIndex)
  if (rest) blocks.push({ type: 'text', text: rest })
  return { version: CONTENT_VERSION, blocks }
}

export function legacyQuestionContent(raw: string, isMath: boolean): RichContent {
  if (!raw.trim()) return emptyContent()
  if (!isMath) return contentFromPlainText(raw)
  if (INLINE_MATH_PATTERN.test(raw)) {
    INLINE_MATH_PATTERN.lastIndex = 0
    return contentFromPlainText(raw)
  }
  INLINE_MATH_PATTERN.lastIndex = 0
  const latex = normalizeLatex(raw)
  if (!latex) return emptyContent()
  return { version: CONTENT_VERSION, blocks: [{ type: 'display_math', latex }] }
}
