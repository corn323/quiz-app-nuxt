import { describe, expect, it } from 'vitest'
import {
  contentFromPlainText,
  contentPlainText,
  contentSearchText,
  emptyContent,
  isEmptyContent,
  legacyQuestionContent,
  mathContent,
  normalizeLatex,
  richContent,
  textContent,
} from '../shared/content'

describe('content model', () => {
  it('builds text and math blocks', () => {
    const content = richContent(
      { type: 'text', text: '已知 ' },
      { type: 'inline_math', latex: 'x^2' },
      { type: 'text', text: '，求值' },
      { type: 'display_math', latex: '\\frac{1}{2}' },
    )
    expect(content.version).toBe(1)
    expect(content.blocks).toHaveLength(4)
    expect(contentPlainText(content)).toBe('已知 $x^2$，求值$$\\frac{1}{2}$$')
  })

  it('detects empty content', () => {
    expect(isEmptyContent(emptyContent())).toBe(true)
    expect(isEmptyContent(textContent('   '))).toBe(true)
    expect(isEmptyContent(textContent('x'))).toBe(false)
    expect(isEmptyContent(mathContent('x'))).toBe(false)
  })

  it('normalizes latex delimiters', () => {
    expect(normalizeLatex('$$x+1$$')).toBe('x+1')
    expect(normalizeLatex('$x+1$')).toBe('x+1')
    expect(normalizeLatex('\\[x+1\\]')).toBe('x+1')
    expect(normalizeLatex('  \\frac{a}{b} ')).toBe('\\frac{a}{b}')
  })

  it('parses inline math out of plain text', () => {
    const content = contentFromPlainText('若 $a^2+b^2=c^2$ 則 $c=\\sqrt{a^2+b^2}$ 成立')
    expect(content.blocks[0]).toEqual({ type: 'text', text: '若 ' })
    expect(content.blocks[1]).toEqual({ type: 'inline_math', latex: 'a^2+b^2=c^2' })
    expect(content.blocks[2]).toEqual({ type: 'text', text: ' 則 ' })
    expect(content.blocks[3]).toEqual({ type: 'inline_math', latex: 'c=\\sqrt{a^2+b^2}' })
  })

  it('migrates legacy plain questions into text blocks', () => {
    const content = legacyQuestionContent('下列何者為質數？', false)
    expect(content.blocks).toEqual([{ type: 'text', text: '下列何者為質數？' }])
  })

  it('migrates legacy math questions into display math blocks', () => {
    const content = legacyQuestionContent('\\frac{x}{y}=1', true)
    expect(content.blocks).toEqual([{ type: 'display_math', latex: '\\frac{x}{y}=1' }])
  })

  it('migrates legacy mixed questions with inline math markers', () => {
    const content = legacyQuestionContent('已知 $x^2$ 求值', true)
    expect(content.blocks).toEqual([
      { type: 'text', text: '已知 ' },
      { type: 'inline_math', latex: 'x^2' },
      { type: 'text', text: ' 求值' },
    ])
  })

  it('builds search text without image placeholders', () => {
    const content = richContent(
      { type: 'text', text: 'abc' },
      { type: 'inline_math', latex: 'x^2' },
      { type: 'image', assetId: 'a', alt: '圖片' },
    )
    expect(contentSearchText(content)).toBe('abc x^2 ')
  })
})
