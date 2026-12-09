import zlib from 'node:zlib'

export function readZipEntries(buffer: Uint8Array): Map<string, Buffer> {
  const data = Buffer.from(buffer)
  let eocdOffset = -1
  for (let i = data.length - 22; i >= 0; i -= 1) {
    if (data.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) throw new Error('Not a zip file: EOCD not found')
  const entryCount = data.readUInt16LE(eocdOffset + 10)
  let offset = data.readUInt32LE(eocdOffset + 16)
  const entries = new Map<string, Buffer>()

  for (let i = 0; i < entryCount; i += 1) {
    if (data.readUInt32LE(offset) !== 0x02014b50) throw new Error('Bad central directory entry')
    const method = data.readUInt16LE(offset + 10)
    const compressedSize = data.readUInt32LE(offset + 20)
    const nameLength = data.readUInt16LE(offset + 28)
    const extraLength = data.readUInt16LE(offset + 30)
    const commentLength = data.readUInt16LE(offset + 32)
    const localOffset = data.readUInt32LE(offset + 42)
    const name = data.subarray(offset + 46, offset + 46 + nameLength).toString('utf-8')

    if (data.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('Bad local header')
    const localNameLength = data.readUInt16LE(localOffset + 26)
    const localExtraLength = data.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const compressed = data.subarray(dataStart, dataStart + compressedSize)
    entries.set(name, method === 8 ? zlib.inflateRawSync(compressed) : Buffer.from(compressed))

    offset += 46 + nameLength + extraLength + commentLength
  }
  return entries
}
