import type { ExamSettings, ExamTemplate } from './exam'

export function createDefaultExamSettings(): ExamSettings {
  return {
    version: 1,
    page: {
      size: 'A4',
      orientation: 'portrait',
      marginTop: 20,
      marginRight: 18,
      marginBottom: 20,
      marginLeft: 18,
    },
    headerFooter: {
      headerEnabled: false,
      headerText: '',
      footerEnabled: true,
      footerText: '',
      showPageNumber: true,
    },
    typography: {
      fontFamily: '標楷體',
      titleSize: 20,
      bodySize: 12,
      optionSize: 12,
      lineSpacing: 1.5,
      paragraphSpacing: 6,
      questionSpacing: 10,
    },
    layout: {
      questionNumberStyle: 'arabic-dot',
      optionLabelStyle: 'alpha',
      optionsPerRow: 2,
      showPoints: false,
      showAnswers: false,
      indentOptions: true,
      sectionHeading: '',
    },
    info: {
      schoolName: '',
      subject: '',
      grade: '',
      className: '',
      examTitle: '考試試卷',
      examDate: '',
      instructions: '',
      showStudentName: true,
      showSeatNumber: true,
    },
  }
}

export interface BuiltinTemplate {
  name: string
  description: string
  settings: ExamSettings
}

function withSettings(overrides: (settings: ExamSettings) => void): ExamSettings {
  const settings = createDefaultExamSettings()
  overrides(settings)
  return settings
}

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    name: '標準考卷',
    description: 'A4 直式、標楷體、每行兩個選項，適合一般段考與小考。',
    settings: createDefaultExamSettings(),
  },
  {
    name: '密集排版',
    description: '較小字級與行距、單欄選項，適合題數多的練習卷。',
    settings: withSettings((s) => {
      s.typography.bodySize = 10.5
      s.typography.optionSize = 10.5
      s.typography.lineSpacing = 1.25
      s.typography.paragraphSpacing = 3
      s.typography.questionSpacing = 6
      s.layout.optionsPerRow = 1
      s.page.marginTop = 15
      s.page.marginBottom = 15
      s.page.marginLeft = 15
      s.page.marginRight = 15
    }),
  },
  {
    name: '寬鬆排版',
    description: '較大字級與充足留白，適合低年級或需要手寫空間的考卷。',
    settings: withSettings((s) => {
      s.typography.bodySize = 13
      s.typography.optionSize = 13
      s.typography.lineSpacing = 2
      s.typography.paragraphSpacing = 12
      s.typography.questionSpacing = 18
      s.layout.optionsPerRow = 2
    }),
  },
]

export function createBuiltinTemplateRows(): Omit<ExamTemplate, 'id' | 'createdAt' | 'updatedAt'>[] {
  return BUILTIN_TEMPLATES.map((template, index) => ({
    name: template.name,
    settings: template.settings,
    isDefault: index === 0,
  }))
}
