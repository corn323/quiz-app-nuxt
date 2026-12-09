export interface TokenizerFile {
  model: {
    vocab: Record<string, number>
  }
}

function bytesToUnicode(): { byteToChar: Map<number, string>; charToByte: Map<string, number> } {
  const byteToChar = new Map<number, string>()
  const charToByte = new Map<string, number>()
  const ranges: [number, number][] = [
    [33, 126],
    [161, 172],
    [174, 255],
  ]
  const bytes: number[] = []
  const chars: number[] = []
  for (const [start, end] of ranges) {
    for (let value = start; value <= end; value += 1) {
      bytes.push(value)
      chars.push(value)
    }
  }
  let extra = 0
  for (let value = 0; value < 256; value += 1) {
    if (!bytes.includes(value)) {
      bytes.push(value)
      chars.push(256 + extra)
      extra += 1
    }
  }
  for (let i = 0; i < bytes.length; i += 1) {
    const ch = String.fromCodePoint(chars[i]!)
    byteToChar.set(bytes[i]!, ch)
    charToByte.set(ch, bytes[i]!)
  }
  return { byteToChar, charToByte }
}

const { charToByte } = bytesToUnicode()

const textDecoder = new TextDecoder('utf-8', { fatal: false })

export class LatexTokenizer {
  private readonly idToToken: string[]

  constructor(file: TokenizerFile) {
    const maxId = Math.max(...Object.values(file.model.vocab))
    const tokens = new Array<string>(maxId + 1).fill('')
    for (const [token, id] of Object.entries(file.model.vocab)) {
      tokens[id] = token
    }
    this.idToToken = tokens
  }

  decode(ids: number[]): string {
    const pieces: string[] = []
    for (const id of ids) {
      const token = this.idToToken[id]
      if (token !== undefined) pieces.push(token)
    }
    const joined = pieces.join('')
    const bytes: number[] = []
    for (const ch of joined) {
      const byte = charToByte.get(ch)
      if (byte !== undefined) bytes.push(byte)
    }
    const text = textDecoder.decode(Uint8Array.from(bytes))
    return text
      .split(' ')
      .join('')
      .replace(/\?/g, ' ')
      .replace(/\[EOS\]/g, '')
      .replace(/\[BOS\]/g, '')
      .replace(/\[PAD\]/g, '')
      .trim()
  }
}
