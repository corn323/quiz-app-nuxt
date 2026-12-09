import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  ImportedXmlComponent,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
} from 'docx'
import type { ParagraphChild } from 'docx'
import type { Exam, ExamItem, ExamSettings } from '../exam'
import { PAPER_DIMENSIONS_MM, optionLabel, questionNumberLabel } from '../exam'
import type { RichContent } from '../content'
import { answerSummaryText } from '../question'
import { latexToOmml } from './math'

export interface DocxAsset {
  data: Uint8Array
  mimeType: string
}

export interface BuildExamDocxOptions {
  pageBreakBeforeQuestion?: number[]
  resolveAsset?: (assetId: string) => DocxAsset | null
}

const ERROR_COLOR = 'C0392B'

function mm(value: number): number {
  return convertMillimetersToTwip(value)
}

function halfPoints(points: number): number {
  return Math.round(points * 2)
}

function twipsFromPt(points: number): number {
  return Math.round(points * 20)
}

function imageDimensions(data: Uint8Array, mimeType: string): { width: number; height: number } | null {
  if (mimeType === 'image/png' && data.length > 24) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    return { width: view.getUint32(16), height: view.getUint32(20) }
  }
  if (mimeType === 'image/jpeg') {
    let offset = 2
    while (offset + 9 < data.length) {
      if (data[offset] !== 0xff) {
        offset += 1
        continue
      }
      const marker = data[offset + 1] ?? 0
      const length = ((data[offset + 2] ?? 0) << 8) | (data[offset + 3] ?? 0)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = ((data[offset + 5] ?? 0) << 8) | (data[offset + 6] ?? 0)
        const width = ((data[offset + 7] ?? 0) << 8) | (data[offset + 8] ?? 0)
        return { width, height }
      }
      offset += 2 + length
    }
  }
  return null
}

interface MathContext {
  settings: ExamSettings
  resolveAsset?: (assetId: string) => DocxAsset | null
}

function mathComponent(latex: string, display: boolean): ParagraphChild | null {
  const result = latexToOmml(latex, display)
  if (!result.ok || !result.omml) return null
  try {
    // ImportedXmlComponent serializes as raw OOXML; docx's ParagraphChild union just doesn't include it.
    return ImportedXmlComponent.fromXmlString(result.omml) as unknown as ParagraphChild
  } catch {
    return null
  }
}

function latexFallbackRun(latex: string, settings: ExamSettings): TextRun {
  return new TextRun({
    text: `⟦${latex}⟧`,
    font: 'Consolas',
    size: halfPoints(settings.typography.bodySize),
    color: ERROR_COLOR,
  })
}

function contentTextRuns(text: string, settings: ExamSettings, size: number): TextRun[] {
  const lines = text.split('\n')
  return lines.map(
    (line, index) =>
      new TextRun({
        text: line,
        ...(index > 0 ? { break: 1 } : {}),
        size: halfPoints(size),
        font: fontSpec(settings),
      }),
  )
}

function fontSpec(settings: ExamSettings): { ascii: string; eastAsia: string; hAnsi: string } {
  return {
    ascii: settings.typography.fontFamily,
    eastAsia: settings.typography.fontFamily,
    hAnsi: settings.typography.fontFamily,
  }
}

