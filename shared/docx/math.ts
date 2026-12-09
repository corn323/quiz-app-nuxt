import katex from 'katex'
import temml from 'temml'
import { mml2omml } from 'mathml2omml'
import { normalizeMathLatex } from '../math/latex'

export interface OmmlResult {
  ok: boolean
  omml: string | null
  error: string | null
}

const KATEX_ANNOTATION = /<annotation[^>]*>[\s\S]*?<\/annotation>/g

/**
 * mathml2omml copies text like `x<0` or `A&B` verbatim into `<m:t>`, which makes
 * the OOXML package invalid. Escape it so Word can open the document.
 */
function escapeOmmlText(omml: string): string {
  return omml.replace(
    /(<m:t\b[^>]*>)([\s\S]*?)(<\/m:t>)/g,
    (_match, open: string, text: string, close: string) => {
      const escaped = text
        .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;')
        .replace(/</g, '&lt;')
      return `${open}${escaped}${close}`
    },
  )
}

function toMathmlWithTemml(latex: string, display: boolean): string {
  return temml.renderToString(latex, {
    displayMode: display,
    throwOnError: true,
    annotate: false,
  })
}

function toMathmlWithKatex(latex: string, display: boolean): string {
  // KaTeX's MathML output is its accessible representation. It covers formulas
  // Temml rejects, and mml2omml can consume it once the TeX annotation is gone.
  return katex
    .renderToString(latex, {
      displayMode: display,
      throwOnError: true,
      output: 'mathml',
      strict: 'ignore',
      trust: false,
      maxExpand: 2_000,
      maxSize: 50,
    })
    .replace(KATEX_ANNOTATION, '')
}

/**
 * Converts LaTeX into Office Math (OMML). Tries Temml first (the cleanest
 * MathML), then KaTeX's MathML output. Returns an error instead of throwing so
 * one unsupported formula never aborts a whole exam export.
 */
export function latexToOmml(raw: string, display = false): OmmlResult {
  const latex = normalizeMathLatex(raw).trim()
  if (!latex) return { ok: false, omml: null, error: '空的公式' }

  const attempts: [string, () => string][] = [
    ['Temml', () => toMathmlWithTemml(latex, display)],
    ['KaTeX', () => toMathmlWithKatex(latex, display)],
  ]

  let lastError = '公式轉換失敗'
  for (const [engine, produceMathml] of attempts) {
    try {
      const mathml = produceMathml()
      const omml = escapeOmmlText(mml2omml(mathml))
      if (omml && omml.includes('<m:oMath')) {
        return { ok: true, omml, error: null }
      }
      lastError = `${engine} 轉換結果不是有效的 Office Math`
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      lastError = `${engine}：${message.replace(/\s+/g, ' ').trim()}`
    }
  }
  return { ok: false, omml: null, error: lastError }
}
