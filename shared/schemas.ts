import { z } from 'zod'
import type { IpcChannel } from './ipc'

export const contentBlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string().max(200_000) }),
  z.object({ type: z.literal('inline_math'), latex: z.string().max(20_000) }),
  z.object({ type: z.literal('display_math'), latex: z.string().max(20_000) }),
  z.object({ type: z.literal('image'), assetId: z.string().max(200), alt: z.string().max(2_000) }),
])

export const richContentSchema = z.object({
  version: z.literal(1),
  blocks: z.array(contentBlockSchema).max(2_000),
})

export const questionTypeSchema = z.enum(['multiple_choice', 'true_false', 'fill_blank', 'short_answer'])

export const questionAnswerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choice'), optionIds: z.array(z.string().max(100)).max(26) }),
  z.object({ kind: z.literal('boolean'), value: z.enum(['O', 'X']) }),
  z.object({ kind: z.literal('text'), value: z.string().max(20_000) }),
])

export const questionOptionSchema = z.object({
  id: z.string().min(1).max(100),
  content: richContentSchema,
})

export const questionInputSchema = z.object({
  type: questionTypeSchema,
  stem: richContentSchema,
  options: z.array(questionOptionSchema).max(26),
  answer: questionAnswerSchema,
  explanation: richContentSchema.nullable(),
  tags: z.array(z.string().min(1).max(100)).max(50),
  subjectId: z.number().int().positive().nullable(),
})

export const questionListFilterSchema = z.object({
  search: z.string().max(500).optional(),
  type: questionTypeSchema.nullable().optional(),
  tag: z.string().max(100).nullable().optional(),
  subjectId: z.number().int().positive().nullable().optional(),
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(1_000).optional(),
  sort: z.enum(['newest', 'oldest']).optional(),
})

export const pageSettingsSchema = z.object({
  size: z.enum(['A4', 'A5', 'Letter']),
  orientation: z.enum(['portrait', 'landscape']),
  marginTop: z.number().min(0).max(100),
  marginRight: z.number().min(0).max(100),
  marginBottom: z.number().min(0).max(100),
  marginLeft: z.number().min(0).max(100),
})

export const examSettingsSchema = z.object({
  version: z.literal(1),
  page: pageSettingsSchema,
  headerFooter: z.object({
    headerEnabled: z.boolean(),
    headerText: z.string().max(500),
    footerEnabled: z.boolean(),
    footerText: z.string().max(500),
    showPageNumber: z.boolean(),
  }),
  typography: z.object({
    fontFamily: z.string().max(200),
    titleSize: z.number().min(6).max(72),
    bodySize: z.number().min(6).max(72),
    optionSize: z.number().min(6).max(72),
    lineSpacing: z.number().min(0.8).max(3),
    paragraphSpacing: z.number().min(0).max(72),
    questionSpacing: z.number().min(0).max(72),
  }),
  layout: z.object({
    questionNumberStyle: z.enum(['arabic-dot', 'arabic-paren', 'chinese-dot']),
    optionLabelStyle: z.enum(['alpha', 'numeric']),
    optionsPerRow: z.number().int().min(1).max(4),
    showPoints: z.boolean(),
    showAnswers: z.boolean(),
    indentOptions: z.boolean(),
    sectionHeading: z.string().max(200),
  }),
  info: z.object({
    schoolName: z.string().max(200),
    subject: z.string().max(200),
    grade: z.string().max(100),
    className: z.string().max(100),
    examTitle: z.string().max(200),
    examDate: z.string().max(100),
    instructions: z.string().max(5_000),
    showStudentName: z.boolean(),
    showSeatNumber: z.boolean(),
  }),
})

export const examItemSnapshotSchema = z.object({
  stem: richContentSchema,
  type: questionTypeSchema,
  options: z.array(questionOptionSchema).max(26),
  answer: questionAnswerSchema,
})