function contentToParagraphs(
  content: RichContent,
  context: MathContext,
  options: {
    size: number
    prefix?: TextRun
    alignment?: (typeof AlignmentType)[keyof typeof AlignmentType]
    indentLeft?: number
    inlineMath?: boolean
  },
): Paragraph[] {
  const { settings } = context
  const paragraphs: Paragraph[] = []
  let children: ParagraphChild[] = options.prefix ? [options.prefix] : []
  const spacing = {
    line: Math.round(settings.typography.lineSpacing * 240),
    after: twipsFromPt(settings.typography.paragraphSpacing),
  }

  const flush = () => {
    if (children.length === 0) return
    paragraphs.push(
      new Paragraph({
        children,
        alignment: options.alignment ?? AlignmentType.LEFT,
        spacing,
        ...(options.indentLeft ? { indent: { left: options.indentLeft } } : {}),
      }),
    )
    children = []
  }

  for (const block of content.blocks) {
    switch (block.type) {
      case 'text': {
        children.push(...contentTextRuns(block.text, settings, options.size))
        break
      }
      case 'inline_math': {
        const math = mathComponent(block.latex, false)
        children.push(math ?? latexFallbackRun(block.latex, settings))
        break
      }
      case 'display_math': {
        if (options.inlineMath) {
          const inlineMath = mathComponent(block.latex, false)
          children.push(inlineMath ?? latexFallbackRun(block.latex, settings))
          break
        }
        flush()
        const math = mathComponent(block.latex, true)
        paragraphs.push(
          new Paragraph({
            children: math ? [math] : [latexFallbackRun(block.latex, settings)],
            alignment: AlignmentType.CENTER,
            spacing,
          }),
        )
        break
      }
      case 'image': {
        const asset = context.resolveAsset?.(block.assetId)
        if (!asset) {
          children.push(
            new TextRun({ text: `[圖片 ${block.alt || ''}]`, size: halfPoints(options.size), color: ERROR_COLOR }),
          )
          break
        }
        const dims = imageDimensions(asset.data, asset.mimeType)
        const type = asset.mimeType === 'image/png' ? 'png' : asset.mimeType === 'image/jpeg' ? 'jpg' : 'png'
        const width = 320
        const height = dims ? Math.round((dims.height / Math.max(1, dims.width)) * width) : 120
        children.push(
          new ImageRun({
            type,
            data: asset.data,
            transformation: { width, height },
          }),
        )
        break
      }
    }
  }
  flush()
  if (paragraphs.length === 0) {
    paragraphs.push(new Paragraph({ children: options.prefix ? [options.prefix] : [], spacing }))
  }
  return paragraphs
}

function contentWidthTwips(settings: ExamSettings): number {
  const dims = PAPER_DIMENSIONS_MM[settings.page.size]
  const landscape = settings.page.orientation === 'landscape'
  const widthMm = (landscape ? dims.height : dims.width) - settings.page.marginLeft - settings.page.marginRight
  return mm(widthMm)
}

function isWideOption(option: { content: RichContent }): boolean {
  let weight = 0
  let longestMath = 0
  for (const block of option.content.blocks) {
    switch (block.type) {
      case 'text':
        weight += block.text.length
        break
      case 'inline_math':
      case 'display_math':
        weight += block.latex.length
        longestMath = Math.max(longestMath, block.latex.length)
        break
      case 'image':
        weight += 4
        break
    }
  }
  return weight > 48 || longestMath > 30
}

function emptyCell(widthTwips: number): TableCell {
  return new TableCell({
    children: [new Paragraph({ children: [] })],
    width: { size: widthTwips, type: WidthType.DXA },
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
  })
}

function optionCell(
  option: ExamItem['snapshot']['options'][number],
  index: number,
  settings: ExamSettings,
  context: MathContext,
  widthTwips: number,
  columnSpan?: number,
): TableCell {
  const prefix = new TextRun({
    text: optionLabel(index, settings),
    size: halfPoints(settings.typography.optionSize),
    font: fontSpec(settings),
  })
  const paragraphs = contentToParagraphs(option.content, context, {
    size: settings.typography.optionSize,
    prefix,
    inlineMath: true,
  })
  return new TableCell({
    children: paragraphs,
    width: { size: widthTwips, type: WidthType.DXA },
    ...(columnSpan && columnSpan > 1 ? { columnSpan } : {}),
    margins: { top: 0, bottom: 0, left: 0, right: mm(2) },
  })
}

