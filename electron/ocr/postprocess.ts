const TEXT_PATTERN = /(\\(operatorname|mathrm|text|mathbf)\s?\*?\s?\{.*?\})/g

const LETTER = '[a-zA-Z]'

function noLetterClass(): string {
  return '[^\\p{L}]'
}

export function postProcessLatex(input: string): string {
  const names: string[] = []
  for (const match of input.matchAll(TEXT_PATTERN)) {
    names.push((match[0] ?? '').replace(/ /g, ''))
  }
  let result = input.replace(TEXT_PATTERN, () => names.shift() ?? '')

  let news = result
  for (;;) {
    result = news
    news = result.replace(new RegExp(`(?!\\\\ )(${noLetterClass()})\\s+?(${noLetterClass()})`, 'gu'), '$1$2')
    news = news.replace(new RegExp(`(?!\\\\ )(${noLetterClass()})\\s+?(${LETTER})`, 'gu'), '$1$2')
    news = news.replace(new RegExp(`(${LETTER})\\s+?(${noLetterClass()})`, 'gu'), '$1$2')
    if (news === result) break
  }
  return result
}
