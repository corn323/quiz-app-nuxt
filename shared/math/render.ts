import katex from 'katex'
import { normalizeMathLatex } from './latex'

export interface MathRenderResult {
  ok: boolean
  html: string
  error: string | null
  source: string
  latex: string
}

const UNDEFINED_COMMAND = /Undefined control sequence: (\\[a-zA-Z]+|\\[^a-zA-Z])/

export function describeMathError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const command = UNDEFINED_COMMAND.exec(message)?.[1]
  if (command) return `不支援的數學指令 ${command}`
  const cleaned = message
    .replace(/^KaTeX parse error:\s*/i, '')
    .replace(/\s*at position \d+[\s\S]*$/, '')
    .trim()
  return cleaned ? `公式格式有誤：${cleaned}` : '公式格式有誤'
}

/**
 * Renders LaTeX to KaTeX HTML. Never throws: failures come back as a result
 * with a human-readable error so the surrounding question keeps rendering.
 */
export function renderLatexToHtml(raw: string, display = false): MathRenderResult {
  const latex = normalizeMathLatex(raw)
  if (!latex) return { ok: false, html: '', error: '公式內容是空的', source: raw, latex }
  try {
    const html = katex.renderToString(latex, {
      displayMode: display,
      throwOnError: true,
      output: 'html',
      strict: 'ignore',
      trust: false,
      maxExpand: 2_000,
      maxSize: 50,
    })
    return { ok: true, html, error: null, source: raw, latex }
  } catch (error) {
    return { ok: false, html: '', error: describeMathError(error), source: raw, latex }
  }
}