function optionCells(
  item: ExamItem,
  settings: ExamSettings,
  context: MathContext,
): Table {
  const perRow = Math.max(1, Math.min(4, settings.layout.optionsPerRow))
  const contentWidth = contentWidthTwips(settings)
  const columnWidth = Math.floor(contentWidth / perRow)
  const rows: TableRow[] = []
  let group: number[] = []

  const flushGroup = () => {
    if (group.length === 0) return
    const cells: TableCell[] = []
    for (let column = 0; column < perRow; column += 1) {
      const optionIndex = group[column]
      const option = optionIndex === undefined ? undefined : item.snapshot.options[optionIndex]
      if (!option || optionIndex === undefined) cells.push(emptyCell(columnWidth))
      else cells.push(optionCell(option, optionIndex, settings, context, columnWidth))
    }
    rows.push(new TableRow({ children: cells }))
    group = []
  }

  item.snapshot.options.forEach((option, index) => {
    if (isWideOption(option)) {
      flushGroup()
      rows.push(
        new TableRow({
          children: [optionCell(option, index, settings, context, contentWidth, perRow)],
        }),
      )
      return
    }
    group.push(index)
    if (group.length === perRow) flushGroup()
  })
  flushGroup()

  return new Table({
    rows,
    width: { size: contentWidth, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    },
  })
}

function itemParagraphs(
  item: ExamItem,
  index: number,
  settings: ExamSettings,
  context: MathContext,
): (Paragraph | Table)[] {
  const result: (Paragraph | Table)[] = []
  const number = questionNumberLabel(index, settings)
  const points = settings.layout.showPoints && item.points !== null ? `（${item.points} 分）` : ''
  const prefix = new TextRun({
    text: `${number}${points} `,
    bold: true,
    size: halfPoints(settings.typography.bodySize),
    font: fontSpec(settings),
  })

  const stemParagraphs = contentToParagraphs(item.snapshot.stem, context, {
    size: settings.typography.bodySize,
    prefix,
  })
  for (const paragraph of stemParagraphs) result.push(paragraph)

  if (item.snapshot.options.length > 0) {
    if (settings.layout.optionsPerRow > 1) {
      result.push(optionCells(item, settings, context))
    } else {
      const indent = settings.layout.indentOptions ? mm(8) : 0
      item.snapshot.options.forEach((option, optionIndex) => {
        const optionPrefix = new TextRun({
          text: optionLabel(optionIndex, settings),
          size: halfPoints(settings.typography.optionSize),
          font: fontSpec(settings),
        })
        const paragraphs = contentToParagraphs(option.content, context, {
          size: settings.typography.optionSize,
          prefix: optionPrefix,
          indentLeft: indent,
          inlineMath: true,
        })
        for (const paragraph of paragraphs) result.push(paragraph)
      })
    }
  }

  result.push(
    new Paragraph({
      children: [],
      spacing: { after: twipsFromPt(settings.typography.questionSpacing) },
    }),
  )
  return result
}

function infoLine(settings: ExamSettings): string {
  const parts: string[] = []
  if (settings.info.subject) parts.push(`科目：${settings.info.subject}`)
  if (settings.info.grade) parts.push(`年級：${settings.info.grade}`)
  if (settings.info.className) parts.push(`班級：${settings.info.className}`)
  if (settings.info.examDate) parts.push(`日期：${settings.info.examDate}`)
  return parts.join('　')
}

function headerBlock(settings: ExamSettings): Paragraph[] {
  const paragraphs: Paragraph[] = []
  const font = fontSpec(settings)
  if (settings.info.schoolName) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: settings.info.schoolName, size: halfPoints(settings.typography.bodySize + 2), font }),
        ],
      }),
    )
  }
  paragraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: twipsFromPt(4) },
      children: [
        new TextRun({
          text: settings.info.examTitle || '考試試卷',
          bold: true,
          size: halfPoints(settings.typography.titleSize),
          font,
        }),
      ],
    }),
  )
  const line = infoLine(settings)
  if (line) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: line, size: halfPoints(settings.typography.bodySize), font })],
      }),
    )
  }
  const studentParts: string[] = []
  if (settings.info.showStudentName) studentParts.push('姓名：____________')
  if (settings.info.showSeatNumber) studentParts.push('座號：______')
  if (studentParts.length > 0) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: studentParts.join('　　'), size: halfPoints(settings.typography.bodySize), font })],
      }),
    )
  }
  if (settings.info.instructions) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: twipsFromPt(4) },
        children: [
          new TextRun({
            text: `說明：${settings.info.instructions}`,
            size: halfPoints(settings.typography.bodySize - 1),
            font,
          }),
        ],
      }),
    )
  }
  paragraphs.push(new Paragraph({ children: [] }))
  return paragraphs
}