export const examInputSchema = z.object({
  title: z.string().min(1).max(300),
  templateId: z.number().int().positive().nullable(),
  settings: examSettingsSchema,
  items: z.array(z.object({
    questionId: z.number().int().positive().nullable(),
    points: z.number().min(0).max(1000).nullable(),
    snapshot: examItemSnapshotSchema,
  })).max(2_000),
})

export const examTemplateInputSchema = z.object({
  name: z.string().min(1).max(200),
  settings: examSettingsSchema,
  isDefault: z.boolean(),
})

export const ocrRequestSchema = z.object({
  taskId: z.string().min(1).max(100),
  width: z.number().int().min(8).max(10_000),
  height: z.number().int().min(8).max(10_000),
  pixels: z.instanceof(Uint8Array).refine(v => v.length > 0 && v.length % 4 === 0, 'pixels must be RGBA data'),
})

export const ipcInputSchemas: Partial<Record<IpcChannel, z.ZodType>> = {
  'questions:list': questionListFilterSchema,
  'questions:get': z.object({ id: z.number().int().positive() }),
  'questions:create': questionInputSchema,
  'questions:update': z.object({ id: z.number().int().positive(), data: questionInputSchema }),
  'questions:delete': z.object({ ids: z.array(z.number().int().positive()).min(1).max(10_000) }),
  'questions:import': z.object({ questions: z.array(questionInputSchema).min(1).max(50_000) }),
  'taxonomy:create-subject': z.object({ name: z.string().min(1).max(200) }),
  'taxonomy:rename-subject': z.object({ id: z.number().int().positive(), name: z.string().min(1).max(200) }),
  'taxonomy:delete-subject': z.object({ id: z.number().int().positive() }),
  'taxonomy:create-tag': z.object({ name: z.string().min(1).max(100) }),
  'taxonomy:rename-tag': z.object({ id: z.number().int().positive(), name: z.string().min(1).max(100) }),
  'taxonomy:delete-tag': z.object({ id: z.number().int().positive() }),
  'exams:get': z.object({ id: z.number().int().positive() }),
  'exams:create': examInputSchema,
  'exams:update': z.object({ id: z.number().int().positive(), data: examInputSchema }),
  'exams:delete': z.object({ id: z.number().int().positive() }),
  'exams:duplicate': z.object({ id: z.number().int().positive() }),
  'templates:create': examTemplateInputSchema,
  'templates:update': z.object({ id: z.number().int().positive(), data: examTemplateInputSchema }),
  'templates:duplicate': z.object({ id: z.number().int().positive() }),
  'templates:delete': z.object({ id: z.number().int().positive() }),
  'templates:set-default': z.object({ id: z.number().int().positive() }),
  'settings:get': z.object({ key: z.string().min(1).max(200) }),
  'settings:set': z.object({ key: z.string().min(1).max(200), value: z.string().max(1_000_000) }),
  'files:save': z.object({
    defaultName: z.string().min(1).max(300),
    filters: z.array(z.object({ name: z.string().max(100), extensions: z.array(z.string().max(20)).max(20) })).max(20),
    data: z.instanceof(Uint8Array).refine(v => v.length > 0, 'empty file'),
  }),
  'files:read-asset': z.object({ assetId: z.string().min(1).max(200) }),
  'files:save-asset': z.object({
    fileName: z.string().min(1).max(300),
    mimeType: z.string().min(1).max(200),
    data: z.instanceof(Uint8Array).refine(v => v.length > 0, 'empty file'),
  }),
  'backup:restore': z.object({ path: z.string().min(1).max(2_000) }),
  'backup:import-legacy': z.object({ path: z.string().min(1).max(2_000).nullable() }),
  'ocr:verify-model': z.object({ id: z.string().min(1).max(200) }),
  'ocr:recognize': ocrRequestSchema,
  'ocr:cancel': z.object({ taskId: z.string().min(1).max(100) }),
  'ocr:history': z.object({ limit: z.number().int().min(1).max(500) }),
  'ocr:save-record': z.object({
    latex: z.string().max(50_000),
    elapsedMs: z.number().min(0),
    image: z.object({ mimeType: z.string().max(200), data: z.instanceof(Uint8Array) }).nullable(),
  }),
}
