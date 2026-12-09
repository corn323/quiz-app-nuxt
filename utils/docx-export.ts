import { Packer } from 'docx'
import { buildExamDocument } from '~~/shared/docx/document'
import type { DocxAsset } from '~~/shared/docx/document'
import type { Exam } from '~~/shared/exam'
import type { RichContent } from '~~/shared/content'

function collectAssetIds(content: RichContent, into: Set<string>): void {
  for (const block of content.blocks) {
    if (block.type === 'image') into.add(block.assetId)
  }
}

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'exam'
}

export async function exportExamDocx(exam: Exam, pageBreaks: number[]): Promise<boolean> {
  const api = useApi()
  const assetIds = new Set<string>()
  for (const item of exam.items) {
    collectAssetIds(item.snapshot.stem, assetIds)
    for (const option of item.snapshot.options) collectAssetIds(option.content, assetIds)
  }

  const assets = new Map<string, DocxAsset | null>()
  for (const assetId of assetIds) {
    const payload = await api.tryInvoke('files:read-asset', { assetId })
    assets.set(assetId, payload ? { data: payload.data, mimeType: payload.mimeType } : null)
  }

  const document = buildExamDocument(exam, {
    pageBreakBeforeQuestion: pageBreaks,
    resolveAsset: (assetId) => assets.get(assetId) ?? null,
  })
  const blob = await Packer.toBlob(document)
  const data = new Uint8Array(await blob.arrayBuffer())
  const saved = await api.invoke('files:save', {
    defaultName: `${sanitizeFileName(exam.title)}.docx`,
    filters: [{ name: 'Word 文件', extensions: ['docx'] }],
    data,
  })
  return saved !== null
}