export function buildExamDocument(exam: Exam, options: BuildExamDocxOptions = {}): Document {
  const settings = exam.settings
  const context: MathContext = { settings, resolveAsset: options.resolveAsset }
  const breakSet = new Set(options.pageBreakBeforeQuestion ?? [])
  const children: (Paragraph | Table)[] = []

  children.push(...headerBlock(settings))

  if (settings.layout.sectionHeading) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: settings.layout.sectionHeading,
            bold: true,
            size: halfPoints(settings.typography.bodySize + 1),
            font: fontSpec(settings),
          }),
        ],
      }),
    )
  }

  exam.items.forEach((item, index) => {
    if (breakSet.has(index)) {
      children.push(new Paragraph({ children: [new PageBreak()] }))
    }
    children.push(...itemParagraphs(item, index, settings, context))
  })

  if (settings.layout.showAnswers) {
    children.push(new Paragraph({ children: [new PageBreak()] }))
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: '答案', bold: true, size: halfPoints(settings.typography.titleSize - 4), font: fontSpec(settings) }),
        ],
      }),
    )
    exam.items.forEach((item, index) => {
      const optionIds = item.snapshot.options.map((option) => option.id)
      const summary = answerSummaryText(item.snapshot.answer, optionIds)
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `${questionNumberLabel(index, settings)} ${summary}`,
              size: halfPoints(settings.typography.bodySize),
              font: fontSpec(settings),
            }),
          ],
        }),
      )
    })
  }

  const { width, height } = PAPER_DIMENSIONS_MM[settings.page.size]
  const landscape = settings.page.orientation === 'landscape'
  const pageWidth = landscape ? height : width
  const pageHeight = landscape ? width : height

  const headerEnabled = settings.headerFooter.headerEnabled
  const footerEnabled = settings.headerFooter.footerEnabled || settings.headerFooter.showPageNumber

  return new Document({
    creator: 'quiz-app-nuxt',
    title: exam.title,
    styles: {
      default: {
        document: {
          run: {
            size: halfPoints(settings.typography.bodySize),
            font: fontSpec(settings),
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: mm(pageWidth),
              height: mm(pageHeight),
              orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: mm(settings.page.marginTop),
              right: mm(settings.page.marginRight),
              bottom: mm(settings.page.marginBottom),
              left: mm(settings.page.marginLeft),
              header: mm(10),
              footer: mm(10),
              gutter: 0,
            },
          },
        },
        headers: headerEnabled
          ? {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: settings.headerFooter.headerText,
                        size: halfPoints(settings.typography.bodySize - 2),
                        font: fontSpec(settings),
                      }),
                    ],
                  }),
                ],
              }),
            }
          : undefined,
        footers: footerEnabled
          ? {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: settings.headerFooter.footerText ? `${settings.headerFooter.footerText}  ` : '',
                        size: halfPoints(settings.typography.bodySize - 2),
                        font: fontSpec(settings),
                      }),
                      ...(settings.headerFooter.showPageNumber
                        ? [
                            new TextRun({
                              children: ['第 ', PageNumber.CURRENT, ' 頁 / 共 ', PageNumber.TOTAL_PAGES, ' 頁'],
                              size: halfPoints(settings.typography.bodySize - 2),
                              font: fontSpec(settings),
                            }),
                          ]
                        : []),
                    ],
                  }),
                ],
              }),
            }
          : undefined,
        children,
      },
    ],
  })
}
