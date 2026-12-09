import { normalizeLatex } from '../content'

/**
 * MathLive accepts (and its virtual keyboard inserts) a number of commands that
 * are not standard LaTeX and that neither KaTeX nor Temml understand, for
 * example `\exponentialE`, `\imaginaryI`, `\differentialD` or `\placeholder`.
 * Everything that renders or exports math goes through this module first so the
 * input field, the on-screen renderer and the DOCX exporter agree on one syntax.
 */

interface ArgumentMacro {
  args: number
  optional?: boolean
  apply: (args: string[], optional: string | null) => string
}

const SIMPLE_ALIASES: Record<string, string> = {
  // ISO 80000-2 upright constants emitted by MathLive.
  exponentialE: '\\mathrm{e}',
  imaginaryI: '\\mathrm{i}',
  imaginaryJ: '\\mathrm{j}',
  differentialD: '\\mathrm{d}',
  capitalDifferentialD: '\\mathrm{D}',
  // Derivative package / ProofWiki aliases.
  rd: '\\mathrm{d}',
  rD: '\\mathrm{D}',
  odif: '\\mathrm{d}',
  // Wolfram Alpha style letter commands.
  doubleStruckCapitalN: '\\mathbb{N}',
  doubleStruckCapitalR: '\\mathbb{R}',
  doubleStruckCapitalQ: '\\mathbb{Q}',
  doubleStruckCapitalZ: '\\mathbb{Z}',
  doubleStruckCapitalP: '\\mathbb{P}',
  scriptCapitalE: '\\mathscr{E}',
  scriptCapitalH: '\\mathscr{H}',
  scriptCapitalL: '\\mathscr{L}',
  gothicCapitalC: '\\mathfrak{C}',
  gothicCapitalH: '\\mathfrak{H}',
  gothicCapitalI: '\\mathfrak{I}',
  gothicCapitalR: '\\mathfrak{R}',
  // Misc MathLive macros.
  iff: '\\Longleftrightarrow',
  strut: '\\mathstrut',
  angl: '\\angle',
  angln: '\\angle n',
  anglr: '\\angle r',
  anglk: '\\angle k',
}

const ARGUMENT_MACROS: Record<string, ArgumentMacro> = {
  placeholder: {
    args: 1,
    optional: true,
    // MathLive serializes empty editing slots as \placeholder[sel]{}. Keep the
    // content when present, otherwise show a square so the formula stays
    // understandable instead of failing to parse.
    apply: ([body = '']) => (body.trim() ? body : '\\square'),
  },
  nicefrac: {
    args: 2,
    apply: ([numerator = '', denominator = '']) => `^{${numerator}}\\!/\\!_{${denominator}}`,
  },
  phase: {
    args: 1,
    apply: ([body = '']) => `\\angle ${body}`,
  },
  bra: { args: 1, apply: ([body = '']) => `\\langle ${body}|` },
  ket: { args: 1, apply: ([body = '']) => `|${body}\\rangle` },
  braket: { args: 1, apply: ([body = '']) => `\\langle ${body}\\rangle` },
  set: { args: 1, apply: ([body = '']) => `\\lbrace ${body}\\rbrace` },
  Bra: { args: 1, apply: ([body = '']) => `\\left\\langle ${body}\\right|` },
  Ket: { args: 1, apply: ([body = '']) => `\\left|${body}\\right\\rangle` },
  Braket: { args: 1, apply: ([body = '']) => `\\left\\langle ${body}\\right\\rangle` },
  Set: { args: 1, apply: ([body = '']) => `\\left\\lbrace ${body}\\right\\rbrace` },
}

const LETTER = /[a-zA-Z]/

function readCommand(latex: string, index: number): { name: string; end: number } | null {
  let cursor = index + 1
  if (cursor >= latex.length) return null
  const first = latex[cursor] ?? ''
  if (!LETTER.test(first)) return { name: first, end: cursor + 1 }
  while (cursor < latex.length && LETTER.test(latex[cursor] ?? '')) cursor += 1
  return { name: latex.slice(index + 1, cursor), end: cursor }
}

function skipSpaces(latex: string, index: number): number {
  let cursor = index
  while (cursor < latex.length && /\s/.test(latex[cursor] ?? '')) cursor += 1
  return cursor
}

function readGroup(latex: string, index: number): { body: string; end: number } | null {
  if (latex[index] !== '{') return null
  let depth = 0
  for (let cursor = index; cursor < latex.length; cursor += 1) {
    const char = latex[cursor]
    if (char === '\\') {
      cursor += 1
      continue
    }
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return { body: latex.slice(index + 1, cursor), end: cursor + 1 }
    }
  }
  return null
}

function readOptional(latex: string, index: number): { body: string; end: number } | null {
  if (latex[index] !== '[') return null
  let braces = 0
  for (let cursor = index + 1; cursor < latex.length; cursor += 1) {
    const char = latex[cursor]
    if (char === '\\') {
      cursor += 1
      continue
    }
    if (char === '{') braces += 1
    else if (char === '}') braces = Math.max(0, braces - 1)
    else if (char === ']' && braces === 0) {
      return { body: latex.slice(index + 1, cursor), end: cursor + 1 }
    }
  }
  return null
}

/**
 * Rewrites MathLive-only commands into equivalent standard LaTeX. Unknown
 * commands are left untouched so the renderer can report them precisely.
 */
export function normalizeMathLatex(raw: string): string {
  const latex = normalizeLatex(raw)
  if (!latex) return ''
  let output = ''
  let index = 0
  while (index < latex.length) {
    const char = latex[index] ?? ''
    if (char !== '\\') {
      output += char
      index += 1
      continue
    }
    const command = readCommand(latex, index)
    if (!command) {
      output += char
      index += 1
      continue
    }
    const simple = SIMPLE_ALIASES[command.name]
    if (simple !== undefined) {
      output += simple
      index = command.end
      continue
    }
    const macro = ARGUMENT_MACROS[command.name]
    if (macro) {
      let cursor = skipSpaces(latex, command.end)
      let optional: string | null = null
      if (macro.optional) {
        const opt = readOptional(latex, cursor)
        if (opt) {
          optional = opt.body
          cursor = skipSpaces(latex, opt.end)
        }
      }
      const args: string[] = []
      let complete = true
      for (let count = 0; count < macro.args; count += 1) {
        const group = readGroup(latex, cursor)
        if (!group) {
          complete = false
          break
        }
        args.push(group.body)
        cursor = skipSpaces(latex, group.end)
      }
      if (complete) {
        output += macro.apply(args, optional)
        index = cursor
        continue
      }
    }
    output += latex.slice(index, command.end)
    index = command.end
  }
  return output
}
